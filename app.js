const state = {
  config: null,
  status: null,
  history: [],
  catalog: {
    categories: [],
    localities: [],
    sellerTypes: [],
  },
  modalMode: 'filters',
  dynamicFiltersSchema: [],
  countdownTimer: null,
};

const $ = (id) => document.getElementById(id);

function showToast(message, type = 'info') {
  const container = $('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Errore HTTP ${res.status}`);
  }
  return data;
}

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('it-CH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatRelative(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s fa`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} min fa`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h fa`;
  return new Date(iso).toLocaleDateString('it-CH');
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabName}`);
  });
}

function renderStatus() {
  const s = state.status;
  const cfg = state.config;
  if (!s || !cfg) return;

  const dot = $('statusDot');
  const txt = $('statusText');
  const toggleBtn = $('btnToggleMonitor');

  dot.className = 'status-dot';
  if (s.scanning) {
    dot.classList.add('scanning');
    txt.textContent = 'Controllo in corso...';
  } else if (!s.enabled) {
    txt.textContent = 'In pausa';
  } else if (s.lastError) {
    dot.classList.add('error');
    txt.textContent = 'Attivo (con avviso)';
  } else {
    dot.classList.add('active');
    txt.textContent = 'Radar attivo';
  }

  toggleBtn.textContent = s.enabled ? 'Metti in pausa' : 'Riprendi';
  $('btnScanNow').disabled = s.scanning;

  const activeRadars = (cfg.radars || []).filter((r) => r.enabled).length;
  $('metricRadars').textContent = `${activeRadars} / ${(cfg.radars || []).length}`;
  $('metricScans').textContent = String(s.totalScans || 0);
  $('metricNotified').textContent = String(s.totalNotified || 0);
  $('engineModeLabel').textContent = s.engine?.label || '—';

  const hasTopic = Boolean(cfg.ntfy?.topic?.trim());
  $('setupBanner').classList.toggle('hidden', hasTopic);

  renderLogs(s.logs || []);
  updateCountdown();
}

function updateCountdown() {
  const s = state.status;
  const el = $('metricNextScan');
  if (!s || !s.enabled) {
    el.textContent = 'In pausa';
    return;
  }
  if (s.scanning) {
    el.textContent = 'Ora...';
    return;
  }
  if (!s.nextScanAt) {
    el.textContent = '—';
    return;
  }
  const rem = Math.max(0, Math.ceil((new Date(s.nextScanAt).getTime() - Date.now()) / 1000));
  el.textContent = `${rem}s`;
}

function renderLogs(logs) {
  const box = $('logsBox');
  if (!logs.length) {
    box.innerHTML = '<div class="log-line">Nessuna attività registrata finora.</div>';
    return;
  }
  box.innerHTML = logs
    .map(
      (l) => `
      <div class="log-line log-${escapeHtml(l.level || 'info')}">
        <span class="log-time">[${formatTime(l.at)}]</span>
        <span>${escapeHtml(l.message)}</span>
      </div>
    `
    )
    .join('');
}

function findCategoryLabel(categoryId) {
  if (!categoryId) return 'Tutte le categorie';
  for (const cat of state.catalog.categories) {
    if (cat.id === categoryId) return cat.label;
    for (const sub of cat.children || []) {
      if (sub.id === categoryId) return `${cat.label} › ${sub.label}`;
    }
  }
  return categoryId;
}

function renderRadars() {
  const list = $('radarList');
  const radars = state.config?.radars || [];

  if (!radars.length) {
    list.innerHTML = `
      <div class="empty-state">
        <strong>Nessun radar configurato</strong>
        Crea il tuo primo radar per iniziare a ricevere notifiche istantanee sugli annunci gratuiti in Ticino.
      </div>
    `;
    return;
  }

  list.innerHTML = radars
    .map((r) => {
      const tags = [];
      if (r.mode === 'url') {
        tags.push('<span class="tag tag-location">🔗 Link ufficiale tutti.ch</span>');
      } else {
        if (r.freeOnly) {
          tags.push('<span class="tag tag-free">🎁 Solo Gratis (CHF 0)</span>');
        } else if (r.priceMin != null || r.priceMax != null) {
          tags.push(`<span class="tag">CHF ${r.priceMin ?? 0} – ${r.priceMax ?? '∞'}</span>`);
        }
        tags.push(`<span class="tag tag-location">📍 ${escapeHtml(r.location?.name || 'Canton Ticino')}</span>`);
        if (r.postcodeFilter) {
          tags.push(`<span class="tag">CAP: ${escapeHtml(r.postcodeFilter)}</span>`);
        }
        tags.push(`<span class="tag">📂 ${escapeHtml(findCategoryLabel(r.category))}</span>`);
        if (r.query) {
          tags.push(`<span class="tag">🔎 "${escapeHtml(r.query)}"</span>`);
        }
        if (r.sellerType === 'private') tags.push('<span class="tag">Solo Privati</span>');
        if (r.sellerType === 'company') tags.push('<span class="tag">Solo Aziende</span>');
      }

      if (r.excludeKeywords?.length) {
        tags.push(
          `<span class="tag tag-exclude">Escludi: ${escapeHtml(r.excludeKeywords.slice(0, 3).join(', '))}${
            r.excludeKeywords.length > 3 ? '…' : ''
          }</span>`
        );
      }

      return `
        <article class="radar-card ${r.enabled ? '' : 'disabled'}">
          <div class="radar-card-top">
            <h3 class="radar-title">${escapeHtml(r.name)}</h3>
            <label class="switch-label" title="Attiva o disattiva radar">
              <input type="checkbox" class="radar-toggle" data-id="${escapeHtml(r.id)}" ${
        r.enabled ? 'checked' : ''
      } />
              <span>${r.enabled ? 'Attivo' : 'Spento'}</span>
            </label>
          </div>
          <div class="radar-tags">${tags.join('')}</div>
          <div class="radar-card-footer">
            <button type="button" class="btn btn-secondary btn-sm radar-edit" data-id="${escapeHtml(
              r.id
            )}">Modifica filtri</button>
            <button type="button" class="btn btn-danger-ghost btn-sm radar-delete" data-id="${escapeHtml(
              r.id
            )}">Elimina</button>
          </div>
        </article>
      `;
    })
    .join('');

  list.querySelectorAll('.radar-toggle').forEach((cb) => {
    cb.addEventListener('change', async (e) => {
      const id = e.target.dataset.id;
      const radar = state.config.radars.find((item) => item.id === id);
      if (!radar) return;
      try {
        const res = await api(`/api/radars/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify({ ...radar, enabled: e.target.checked }),
        });
        state.config = res.config;
        renderRadars();
        renderStatus();
        showToast(e.target.checked ? 'Radar attivato' : 'Radar disattivato');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  list.querySelectorAll('.radar-edit').forEach((btn) => {
    btn.addEventListener('click', () => {
      const radar = state.config.radars.find((item) => item.id === btn.dataset.id);
      if (radar) openRadarModal(radar);
    });
  });

  list.querySelectorAll('.radar-delete').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!confirm('Vuoi davvero eliminare questo radar?')) return;
      try {
        const res = await api(`/api/radars/${encodeURIComponent(id)}`, { method: 'DELETE' });
        state.config = res.config;
        renderRadars();
        renderStatus();
        showToast('Radar eliminato');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function renderFeed() {
  const list = $('feedList');
  const items = state.history || [];
  $('feedCountBadge').textContent = String(items.length);

  if (!items.length) {
    list.innerHTML = `
      <div class="empty-state">
        <strong>Nessun nuovo annuncio ancora intercettato</strong>
        Alla prima scansione il radar salva gli annunci già presenti su tutti.ch. Appena qualcuno pubblica qualcosa di
        nuovo e gratuito in Ticino, comparirà qui e riceverai subito la notifica sul telefono.
      </div>
    `;
    return;
  }

  list.innerHTML = items
    .map((entry) => {
      const l = entry.listing || {};
      const loc = [l.postcode, l.locationName, l.canton ? `(${l.canton})` : ''].filter(Boolean).join(' ');
      const thumbHtml = l.thumbnailUrl
        ? `<img class="feed-thumb" src="${escapeHtml(l.thumbnailUrl)}" alt="" loading="lazy" />`
        : `<div class="feed-thumb">GRATIS</div>`;

      return `
        <article class="feed-item">
          ${thumbHtml}
          <div>
            <div class="feed-meta">
              <span class="tag tag-free">${escapeHtml(l.formattedPrice || 'Gratis')}</span>
              ${loc ? `<span>📍 ${escapeHtml(loc)}</span>` : ''}
              ${l.categoryLabel ? `<span>📂 ${escapeHtml(l.categoryLabel)}</span>` : ''}
              <span>🕒 ${formatRelative(entry.discoveredAt)}</span>
              <span>${entry.notified ? '🔔 Notificato' : '⚠️ Non notificato'}</span>
            </div>
            <h3 class="feed-title">${escapeHtml(l.title)}</h3>
            ${l.body ? `<p class="feed-body">${escapeHtml(l.body)}</p>` : ''}
          </div>
          <div>
            <a class="btn btn-primary btn-sm" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">
              Apri su tutti.ch
            </a>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderSettingsForm() {
  const cfg = state.config;
  if (!cfg) return;

  $('ntfyTopic').value = cfg.ntfy.topic || '';
  $('ntfyServer').value = cfg.ntfy.server || 'https://ntfy.sh';
  $('ntfyToken').value = cfg.ntfy.token || '';
  $('ntfyPriority').value = String(cfg.ntfy.priority || 4);
  $('ntfyIncludePhoto').checked = cfg.ntfy.includePhoto !== false;
  $('ntfyQuietHours').checked = Boolean(cfg.ntfy.quietHoursEnabled);
  $('ntfyQuietStart').value = cfg.ntfy.quietStart || '23:00';
  $('ntfyQuietEnd').value = cfg.ntfy.quietEnd || '07:00';
  $('quietHoursRow').classList.toggle('hidden', !cfg.ntfy.quietHoursEnabled);

  $('pollInterval').value = String(cfg.monitor.pollIntervalSeconds || 20);
  $('pollIntervalValue').textContent = String(cfg.monitor.pollIntervalSeconds || 20);

  updateNtfyDeepLink();
}

function updateNtfyDeepLink() {
  const topic = $('ntfyTopic').value.trim();
  const server = ($('ntfyServer').value.trim() || 'https://ntfy.sh').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const box = $('ntfyDeepLinkBox');
  const link = $('ntfyDeepLink');
  if (!topic) {
    box.classList.add('hidden');
    return;
  }
  const href = `ntfy://${server}/${encodeURIComponent(topic)}`;
  link.href = href;
  link.textContent = href;
  box.classList.remove('hidden');
}

function populateCatalogSelects() {
  const locSelect = $('radarLocationSelect');
  locSelect.innerHTML = state.catalog.localities
    .map(
      (l) =>
        `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}${
          l.postcode ? ` (${escapeHtml(l.postcode)})` : ''
        }</option>`
    )
    .join('');

  const catSelect = $('radarCategory');
  catSelect.innerHTML = state.catalog.categories
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`)
    .join('');

  const sellerSelect = $('radarSellerType');
  sellerSelect.innerHTML = state.catalog.sellerTypes
    .map((s) => `<option value="${escapeHtml(s.value)}">${escapeHtml(s.label)}</option>`)
    .join('');
}

function populateSubcategories(parentId, selectedSubId = '') {
  const subSelect = $('radarSubcategory');
  const parent = state.catalog.categories.find((c) => c.id === parentId);
  const children = parent?.children || [];
  if (!children.length) {
    subSelect.innerHTML = '<option value="">Nessuna sottocategoria</option>';
    subSelect.disabled = true;
    return;
  }
  subSelect.disabled = false;
  subSelect.innerHTML =
    '<option value="">Tutte le sottocategorie</option>' +
    children.map((sub) => `<option value="${escapeHtml(sub.id)}">${escapeHtml(sub.label)}</option>`).join('');
  subSelect.value = selectedSubId || '';
}

async function loadDynamicCategoryFilters(categoryId, existingValues = {}) {
  const container = $('dynamicFiltersContainer');
  container.innerHTML = '';
  container.classList.add('hidden');
  state.dynamicFiltersSchema = [];

  if (!categoryId) return;
  try {
    const data = await api(`/api/filters?category=${encodeURIComponent(categoryId)}`);
    const filters = (data.filters || []).filter(
      (f) => f && f.name && !['price', 'location', 'companyAd'].includes(f.name)
    );
    if (!filters.length) return;

    state.dynamicFiltersSchema = filters;
    container.classList.remove('hidden');
    container.innerHTML =
      '<div class="metric-label">Filtri ufficiali specifici di questa categoria (da tutti.ch)</div>' +
      filters
        .slice(0, 6)
        .map((f) => {
          const val = existingValues[f.name] ?? '';
          if (Array.isArray(f.options) && f.options.length > 0) {
            return `
              <div class="field">
                <label for="dyn-${escapeHtml(f.name)}">${escapeHtml(f.label || f.name)}</label>
                <select id="dyn-${escapeHtml(f.name)}" data-dyn-key="${escapeHtml(f.name)}">
                  <option value="">Qualsiasi</option>
                  ${f.options
                    .map(
                      (o) =>
                        `<option value="${escapeHtml(o.value || o.id)}" ${
                          String(val) === String(o.value || o.id) ? 'selected' : ''
                        }>${escapeHtml(o.label || o.name || o.value)}</option>`
                    )
                    .join('')}
                </select>
              </div>
            `;
          }
          return '';
        })
        .join('');
  } catch {
    // Se offline, nessun filtro dinamico extra
  }
}

function setModalMode(mode) {
  state.modalMode = mode === 'url' ? 'url' : 'filters';
  $('modeBtnFilters').classList.toggle('active', state.modalMode === 'filters');
  $('modeBtnUrl').classList.toggle('active', state.modalMode === 'url');
  $('modeFiltersSection').classList.toggle('hidden', state.modalMode !== 'filters');
  $('modeUrlSection').classList.toggle('hidden', state.modalMode !== 'url');
}

function findParentAndSub(categoryId) {
  if (!categoryId) return { parent: '', sub: '' };
  for (const cat of state.catalog.categories) {
    if (cat.id === categoryId) return { parent: cat.id, sub: '' };
    for (const sub of cat.children || []) {
      if (sub.id === categoryId) return { parent: cat.id, sub: sub.id };
    }
  }
  return { parent: '', sub: '' };
}

function openRadarModal(radar = null) {
  $('radarModalTitle').textContent = radar ? 'Modifica Radar tutti.ch' : 'Nuovo Radar tutti.ch';
  $('radarId').value = radar?.id || '';
  $('radarName').value = radar?.name || '';
  $('radarQuery').value = radar?.query || '';
  $('radarLocationSelect').value = radar?.location?.id || 'geo-canton-ticino';
  $('radarPostcode').value = radar?.postcodeFilter || '';

  const { parent, sub } = findParentAndSub(radar?.category || '');
  $('radarCategory').value = parent;
  populateSubcategories(parent, sub);

  const freeOnly = radar ? radar.freeOnly !== false : true;
  $('radarFreeOnly').checked = freeOnly;
  $('priceRangeRow').classList.toggle('hidden', freeOnly);
  $('radarPriceMin').value = radar?.priceMin ?? '';
  $('radarPriceMax').value = radar?.priceMax ?? '';
  $('radarSellerType').value = radar?.sellerType || '';

  const excludeStr = (radar?.excludeKeywords || ['cerco', 'cercasi', 'compro', 'scambio']).join(', ');
  $('radarExclude').value = excludeStr;
  $('radarExcludeUrl').value = excludeStr;
  $('radarInclude').value = (radar?.includeKeywords || []).join(', ');
  $('radarOfficialUrl').value = radar?.officialUrl || '';
  $('urlValidationMsg').textContent = '';
  $('urlValidationMsg').className = 'url-validation';

  setModalMode(radar?.mode || 'filters');
  loadDynamicCategoryFilters(radar?.category || '', radar?.dynamicFilters || {});
  $('radarModal').classList.remove('hidden');
}

function closeRadarModal() {
  $('radarModal').classList.add('hidden');
}

function connectSSE() {
  const es = new EventSource('/api/events');
  es.addEventListener('status', (e) => {
    state.status = JSON.parse(e.data);
    renderStatus();
  });
  es.addEventListener('log', (e) => {
    const entry = JSON.parse(e.data);
    if (state.status) {
      state.status.logs = [entry, ...(state.status.logs || [])].slice(0, 30);
      renderLogs(state.status.logs);
    }
  });
  es.addEventListener('discovery', (e) => {
    const entry = JSON.parse(e.data);
    state.history = [entry, ...(state.history || [])].slice(0, 60);
    renderFeed();
    showToast(`🎁 Nuovo annuncio: ${entry.listing?.title || ''}`, 'success');
  });
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('btnGoToSetup').addEventListener('click', () => {
    switchTab('settings');
    $('ntfyTopic').focus();
  });

  $('btnToggleMonitor').addEventListener('click', async () => {
    const nextEnabled = !state.status?.enabled;
    try {
      const res = await api('/api/settings/monitor', {
        method: 'PUT',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      state.config.monitor = res.monitor;
      state.status = res.status;
      renderStatus();
      showToast(nextEnabled ? 'Radar avviato' : 'Radar messo in pausa');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btnScanNow').addEventListener('click', async () => {
    try {
      $('btnScanNow').disabled = true;
      const res = await api('/api/scan', { method: 'POST' });
      state.status = res.status;
      state.history = res.history;
      renderStatus();
      renderFeed();
      const n = res.summary?.newListings || 0;
      showToast(
        n > 0 ? `Trovati ${n} nuovi annunci!` : 'Scansione completata, nessuna novità',
        n > 0 ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      $('btnScanNow').disabled = false;
    }
  });

  $('btnNewRadar').addEventListener('click', () => openRadarModal(null));
  $('btnCloseModal').addEventListener('click', closeRadarModal);
  $('btnCancelModal').addEventListener('click', closeRadarModal);
  $('radarModal').addEventListener('click', (e) => {
    if (e.target === $('radarModal')) closeRadarModal();
  });

  $('modeBtnFilters').addEventListener('click', () => setModalMode('filters'));
  $('modeBtnUrl').addEventListener('click', () => setModalMode('url'));

  $('radarCategory').addEventListener('change', (e) => {
    populateSubcategories(e.target.value, '');
    loadDynamicCategoryFilters(e.target.value, {});
  });

  $('radarSubcategory').addEventListener('change', (e) => {
    const effective = e.target.value || $('radarCategory').value;
    loadDynamicCategoryFilters(effective, {});
  });

  $('radarFreeOnly').addEventListener('change', (e) => {
    $('priceRangeRow').classList.toggle('hidden', e.target.checked);
  });

  $('radarOfficialUrl').addEventListener('input', async (e) => {
    const val = e.target.value.trim();
    const msg = $('urlValidationMsg');
    if (!val) {
      msg.textContent = '';
      msg.className = 'url-validation';
      return;
    }
    try {
      const res = await api('/api/parse-url', {
        method: 'POST',
        body: JSON.stringify({ url: val }),
      });
      if (res.valid) {
        msg.textContent = '✓ Link ufficiale tutti.ch riconosciuto correttamente';
        msg.className = 'url-validation ok';
      } else {
        msg.textContent = 'Link non riconosciuto: copia un URL di ricerca da tutti.ch (contiene /q/...)';
        msg.className = 'url-validation err';
      }
    } catch {
      // ignore
    }
  });

  $('radarForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('radarId').value.trim();
    const locId = $('radarLocationSelect').value;
    const locObj =
      state.catalog.localities.find((l) => l.id === locId) || state.catalog.localities[0];
    const effectiveCategory = $('radarSubcategory').value || $('radarCategory').value || '';

    const dynamicFilters = {};
    document.querySelectorAll('[data-dyn-key]').forEach((el) => {
      if (el.value) dynamicFilters[el.dataset.dynKey] = el.value;
    });

    const payload = {
      name: $('radarName').value.trim() || 'Radar Ticino',
      mode: state.modalMode,
      officialUrl: $('radarOfficialUrl').value.trim(),
      query: $('radarQuery').value.trim(),
      category: effectiveCategory,
      location: locObj,
      postcodeFilter: $('radarPostcode').value.trim(),
      freeOnly: $('radarFreeOnly').checked,
      priceMin: $('radarFreeOnly').checked ? null : $('radarPriceMin').value,
      priceMax: $('radarFreeOnly').checked ? null : $('radarPriceMax').value,
      sellerType: $('radarSellerType').value,
      dynamicFilters,
      excludeKeywords:
        state.modalMode === 'url' ? $('radarExcludeUrl').value : $('radarExclude').value,
      includeKeywords: $('radarInclude').value,
      resetBaseline: Boolean(id),
    };

    try {
      const res = id
        ? await api(`/api/radars/${encodeURIComponent(id)}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await api('/api/radars', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      state.config = res.config;
      renderRadars();
      renderStatus();
      closeRadarModal();
      showToast('Radar salvato!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btnClearHistory').addEventListener('click', async () => {
    try {
      await api('/api/history', { method: 'DELETE' });
      state.history = [];
      renderFeed();
      showToast('Elenco svuotato');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btnGenerateTopic').addEventListener('click', async () => {
    try {
      const res = await api('/api/ntfy/generate-topic', { method: 'POST' });
      $('ntfyTopic').value = res.topic;
      updateNtfyDeepLink();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('ntfyTopic').addEventListener('input', updateNtfyDeepLink);
  $('ntfyServer').addEventListener('input', updateNtfyDeepLink);

  $('ntfyQuietHours').addEventListener('change', (e) => {
    $('quietHoursRow').classList.toggle('hidden', !e.target.checked);
  });

  $('ntfyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/settings/ntfy', {
        method: 'PUT',
        body: JSON.stringify({
          topic: $('ntfyTopic').value.trim(),
          server: $('ntfyServer').value.trim() || 'https://ntfy.sh',
          token: $('ntfyToken').value.trim(),
          priority: Number($('ntfyPriority').value),
          includePhoto: $('ntfyIncludePhoto').checked,
          quietHoursEnabled: $('ntfyQuietHours').checked,
          quietStart: $('ntfyQuietStart').value,
          quietEnd: $('ntfyQuietEnd').value,
        }),
      });
      state.config = res.config;
      renderStatus();
      showToast('Impostazioni ntfy.sh salvate!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btnTestNtfy').addEventListener('click', async () => {
    try {
      const res = await api('/api/ntfy/test', {
        method: 'POST',
        body: JSON.stringify({
          topic: $('ntfyTopic').value.trim(),
          server: $('ntfyServer').value.trim() || 'https://ntfy.sh',
          token: $('ntfyToken').value.trim(),
          priority: Number($('ntfyPriority').value),
        }),
      });
      if (res.ok) {
        showToast('Notifica di test inviata! Controlla il telefono.', 'success');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('pollInterval').addEventListener('input', (e) => {
    $('pollIntervalValue').textContent = e.target.value;
  });

  $('monitorForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/settings/monitor', {
        method: 'PUT',
        body: JSON.stringify({
          pollIntervalSeconds: Number($('pollInterval').value),
        }),
      });
      state.config.monitor = res.monitor;
      state.status = res.status;
      renderStatus();
      showToast(`Velocità aggiornata: ogni ${res.monitor.pollIntervalSeconds} secondi`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

async function init() {
  bindEvents();
  try {
    const [catalog, appState] = await Promise.all([api('/api/catalog'), api('/api/state')]);
    state.catalog = catalog;
    state.config = appState.config;
    state.status = appState.status;
    state.history = appState.history || [];

    populateCatalogSelects();
    renderRadars();
    renderFeed();
    renderSettingsForm();
    renderStatus();
    connectSSE();

    state.countdownTimer = setInterval(updateCountdown, 1000);
  } catch (err) {
    showToast(`Errore caricamento: ${err.message}`, 'error');
  }
}

init();
