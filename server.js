import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store, generateTopicSuggestion } from './store.js';
import { TuttiAdapter } from './tuttiClient.js';
import { MonitorEngine } from './monitor.js';
import { sendTestNotification } from './ntfy.js';
import {
  OFFICIAL_SELLER_TYPES,
  TICINO_LOCALITIES,
  extractTuttiSearchToken,
} from './catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function loadDotEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) {
      throw new Error('Payload troppo grande');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function checkPanelAuth(req, res, panelPassword) {
  if (!panelPassword) return true;
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Basic ')) {
    const decoded = Buffer.from(auth.slice(6), 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    const pass = sep >= 0 ? decoded.slice(sep + 1) : decoded;
    if (pass === panelPassword) return true;
  }
  res.writeHead(401, {
    'WWW-Authenticate': 'Basic realm="Tutti Gratis Ticino"',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  res.end('Accesso protetto: inserisci la password del pannello (nome utente qualsiasi).');
  return false;
}

export function createApp({ store, adapter, monitor, panelPassword } = {}) {
  const appStore = store || new Store();
  const appAdapter = adapter || new TuttiAdapter();
  const appMonitor = monitor || new MonitorEngine({ store: appStore, adapter: appAdapter });
  const effectivePassword = (panelPassword ?? process.env.PANEL_PASSWORD ?? '').trim();

  const sseClients = new Set();

  const broadcast = (eventName, data) => {
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(msg);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  appMonitor.on('status', (status) => broadcast('status', status));
  appMonitor.on('log', (entry) => broadcast('log', entry));
  appMonitor.on('discovery', (entry) => broadcast('discovery', entry));

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = reqUrl.pathname;
      const method = req.method || 'GET';

      // Healthcheck pubblico per Docker / Render / UptimeRobot / cron-job.org
      if (pathname === '/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true, status: appMonitor.getStatus() });
      }

      // Protezione opzionale del pannello se PANEL_PASSWORD è impostata nel cloud
      if (!checkPanelAuth(req, res, effectivePassword)) {
        return;
      }

      // SSE Live Stream
      if (pathname === '/api/events' && method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`event: status\ndata: ${JSON.stringify(appMonitor.getStatus())}\n\n`);
        sseClients.add(res);
        const keepAlive = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(keepAlive);
            sseClients.delete(res);
          }
        }, 25000);
        req.on('close', () => {
          clearInterval(keepAlive);
          sseClients.delete(res);
        });
        return;
      }

      // Stato completo dell'app
      if (pathname === '/api/state' && method === 'GET') {
        return sendJson(res, 200, {
          config: appStore.getConfig(),
          status: appMonitor.getStatus(),
          history: appStore.getHistory(60),
        });
      }

      // Catalogo ufficiale tutti.ch (categorie, località Ticino, tipi inserzionista)
      if (pathname === '/api/catalog' && method === 'GET') {
        const categories = await appAdapter.getCategories();
        return sendJson(res, 200, {
          categories,
          localities: TICINO_LOCALITIES,
          sellerTypes: OFFICIAL_SELLER_TYPES,
        });
      }

      // Ricerca località ufficiali live
      if (pathname === '/api/localities' && method === 'GET') {
        const q = reqUrl.searchParams.get('q') || '';
        const localities = await appAdapter.searchLocalities(q);
        return sendJson(res, 200, { localities });
      }

      // Filtri dinamici ufficiali di una categoria tutti.ch
      if (pathname === '/api/filters' && method === 'GET') {
        const categoryId = reqUrl.searchParams.get('category') || '';
        const filters = await appAdapter.getCategoryFilters(categoryId);
        return sendJson(res, 200, { categoryId, filters });
      }

      // Validazione link ufficiale tutti.ch
      if (pathname === '/api/parse-url' && method === 'POST') {
        const body = await readJsonBody(req);
        const token = extractTuttiSearchToken(body.url || '');
        return sendJson(res, 200, {
          valid: Boolean(token),
          token,
        });
      }

      // Crea o aggiorna Radar
      if (pathname === '/api/radars' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.mode === 'url' && !extractTuttiSearchToken(body.officialUrl)) {
          return sendJson(res, 400, {
            error: 'Inserisci un link di ricerca ufficiale valido copiato da tutti.ch.',
          });
        }
        const saved = appStore.upsertRadar(body);
        return sendJson(res, 201, { radar: saved, config: appStore.getConfig() });
      }

      const radarMatch = pathname.match(/^\/api\/radars\/([^/]+)$/);
      if (radarMatch && method === 'PUT') {
        const id = decodeURIComponent(radarMatch[1]);
        const body = await readJsonBody(req);
        if (body.mode === 'url' && !extractTuttiSearchToken(body.officialUrl)) {
          return sendJson(res, 400, {
            error: 'Inserisci un link di ricerca ufficiale valido copiato da tutti.ch.',
          });
        }
        const saved = appStore.upsertRadar({ ...body, id });
        // Se i filtri cambiano, resettiamo la baseline per questo radar così non invia falsi positivi
        if (body.resetBaseline) {
          appStore.resetRadarSeen(id);
        }
        return sendJson(res, 200, { radar: saved, config: appStore.getConfig() });
      }

      if (radarMatch && method === 'DELETE') {
        const id = decodeURIComponent(radarMatch[1]);
        const removed = appStore.deleteRadar(id);
        if (!removed) return sendJson(res, 404, { error: 'Radar non trovato' });
        return sendJson(res, 200, { ok: true, config: appStore.getConfig() });
      }

      const resetMatch = pathname.match(/^\/api\/radars\/([^/]+)\/reset$/);
      if (resetMatch && method === 'POST') {
        const id = decodeURIComponent(resetMatch[1]);
        appStore.resetRadarSeen(id);
        return sendJson(res, 200, { ok: true });
      }

      // Impostazioni ntfy.sh
      if (pathname === '/api/settings/ntfy' && method === 'PUT') {
        const body = await readJsonBody(req);
        const ntfy = appStore.updateNtfy(body);
        return sendJson(res, 200, { ntfy, config: appStore.getConfig() });
      }

      // Genera topic privato sicuro
      if (pathname === '/api/ntfy/generate-topic' && method === 'POST') {
        const topic = generateTopicSuggestion();
        return sendJson(res, 200, { topic });
      }

      // Test notifica ntfy.sh
      if (pathname === '/api/ntfy/test' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = {
          ...appStore.getConfig().ntfy,
          ...(body || {}),
        };
        const result = await sendTestNotification(cfg);
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      // Impostazioni motore (intervallo, pausa/riprendi)
      if (pathname === '/api/settings/monitor' && method === 'PUT') {
        const body = await readJsonBody(req);
        const monitorCfg = appStore.updateMonitor(body);
        if (monitorCfg.enabled) {
          appMonitor.start();
        } else {
          appMonitor.stop();
          broadcast('status', appMonitor.getStatus());
        }
        return sendJson(res, 200, { monitor: monitorCfg, status: appMonitor.getStatus() });
      }

      // Scansione manuale istantanea
      if (pathname === '/api/scan' && method === 'POST') {
        const summary = await appMonitor.scanAll();
        return sendJson(res, 200, {
          ok: true,
          summary,
          status: appMonitor.getStatus(),
          history: appStore.getHistory(60),
        });
      }

      // Pulisci storico annunci
      if (pathname === '/api/history' && method === 'DELETE') {
        appStore.clearHistory();
        return sendJson(res, 200, { ok: true });
      }

      // File statici Web UI
      if (method === 'GET') {
        let safePath = pathname === '/' ? '/index.html' : pathname;
        safePath = path.normalize(safePath).replace(/^(\.\.[/\\])+/, '');
        const filePath = path.join(PUBLIC_DIR, safePath);
        if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath);
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          });
          fs.createReadStream(filePath).pipe(res);
          return;
        }
      }

      sendJson(res, 404, { error: 'Risorsa non trovata' });
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Errore interno del server' });
    }
  });

  return { server, store: appStore, adapter: appAdapter, monitor: appMonitor };
}

// Avvio diretto se eseguito come script principale
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  loadDotEnvIfPresent();
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  const host = process.env.HOST || '0.0.0.0';
  const { server, monitor } = createApp();

  server.listen(port, host, () => {
    console.log('');
    console.log('╔══════════════════════════════════════════════════════════╗');
    console.log('║        🎁 TUTTI GRATIS TICINO — RADAR ISTANTANEO        ║');
    console.log('╚══════════════════════════════════════════════════════════╝');
    console.log(`🌐 Pannello Web:  http://localhost:${port}`);
    console.log(`📡 Motore:        ${monitor.adapter.getEngineInfo().label}`);
    console.log(`🔔 Notifiche:     ntfy.sh`);
    console.log('');
    monitor.start();
  });

  process.on('SIGINT', () => {
    monitor.stop();
    server.close();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    monitor.stop();
    server.close();
    process.exit(0);
  });
}
