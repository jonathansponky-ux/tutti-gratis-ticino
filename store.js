import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { OFFICIAL_CANTON_TICINO } from './catalog.js';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function atomicWriteJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function generateTopicSuggestion() {
  const suffix = crypto.randomBytes(4).toString('hex');
  return `tutti-ticino-gratis-${suffix}`;
}

export function createDefaultConfig(env = process.env) {
  const pollInterval = Math.max(
    10,
    Math.min(300, Number.parseInt(env.POLL_INTERVAL_SECONDS || '20', 10) || 20)
  );

  return {
    ntfy: {
      server: (env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/+$/, ''),
      topic: (env.NTFY_TOPIC || '').trim(),
      token: (env.NTFY_TOKEN || '').trim(),
      priority: 4, // 4 = high (notifica immediata con suono/vibrazione)
      includePhoto: true,
      quietHoursEnabled: false,
      quietStart: '23:00',
      quietEnd: '07:00',
    },
    monitor: {
      enabled: true,
      pollIntervalSeconds: pollInterval,
      maxSeenPerRadar: 2000,
    },
    radars: [
      {
        id: 'radar-ticino-gratis-tutto',
        name: 'Tutto Gratis in Ticino',
        enabled: true,
        mode: 'filters', // 'filters' | 'url'
        officialUrl: '',
        query: '',
        category: '',
        location: { ...OFFICIAL_CANTON_TICINO },
        postcodeFilter: '',
        freeOnly: true,
        priceMin: null,
        priceMax: null,
        sellerType: '', // '' | 'private' | 'company'
        dynamicFilters: {}, // filtri ufficiali dinamici caricati da tutti.ch (es. single/multi/interval)
        excludeKeywords: ['cerco', 'cercasi', 'compro', 'scambio'],
        includeKeywords: [],
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

export class Store {
  constructor(dataDir = DEFAULT_DATA_DIR, env = process.env) {
    this.dataDir = dataDir;
    this.configPath = path.join(dataDir, 'config.json');
    this.seenPath = path.join(dataDir, 'seen.json');
    this.historyPath = path.join(dataDir, 'history.json');

    ensureDir(dataDir);

    const existingConfig = readJsonSafe(this.configPath, null);
    if (existingConfig) {
      this.config = this.#mergeDefaults(existingConfig, env);
    } else if (env.TUTTI_CONFIG_JSON) {
      try {
        const parsedEnvCfg = JSON.parse(env.TUTTI_CONFIG_JSON);
        this.config = this.#mergeDefaults(parsedEnvCfg, env);
      } catch {
        this.config = createDefaultConfig(env);
      }
      this.saveConfig();
    } else {
      this.config = createDefaultConfig(env);
      this.saveConfig();
    }

    this.seen = readJsonSafe(this.seenPath, {});
    this.history = readJsonSafe(this.historyPath, []);
  }

  #mergeDefaults(cfg, env) {
    const def = createDefaultConfig(env);
    return {
      ntfy: { ...def.ntfy, ...(cfg.ntfy || {}) },
      monitor: { ...def.monitor, ...(cfg.monitor || {}) },
      radars: Array.isArray(cfg.radars) && cfg.radars.length > 0 ? cfg.radars : def.radars,
    };
  }

  getConfig() {
    return this.config;
  }

  saveConfig() {
    atomicWriteJson(this.configPath, this.config);
  }

  updateNtfy(patch) {
    this.config.ntfy = {
      ...this.config.ntfy,
      ...patch,
      server: (patch.server ?? this.config.ntfy.server ?? 'https://ntfy.sh')
        .trim()
        .replace(/\/+$/, ''),
      topic: (patch.topic ?? this.config.ntfy.topic ?? '').trim(),
      token: (patch.token ?? this.config.ntfy.token ?? '').trim(),
    };
    this.saveConfig();
    return this.config.ntfy;
  }

  updateMonitor(patch) {
    const next = { ...this.config.monitor, ...patch };
    if (next.pollIntervalSeconds !== undefined) {
      next.pollIntervalSeconds = Math.max(10, Math.min(300, Number(next.pollIntervalSeconds) || 20));
    }
    this.config.monitor = next;
    this.saveConfig();
    return this.config.monitor;
  }

  upsertRadar(radarInput) {
    const now = new Date().toISOString();
    const id = radarInput.id || `radar-${crypto.randomBytes(4).toString('hex')}`;
    const normalized = {
      id,
      name: (radarInput.name || 'Nuovo Radar Ticino').trim(),
      enabled: radarInput.enabled !== false,
      mode: radarInput.mode === 'url' ? 'url' : 'filters',
      officialUrl: (radarInput.officialUrl || '').trim(),
      query: (radarInput.query || '').trim(),
      category: (radarInput.category || '').trim(),
      location: radarInput.location || { ...OFFICIAL_CANTON_TICINO },
      postcodeFilter: (radarInput.postcodeFilter || '').trim(),
      freeOnly: radarInput.freeOnly !== false,
      priceMin: radarInput.priceMin === '' || radarInput.priceMin == null ? null : Number(radarInput.priceMin),
      priceMax: radarInput.priceMax === '' || radarInput.priceMax == null ? null : Number(radarInput.priceMax),
      sellerType: (radarInput.sellerType || '').trim(),
      dynamicFilters:
        radarInput.dynamicFilters && typeof radarInput.dynamicFilters === 'object'
          ? radarInput.dynamicFilters
          : {},
      excludeKeywords: Array.isArray(radarInput.excludeKeywords)
        ? radarInput.excludeKeywords.map((k) => String(k).trim()).filter(Boolean)
        : String(radarInput.excludeKeywords || '')
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
      includeKeywords: Array.isArray(radarInput.includeKeywords)
        ? radarInput.includeKeywords.map((k) => String(k).trim()).filter(Boolean)
        : String(radarInput.includeKeywords || '')
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
      createdAt: radarInput.createdAt || now,
      updatedAt: now,
    };

    const idx = this.config.radars.findIndex((r) => r.id === id);
    if (idx >= 0) {
      normalized.createdAt = this.config.radars[idx].createdAt || now;
      this.config.radars[idx] = normalized;
    } else {
      this.config.radars.push(normalized);
    }
    this.saveConfig();
    return normalized;
  }

  deleteRadar(id) {
    const before = this.config.radars.length;
    this.config.radars = this.config.radars.filter((r) => r.id !== id);
    delete this.seen[id];
    this.saveConfig();
    this.saveSeen();
    return this.config.radars.length < before;
  }

  hasBaseline(radarId) {
    return Array.isArray(this.seen[radarId]);
  }

  isSeen(radarId, listingId) {
    const list = this.seen[radarId];
    return Array.isArray(list) && list.includes(String(listingId));
  }

  markSeen(radarId, listingIds) {
    if (!Array.isArray(this.seen[radarId])) {
      this.seen[radarId] = [];
    }
    const existing = new Set(this.seen[radarId]);
    for (const id of listingIds) {
      existing.add(String(id));
    }
    const maxLen = this.config.monitor.maxSeenPerRadar || 2000;
    const arr = Array.from(existing);
    this.seen[radarId] = arr.length > maxLen ? arr.slice(arr.length - maxLen) : arr;
    this.saveSeen();
  }

  resetRadarSeen(radarId) {
    delete this.seen[radarId];
    this.saveSeen();
  }

  saveSeen() {
    atomicWriteJson(this.seenPath, this.seen);
  }

  getHistory(limit = 60) {
    return this.history.slice(0, limit);
  }

  addHistoryItem(item) {
    this.history.unshift(item);
    if (this.history.length > 150) {
      this.history = this.history.slice(0, 150);
    }
    atomicWriteJson(this.historyPath, this.history);
  }

  clearHistory() {
    this.history = [];
    atomicWriteJson(this.historyPath, this.history);
  }
}
