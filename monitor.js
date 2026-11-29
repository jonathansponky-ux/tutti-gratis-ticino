import { EventEmitter } from 'node:events';
import { sendListingAlert } from './ntfy.js';

export class MonitorEngine extends EventEmitter {
  constructor({ store, adapter, notifyFn = sendListingAlert }) {
    super();
    this.store = store;
    this.adapter = adapter;
    this.notifyFn = notifyFn;

    this.timer = null;
    this.scanning = false;
    this.lastScanAt = null;
    this.nextScanAt = null;
    this.lastError = null;
    this.consecutiveErrors = 0;
    this.totalScans = 0;
    this.totalNotified = 0;
    this.logs = [];
  }

  #log(level, message, meta = null) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      at: new Date().toISOString(),
      level,
      message,
      meta,
    };
    this.logs.unshift(entry);
    if (this.logs.length > 80) this.logs.length = 80;
    this.emit('log', entry);
    return entry;
  }

  getStatus() {
    const cfg = this.store.getConfig();
    return {
      enabled: Boolean(cfg.monitor.enabled),
      scanning: this.scanning,
      pollIntervalSeconds: cfg.monitor.pollIntervalSeconds,
      lastScanAt: this.lastScanAt,
      nextScanAt: this.nextScanAt,
      lastError: this.lastError,
      consecutiveErrors: this.consecutiveErrors,
      totalScans: this.totalScans,
      totalNotified: this.totalNotified,
      engine: this.adapter.getEngineInfo(),
      logs: this.logs.slice(0, 30),
    };
  }

  start() {
    this.stop();
    const cfg = this.store.getConfig();
    if (!cfg.monitor.enabled) {
      this.#log('info', 'Motore in pausa.');
      this.emit('status', this.getStatus());
      return;
    }

    this.#log('info', `Motore avviato (controllo ogni ${cfg.monitor.pollIntervalSeconds}s).`);
    // Prima scansione quasi immediata (500ms)
    this.#scheduleNext(500);
  }

  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.nextScanAt = null;
  }

  reschedule() {
    const cfg = this.store.getConfig();
    if (!cfg.monitor.enabled) {
      this.stop();
      this.emit('status', this.getStatus());
      return;
    }
    const ms = (cfg.monitor.pollIntervalSeconds || 20) * 1000;
    this.#scheduleNext(ms);
  }

  #scheduleNext(delayMs) {
    if (this.timer) clearTimeout(this.timer);
    const cfg = this.store.getConfig();
    if (!cfg.monitor.enabled) {
      this.nextScanAt = null;
      this.emit('status', this.getStatus());
      return;
    }
    this.nextScanAt = new Date(Date.now() + delayMs).toISOString();
    this.emit('status', this.getStatus());
    this.timer = setTimeout(async () => {
      await this.scanAll();
      const baseMs = (this.store.getConfig().monitor.pollIntervalSeconds || 20) * 1000;
      // Piccolo jitter + eventuale backoff se tutti.ch risponde con errori temporanei
      const backoffFactor = this.consecutiveErrors > 0 ? Math.min(4, 1 + this.consecutiveErrors) : 1;
      const jitter = Math.floor(Math.random() * 1500);
      this.#scheduleNext(baseMs * backoffFactor + jitter);
    }, delayMs);
  }

  async scanAll() {
    if (this.scanning) {
      return { skipped: true, reason: 'already_scanning' };
    }

    this.scanning = true;
    this.emit('status', this.getStatus());

    const cfg = this.store.getConfig();
    const activeRadars = (cfg.radars || []).filter((r) => r.enabled);
    const summary = {
      scannedRadars: 0,
      newListings: 0,
      notified: 0,
      errors: [],
    };

    try {
      if (activeRadars.length === 0) {
        this.#log('warn', 'Nessun radar attivo. Attiva almeno un radar per monitorare tutti.ch.');
      }

      for (const radar of activeRadars) {
        summary.scannedRadars += 1;
        try {
          const result = await this.adapter.searchByRadar(radar, { limit: 35 });
          const listings = result.listings || [];
          const hasBaseline = this.store.hasBaseline(radar.id);

          if (!hasBaseline) {
            // Prima scansione: salviamo gli annunci già esistenti come baseline per evitare spam
            this.store.markSeen(
              radar.id,
              listings.map((l) => l.listingID)
            );
            this.#log(
              'info',
              `[${radar.name}] Baseline salvata: ${listings.length} annunci già presenti. Da ora ogni nuovo annuncio invierà subito una notifica!`
            );
            continue;
          }

          const freshListings = listings.filter((l) => !this.store.isSeen(radar.id, l.listingID));

          if (freshListings.length === 0) {
            this.#log('debug', `[${radar.name}] Controllo completato (${listings.length} annunci verificati, nessuna novità).`);
            continue;
          }

          // Salviamo subito gli ID come visti prima di inviare per prevenire doppioni
          this.store.markSeen(
            radar.id,
            freshListings.map((l) => l.listingID)
          );

          // Inviamo dal più vecchio al più nuovo tra i freschi
          for (const listing of [...freshListings].reverse()) {
            summary.newListings += 1;
            const notifyResult = await this.notifyFn(listing, radar, cfg.ntfy);

            const historyEntry = {
              id: `${radar.id}-${listing.listingID}-${Date.now()}`,
              discoveredAt: new Date().toISOString(),
              radarId: radar.id,
              radarName: radar.name,
              notified: Boolean(notifyResult.ok && !notifyResult.skipped),
              notifyNote: notifyResult.skipped
                ? notifyResult.reason || notifyResult.error || 'saltata'
                : notifyResult.error || 'inviata',
              listing,
            };

            this.store.addHistoryItem(historyEntry);
            this.emit('discovery', historyEntry);

            if (notifyResult.ok && !notifyResult.skipped) {
              summary.notified += 1;
              this.totalNotified += 1;
              this.#log(
                'success',
                `🎁 NUOVO ANNUNCIO! "${listing.title}" (${listing.locationName || 'Ticino'}) — Notifica ntfy inviata!`
              );
            } else if (notifyResult.skipped) {
              this.#log(
                'warn',
                `🎁 Nuovo annuncio "${listing.title}" trovato, ma notifica non inviata (${notifyResult.error || notifyResult.reason}).`
              );
            } else {
              this.#log(
                'error',
                `Nuovo annuncio "${listing.title}" trovato, ma errore invio ntfy: ${notifyResult.error}`
              );
            }
          }
        } catch (radarErr) {
          summary.errors.push({ radarId: radar.id, error: radarErr.message });
          this.#log('error', `[${radar.name}] Errore controllo tutti.ch: ${radarErr.message}`);
        }
      }

      this.totalScans += 1;
      this.lastScanAt = new Date().toISOString();
      if (summary.errors.length > 0) {
        this.consecutiveErrors += 1;
        this.lastError = summary.errors[0].error;
      } else {
        this.consecutiveErrors = 0;
        this.lastError = null;
      }
    } finally {
      this.scanning = false;
      this.emit('status', this.getStatus());
    }

    return summary;
  }
}
