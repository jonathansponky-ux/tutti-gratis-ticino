/**
 * Client dedicato per notifiche push istantanee tramite ntfy.sh (iOS & Android).
 * Usa l'endpoint JSON di ntfy così accenti italiani, emoji, foto e pulsanti funzionano sempre senza errori di encoding.
 */

export function isWithinQuietHours(ntfyConfig, now = new Date()) {
  if (!ntfyConfig?.quietHoursEnabled) return false;
  const parseMinutes = (hhmm) => {
    const [h, m] = String(hhmm || '00:00').split(':').map((n) => Number.parseInt(n, 10));
    if (Number.isNaN(h) || Number.isNaN(m)) return 0;
    return h * 60 + m;
  };
  const start = parseMinutes(ntfyConfig.quietStart);
  const end = parseMinutes(ntfyConfig.quietEnd);
  const current = now.getHours() * 60 + now.getMinutes();

  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  // Intervallo notturno che attraversa la mezzanotte (es. 23:00 -> 07:00)
  return current >= start || current < end;
}

export function buildListingNtfyPayload(listing, radar, ntfyConfig) {
  const isFree = listing.isFree || listing.price === 0;
  const priceLabel = isFree ? 'GRATIS' : listing.formattedPrice || `CHF ${listing.price}`;
  const locationParts = [listing.postcode, listing.locationName, listing.canton ? `(${listing.canton})` : '']
    .filter(Boolean)
    .join(' ');

  const titlePrefix = isFree ? '🎁 GRATIS' : `🏷️ ${priceLabel}`;
  const title = `${titlePrefix} • ${listing.title}`.slice(0, 140);

  const lines = [];
  if (locationParts) lines.push(`📍 ${locationParts}`);
  if (listing.categoryLabel) lines.push(`📂 ${listing.categoryLabel}`);
  if (radar?.name) lines.push(`📡 Radar: ${radar.name}`);
  if (listing.body) {
    const cleanBody = String(listing.body).replace(/\s+/g, ' ').trim();
    if (cleanBody) {
      lines.push('');
      lines.push(cleanBody.length > 180 ? `${cleanBody.slice(0, 177)}...` : cleanBody);
    }
  }

  const payload = {
    topic: ntfyConfig.topic,
    title,
    message: lines.join('\n') || 'Nuovo annuncio gratuito trovato su tutti.ch in Ticino!',
    priority: Number(ntfyConfig.priority) || 4,
    tags: isFree ? ['gift', 'bell'] : ['label', 'bell'],
    click: listing.url,
    actions: [
      {
        action: 'view',
        label: 'Apri su tutti.ch',
        url: listing.url,
        clear: true,
      },
    ],
  };

  if (ntfyConfig.includePhoto !== false && listing.thumbnailUrl) {
    payload.attach = listing.thumbnailUrl;
  }

  return payload;
}

export async function sendNtfyNotification(payload, ntfyConfig, fetchImpl = fetch) {
  const server = (ntfyConfig?.server || 'https://ntfy.sh').replace(/\/+$/, '');
  const topic = (ntfyConfig?.topic || '').trim();

  if (!topic) {
    return {
      ok: false,
      skipped: true,
      error: 'Topic ntfy.sh non configurato. Inseriscilo nelle Impostazioni.',
    };
  }

  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
  };

  if (ntfyConfig.token) {
    headers.Authorization = `Bearer ${ntfyConfig.token}`;
  }

  try {
    const res = await fetchImpl(server, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payload, topic }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        ok: false,
        status: res.status,
        error: `Errore ntfy (${res.status}): ${text || res.statusText}`,
      };
    }

    return { ok: true, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error: `Impossibile contattare ${server}: ${err.message}`,
    };
  }
}

export async function sendListingAlert(listing, radar, ntfyConfig, fetchImpl = fetch) {
  if (isWithinQuietHours(ntfyConfig)) {
    return {
      ok: true,
      skipped: true,
      reason: 'quiet_hours',
    };
  }
  const payload = buildListingNtfyPayload(listing, radar, ntfyConfig);
  return sendNtfyNotification(payload, ntfyConfig, fetchImpl);
}

export async function sendTestNotification(ntfyConfig, fetchImpl = fetch) {
  const payload = {
    topic: ntfyConfig.topic,
    title: '✅ Tutti Gratis Ticino — Test riuscito!',
    message:
      'Le notifiche istantanee funzionano perfettamente.\nAppena esce qualcosa di gratuito in Ticino su tutti.ch riceverai subito l’avviso qui!',
    priority: Number(ntfyConfig.priority) || 4,
    tags: ['white_check_mark', 'gift'],
    click: 'https://www.tutti.ch/it',
    actions: [
      {
        action: 'view',
        label: 'Apri tutti.ch',
        url: 'https://www.tutti.ch/it',
        clear: true,
      },
    ],
  };
  return sendNtfyNotification(payload, ntfyConfig, fetchImpl);
}
