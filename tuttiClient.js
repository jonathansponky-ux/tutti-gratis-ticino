import crypto from 'node:crypto';
import {
  OFFICIAL_CATEGORIES,
  TICINO_LOCALITIES,
  extractTuttiSearchToken,
  isTicinoPostcode,
} from './catalog.js';

const GRAPHQL_ENDPOINT = 'https://www.tutti.ch/api/v10/graphql';

const SEARCH_LISTINGS_QUERY = `
query SearchListingsByConstraints(
  $query: String,
  $constraints: ListingSearchConstraints,
  $category: ID,
  $first: Int!,
  $offset: Int!,
  $sort: ListingSortMode!,
  $direction: SortDirection!
) {
  searchListingsByQuery(
    query: $query
    constraints: $constraints
    category: $category
  ) {
    listings(first: $first, offset: $offset, sort: $sort, direction: $direction) {
      totalCount
      edges {
        node {
          listingID
          title
          body
          timestamp
          formattedPrice
          seoInformation {
            numericPrice
            deSlug
            frSlug
            itSlug
          }
          primaryCategory {
            categoryID
            label
          }
          postcodeInformation {
            postcode
            locationName
            canton
            cantonKey
          }
          sellerInfo {
            alias
            companyAd
          }
          thumbnail {
            normalRendition: rendition(width: 480, height: 360) {
              src
            }
          }
        }
      }
    }
  }
}
`;

const DEMO_LISTINGS_POOL = [
  {
    listingID: '9001001',
    title: 'Divano 3 posti IKEA Kivik grigio — ritiro oggi',
    body: 'Regalo divano 3 posti in ottimo stato per trasloco. Ritiro a Lugano centro.',
    formattedPrice: 'Gratis',
    price: 0,
    isFree: true,
    categoryId: 'furniture',
    categoryLabel: 'Mobili',
    postcode: '6900',
    locationName: 'Lugano',
    canton: 'TI',
    sellerAlias: 'Marco T.',
    isCompany: false,
    thumbnailUrl: '',
    url: 'https://www.tutti.ch/it/vi/ticino/casa-e-giardino/mobili/divano-3-posti-ikea-kivik/9001001',
  },
  {
    listingID: '9001002',
    title: 'Bicicletta city bike 28" funzionante',
    body: 'Regalo vecchia bici da città, freni ok, gomme da gonfiare. Ritiro a Bellinzona.',
    formattedPrice: 'Gratis',
    price: 0,
    isFree: true,
    categoryId: 'bicycles',
    categoryLabel: 'Biciclette',
    postcode: '6500',
    locationName: 'Bellinzona',
    canton: 'TI',
    sellerAlias: 'Elena R.',
    isCompany: false,
    thumbnailUrl: '',
    url: 'https://www.tutti.ch/it/vi/ticino/biciclette/city-bike/9001002',
  },
  {
    listingID: '9001003',
    title: 'Monitor Dell 24 pollici Full HD HDMI',
    body: 'Funziona perfettamente, cavo alimentazione incluso. Ritiro gratuito a Locarno.',
    formattedPrice: 'Gratis',
    price: 0,
    isFree: true,
    categoryId: 'monitors',
    categoryLabel: 'Monitor',
    postcode: '6600',
    locationName: 'Locarno',
    canton: 'TI',
    sellerAlias: 'Luca B.',
    isCompany: false,
    thumbnailUrl: '',
    url: 'https://www.tutti.ch/it/vi/ticino/computer-e-accessori/monitor/9001003',
  },
  {
    listingID: '9001004',
    title: 'Scaffale libreria in legno massello',
    body: 'Libreria alta 180 cm, già smontata e pronta al ritiro a Mendrisio.',
    formattedPrice: 'Gratis',
    price: 0,
    isFree: true,
    categoryId: 'furniture',
    categoryLabel: 'Mobili',
    postcode: '6850',
    locationName: 'Mendrisio',
    canton: 'TI',
    sellerAlias: 'Chiara M.',
    isCompany: false,
    thumbnailUrl: '',
    url: 'https://www.tutti.ch/it/vi/ticino/casa-e-giardino/mobili/9001004',
  },
  {
    listingID: '9001005',
    title: 'Macchina del caffè Nespresso perfettamente funzionante',
    body: 'Regalo per passaggio a macchina manuale. Ritiro ad Ascona.',
    formattedPrice: 'Gratis',
    price: 0,
    isFree: true,
    categoryId: 'householdAppliances',
    categoryLabel: 'Elettrodomestici',
    postcode: '6612',
    locationName: 'Ascona',
    canton: 'TI',
    sellerAlias: 'Paolo G.',
    isCompany: false,
    thumbnailUrl: '',
    url: 'https://www.tutti.ch/it/vi/ticino/casa-e-giardino/elettrodomestici/9001005',
  },
];

export function normalizeListing(raw) {
  const id = String(raw.listingID || raw.id || '');
  const formattedPrice = String(raw.formattedPrice || raw.priceFormatted || '').trim();
  const numericPriceRaw =
    raw.seoInformation?.numericPrice ??
    raw.numericPrice ??
    raw.price ??
    (typeof raw.price === 'number' ? raw.price : null);

  let price = numericPriceRaw !== null && numericPriceRaw !== undefined ? Number(numericPriceRaw) : null;
  if (Number.isNaN(price)) price = null;

  const isFree =
    price === 0 ||
    /^(gratis|gratuito|gratuit|free|0([.,]00)?\s*(chf)?|chf\s*0([.,]00)?)$/i.test(formattedPrice);

  const postcodeInfo = raw.postcodeInformation || raw.location || {};
  const postcode = String(postcodeInfo.postcode || raw.postcode || '').trim();
  const locationName = String(
    postcodeInfo.locationName || postcodeInfo.name || raw.locationName || ''
  ).trim();
  const cantonRaw = String(
    postcodeInfo.cantonKey || postcodeInfo.canton || raw.canton || ''
  )
    .trim()
    .toUpperCase();
  const canton =
    cantonRaw === 'TICINO' || cantonRaw === 'TESSIN'
      ? 'TI'
      : cantonRaw || (isTicinoPostcode(postcode) ? 'TI' : '');

  const primaryCategory = raw.primaryCategory || raw.category || {};
  const categoryId = String(primaryCategory.categoryID || primaryCategory.id || raw.categoryId || '');
  const categoryLabel = String(primaryCategory.label || primaryCategory.name || raw.categoryLabel || categoryId);

  const thumbnailUrl =
    raw.thumbnail?.normalRendition?.src ||
    raw.thumbnail?.src ||
    raw.thumbnailUrl ||
    (Array.isArray(raw.images) && raw.images[0]?.src) ||
    '';

  const slug = raw.seoInformation?.itSlug || raw.seoInformation?.deSlug || '';
  const url =
    raw.url ||
    (slug
      ? `https://www.tutti.ch/it/vi/${slug.replace(/^\/+/, '')}`
      : `https://www.tutti.ch/it/vi/${id}`);

  const sellerInfo = raw.sellerInfo || raw.seller || {};

  return {
    listingID: id,
    title: String(raw.title || 'Annuncio senza titolo').trim(),
    body: String(raw.body || raw.description || '').trim(),
    timestamp: raw.timestamp || new Date().toISOString(),
    formattedPrice: isFree ? 'Gratis' : formattedPrice || (price !== null ? `CHF ${price}` : ''),
    price: isFree ? 0 : price,
    isFree,
    categoryId,
    categoryLabel,
    postcode,
    locationName,
    canton,
    sellerAlias: String(sellerInfo.alias || raw.sellerAlias || '').trim(),
    isCompany: Boolean(sellerInfo.companyAd ?? raw.isCompany ?? false),
    thumbnailUrl,
    url,
  };
}

/**
 * Filtri client-side di sicurezza:
 * garantiscono che nessun annuncio fuori dal Ticino, a pagamento (quando Solo Gratis è attivo)
 * o contenente parole escluse (es. "cerco") possa far scattare una falsa notifica.
 */
export function matchesRadarSafetyFilters(listing, radar) {
  if (!listing.listingID) return false;

  // 1. Verifica Solo Gratis
  if (radar.mode !== 'url' && radar.freeOnly) {
    if (!listing.isFree) return false;
  } else if (radar.mode !== 'url') {
    if (radar.priceMin != null && listing.price != null && listing.price < radar.priceMin) {
      return false;
    }
    if (radar.priceMax != null && listing.price != null && listing.price > radar.priceMax) {
      return false;
    }
  }

  // 2. Verifica Canton Ticino / Comune / CAP
  if (radar.mode !== 'url') {
    const loc = radar.location || {};
    if (loc.canton === 'TI' || loc.id === 'geo-canton-ticino') {
      const inTicino = listing.canton === 'TI' || isTicinoPostcode(listing.postcode);
      if (listing.canton || listing.postcode) {
        if (!inTicino) return false;
      }
    }
    if (loc.type === 'city' && loc.name) {
      const cityMatch =
        listing.locationName.toLowerCase().includes(loc.name.toLowerCase()) ||
        (loc.postcode && listing.postcode.startsWith(String(loc.postcode)));
      if (listing.locationName && !cityMatch) return false;
    }
    if (radar.postcodeFilter) {
      const prefixes = radar.postcodeFilter
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      if (prefixes.length > 0 && listing.postcode) {
        const ok = prefixes.some((p) => listing.postcode.startsWith(p));
        if (!ok) return false;
      }
    }
  }

  // 3. Tipo inserzionista
  if (radar.mode !== 'url' && radar.sellerType) {
    if (radar.sellerType === 'private' && listing.isCompany) return false;
    if (radar.sellerType === 'company' && !listing.isCompany) return false;
  }

  // 4. Parole da includere / escludere
  const haystack = `${listing.title} ${listing.body}`.toLowerCase();

  if (Array.isArray(radar.excludeKeywords) && radar.excludeKeywords.length > 0) {
    for (const kw of radar.excludeKeywords) {
      if (kw && haystack.includes(kw.toLowerCase())) {
        return false;
      }
    }
  }

  if (Array.isArray(radar.includeKeywords) && radar.includeKeywords.length > 0) {
    const anyMatch = radar.includeKeywords.some((kw) => kw && haystack.includes(kw.toLowerCase()));
    if (!anyMatch) return false;
  }

  return true;
}

export class TuttiAdapter {
  constructor(options = {}) {
    this.demoMode = Boolean(options.demoMode ?? process.env.TUTTI_DEMO_MODE === '1');
    this.fetchImpl = options.fetchImpl || fetch;
    this.sdkClient = null;
    this.sdkAttempted = false;
    this.sdkAvailable = false;
    this.demoCounter = 0;
    this.localityCache = new Map();
    this.csrfToken = null;
    this.cookieHeader = '';
    this.csrfFetchedAt = 0;
  }

  async #ensureCsrfSession(forceRefresh = false) {
    const ageMs = Date.now() - this.csrfFetchedAt;
    if (!forceRefresh && this.csrfToken && this.cookieHeader && ageMs < 15 * 60 * 1000) {
      return { csrfToken: this.csrfToken, cookieHeader: this.cookieHeader };
    }

    const res = await this.fetchImpl('https://www.tutti.ch/it', {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'it-CH,it;q=0.9,en;q=0.5',
      },
    });

    const rawCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')]
          : [];

    const pairs = [];
    let token = null;
    for (const c of rawCookies) {
      const firstPart = String(c).split(';')[0].trim();
      if (!firstPart) continue;
      pairs.push(firstPart);
      if (firstPart.startsWith('tutti_csrftoken=')) {
        token = firstPart.slice('tutti_csrftoken='.length).trim();
      }
    }

    this.cookieHeader = pairs.join('; ');
    this.csrfToken = token;
    this.csrfFetchedAt = Date.now();
    return { csrfToken: this.csrfToken, cookieHeader: this.cookieHeader };
  }

  async #ensureSdk() {
    if (this.demoMode) return null;
    if (this.sdkAttempted) return this.sdkClient;
    this.sdkAttempted = true;
    try {
      const mod = await import('tutti-api');
      if (mod?.TuttiClient) {
        this.sdkClient = new mod.TuttiClient({ language: 'it' });
        this.sdkAvailable = true;
      }
    } catch {
      this.sdkAvailable = false;
      this.sdkClient = null;
    }
    return this.sdkClient;
  }

  getEngineInfo() {
    if (this.demoMode) {
      return { mode: 'demo', label: 'Modalità Demo (dati simulati Ticino)' };
    }
    if (this.sdkAvailable) {
      return { mode: 'tutti-api', label: 'API Ufficiale tutti.ch (SDK tutti-api)' };
    }
    return { mode: 'graphql-direct', label: 'API Ufficiale tutti.ch (GraphQL + CSRF)' };
  }

  async getCategories() {
    const sdk = await this.#ensureSdk();
    if (sdk?.categories?.tree) {
      try {
        const tree = await sdk.categories.tree();
        if (Array.isArray(tree) && tree.length > 0) {
          const mapNode = (node) => ({
            id: node.id || node.categoryID || '',
            label: node.label || node.name || node.id || '',
            children: Array.isArray(node.children) ? node.children.map(mapNode) : [],
          });
          return [{ id: '', label: 'Tutte le categorie', children: [] }, ...tree.map(mapNode)];
        }
      } catch {
        // Fallback al catalogo ufficiale locale
      }
    }
    return OFFICIAL_CATEGORIES;
  }

  async searchLocalities(query) {
    const q = String(query || '').trim();
    if (!q) return TICINO_LOCALITIES;

    const sdk = await this.#ensureSdk();
    if (sdk?.localities?.search) {
      try {
        const results = await sdk.localities.search(q);
        if (Array.isArray(results) && results.length > 0) {
          return results.map((loc) => ({
            id: loc.id || loc.localityId || '',
            name: loc.name || loc.label || '',
            postcode: loc.postcode || loc.zip || '',
            canton: loc.canton || loc.cantonKey || '',
            type: loc.type || 'locality',
            raw: loc,
          }));
        }
      } catch {
        // Fallback locale
      }
    }

    const lower = q.toLowerCase();
    return TICINO_LOCALITIES.filter(
      (l) =>
        l.name.toLowerCase().includes(lower) ||
        (l.postcode && String(l.postcode).startsWith(lower))
    );
  }

  async getCategoryFilters(categoryId) {
    if (!categoryId) return [];
    const sdk = await this.#ensureSdk();
    if (sdk?.search) {
      try {
        const res = await sdk.search().category(categoryId).updateFilters();
        if (Array.isArray(res?.availableFilters)) {
          return res.availableFilters;
        }
      } catch {
        // Ritorna lista vuota se non disponibile offline
      }
    }
    return [];
  }

  async #resolveSdkLocality(sdk, locationObj) {
    if (!locationObj || !sdk?.localities?.search) return null;
    if (locationObj.raw) return locationObj.raw;

    const key = locationObj.id || locationObj.name;
    if (this.localityCache.has(key)) return this.localityCache.get(key);

    const searchTerm =
      locationObj.id === 'geo-canton-ticino' ? 'Ticino' : locationObj.name || 'Ticino';
    try {
      const results = await sdk.localities.search(searchTerm);
      if (Array.isArray(results) && results.length > 0) {
        const exact =
          results.find((r) => r.id === locationObj.id) ||
          results.find((r) => String(r.name || '').toLowerCase() === searchTerm.toLowerCase()) ||
          results[0];
        this.localityCache.set(key, exact);
        return exact;
      }
    } catch {
      return null;
    }
    return null;
  }

  async searchByRadar(radar, { limit = 30 } = {}) {
    if (this.demoMode) {
      return this.#searchDemo(radar);
    }

    const sdk = await this.#ensureSdk();
    if (sdk) {
      return this.#searchViaSdk(sdk, radar, limit);
    }
    return this.#searchViaDirectGraphql(radar, limit);
  }

  async #searchViaSdk(sdk, radar, limit) {
    if (radar.mode === 'url' && radar.officialUrl) {
      const token = extractTuttiSearchToken(radar.officialUrl);
      if (!token) {
        throw new Error('Link tutti.ch non valido: copia un link di ricerca ufficiale da tutti.ch');
      }
      const page = await sdk.browse(token).fetch();
      const normalized = (page.listings || []).slice(0, limit).map(normalizeListing);
      return {
        totalCount: page.totalCount ?? normalized.length,
        listings: normalized.filter((l) => matchesRadarSafetyFilters(l, radar)),
      };
    }

    let builder = sdk.search(radar.query || '');
    if (radar.category) {
      builder = builder.category(radar.category);
    }
    if (radar.freeOnly) {
      builder = builder.freeOnly();
    } else if (radar.priceMin != null || radar.priceMax != null) {
      const priceConstraint = {};
      if (radar.priceMin != null) priceConstraint.min = radar.priceMin;
      if (radar.priceMax != null) priceConstraint.max = radar.priceMax;
      builder = builder.price(priceConstraint);
    }

    if (radar.location) {
      const resolvedLoc = await this.#resolveSdkLocality(sdk, radar.location);
      if (resolvedLoc) {
        builder = builder.location(resolvedLoc);
      }
    }

    if (radar.sellerType) {
      builder = builder.select('companyAd', radar.sellerType);
    }

    if (radar.dynamicFilters && typeof radar.dynamicFilters === 'object') {
      for (const [filterKey, filterVal] of Object.entries(radar.dynamicFilters)) {
        if (filterVal === '' || filterVal == null) continue;
        if (Array.isArray(filterVal)) {
          if (filterVal.length > 0) builder = builder.multiSelect(filterKey, filterVal);
        } else if (typeof filterVal === 'object' && ('min' in filterVal || 'max' in filterVal)) {
          builder = builder.interval(filterKey, filterVal);
        } else {
          builder = builder.select(filterKey, String(filterVal));
        }
      }
    }

    builder = builder.sort('timestamp', 'desc');
    const page = await builder.fetch();
    const normalized = (page.listings || []).slice(0, limit).map(normalizeListing);

    return {
      totalCount: page.totalCount ?? normalized.length,
      listings: normalized.filter((l) => matchesRadarSafetyFilters(l, radar)),
    };
  }

  async #postGraphqlWithHeaders(payloadStr, headers) {
    return this.fetchImpl(GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers,
      body: payloadStr,
    });
  }

  async #searchViaDirectGraphql(radar, limit) {
    const hash = crypto.randomUUID();
    const now = new Date();
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}-${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const constraints = {};
    if (radar.freeOnly) {
      constraints.price = { freeOnly: true };
    } else if (radar.priceMin != null || radar.priceMax != null) {
      constraints.price = {
        freeOnly: false,
        ...(radar.priceMin != null ? { min: radar.priceMin } : {}),
        ...(radar.priceMax != null ? { max: radar.priceMax } : {}),
      };
    }

    const variables = {
      query: radar.query || null,
      constraints: Object.keys(constraints).length > 0 ? constraints : null,
      category: radar.category || null,
      first: Math.max(limit, 50),
      offset: 0,
      sort: 'TIMESTAMP',
      direction: 'DESCENDING',
    };

    const payloadStr = JSON.stringify({
      query: SEARCH_LISTINGS_QUERY,
      variables,
    });

    // Tentativo 1: Web GraphQL con sessione CSRF ufficiale (tutti_csrftoken + Cookie)
    const session = await this.#ensureCsrfSession(false);
    const webHeaders = {
      'Content-Type': 'application/json',
      Accept: '*/*',
      'Accept-Language': 'it-CH,it;q=0.9,en;q=0.5',
      Origin: 'https://www.tutti.ch',
      Referer: 'https://www.tutti.ch/it',
      'X-Tutti-Hash': hash,
      'X-Tutti-Source': `web r1.0-${dateStamp}`,
      'X-Tutti-Client-Identifier': `web/1.0.0+env-live.git-${hash.slice(0, 8)}`,
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0',
      ...(session.csrfToken ? { 'x-csrf-token': session.csrfToken } : {}),
      ...(session.cookieHeader ? { Cookie: session.cookieHeader } : {}),
    };

    let res = await this.#postGraphqlWithHeaders(payloadStr, webHeaders);

    // Se 403, rigenera sessione CSRF una volta
    if (res.status === 403) {
      const freshSession = await this.#ensureCsrfSession(true);
      res = await this.#postGraphqlWithHeaders(payloadStr, {
        ...webHeaders,
        'X-Tutti-Hash': crypto.randomUUID(),
        ...(freshSession.csrfToken ? { 'x-csrf-token': freshSession.csrfToken } : {}),
        ...(freshSession.cookieHeader ? { Cookie: freshSession.cookieHeader } : {}),
      });
    }

    // Tentativo 2: Header client mobile Android (non richiede CSRF web)
    if (res.status === 403) {
      const mobileHash = crypto.randomUUID();
      res = await this.#postGraphqlWithHeaders(payloadStr, {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Accept-Language': 'it-CH',
        'X-Tutti-Hash': mobileHash,
        'X-Tutti-Source': 'android 2.50.0',
        'X-Tutti-Client-Identifier': `android/2.50.0`,
        'User-Agent': 'okhttp/4.12.0',
      });
    }

    if (!res.ok) {
      const errSnippet = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 140);
      throw new Error(
        `HTTP ${res.status} da tutti.ch (${res.statusText})${errSnippet ? ` · ${errSnippet}` : ''}`
      );
    }

    const json = await res.json();
    if (json.errors?.length) {
      throw new Error(`Errore GraphQL tutti.ch: ${json.errors[0].message || 'sconosciuto'}`);
    }

    const listingsObj = json?.data?.searchListingsByQuery?.listings;
    const edges = listingsObj?.edges || [];
    const normalized = edges.map((e) => normalizeListing(e.node || {})).filter((l) => l.listingID);

    return {
      totalCount: listingsObj?.totalCount ?? normalized.length,
      listings: normalized.filter((l) => matchesRadarSafetyFilters(l, radar)),
    };
  }

  #searchDemo(radar) {
    this.demoCounter += 1;
    const base = DEMO_LISTINGS_POOL.map((item) => ({
      ...item,
      timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
    }));

    // Dopo la prima scansione (baseline), simula l'arrivo di un nuovo annuncio gratuito in Ticino
    if (this.demoCounter >= 2) {
      const dynamicId = String(9002000 + this.demoCounter);
      base.unshift({
        listingID: dynamicId,
        title: `Tavolino da salotto in legno — appena pubblicato (#${this.demoCounter})`,
        body: 'Regalo tavolino in buone condizioni, ritiro gratuito oggi a Lugano Paradiso.',
        formattedPrice: 'Gratis',
        price: 0,
        isFree: true,
        categoryId: radar.category || 'furniture',
        categoryLabel: 'Mobili',
        postcode: '6900',
        locationName: 'Lugano',
        canton: 'TI',
        sellerAlias: 'Giulia S.',
        isCompany: false,
        thumbnailUrl: '',
        timestamp: new Date().toISOString(),
        url: `https://www.tutti.ch/it/vi/ticino/casa-e-giardino/mobili/tavolino-demo/${dynamicId}`,
      });
    }

    const filtered = base.filter((l) => matchesRadarSafetyFilters(l, radar));
    return {
      totalCount: filtered.length,
      listings: filtered,
    };
  }
}
