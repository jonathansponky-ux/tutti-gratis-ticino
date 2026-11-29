/**
 * Catalogo ufficiale italiano di tutti.ch (categorie, sottocategorie, località del Ticino e filtri standard).
 * Quando il server è online, questi elenchi possono essere sincronizzati live direttamente dall'API di tutti.ch
 * tramite client.categories.tree(), client.localities.search() e updateFilters().
 */

export const OFFICIAL_CANTON_TICINO = {
  id: 'geo-canton-ticino',
  name: 'Canton Ticino (tutto)',
  canton: 'TI',
  cantonName: 'Ticino',
  type: 'canton',
  postcodePrefix: '65-69',
};

export const TICINO_LOCALITIES = [
  OFFICIAL_CANTON_TICINO,
  { id: 'geo-city-lugano', name: 'Lugano', postcode: '6900', canton: 'TI', type: 'city' },
  { id: 'geo-city-bellinzona', name: 'Bellinzona', postcode: '6500', canton: 'TI', type: 'city' },
  { id: 'geo-city-locarno', name: 'Locarno', postcode: '6600', canton: 'TI', type: 'city' },
  { id: 'geo-city-mendrisio', name: 'Mendrisio', postcode: '6850', canton: 'TI', type: 'city' },
  { id: 'geo-city-chiasso', name: 'Chiasso', postcode: '6830', canton: 'TI', type: 'city' },
  { id: 'geo-city-ascona', name: 'Ascona', postcode: '6612', canton: 'TI', type: 'city' },
  { id: 'geo-city-giubiasco', name: 'Giubiasco', postcode: '6512', canton: 'TI', type: 'city' },
  { id: 'geo-city-minusio', name: 'Minusio', postcode: '6648', canton: 'TI', type: 'city' },
  { id: 'geo-city-losone', name: 'Losone', postcode: '6616', canton: 'TI', type: 'city' },
  { id: 'geo-city-biasca', name: 'Biasca', postcode: '6710', canton: 'TI', type: 'city' },
  { id: 'geo-city-massagno', name: 'Massagno', postcode: '6900', canton: 'TI', type: 'city' },
  { id: 'geo-city-paradiso', name: 'Paradiso', postcode: '6900', canton: 'TI', type: 'city' },
  { id: 'geo-city-muralto', name: 'Muralto', postcode: '6600', canton: 'TI', type: 'city' },
  { id: 'geo-city-gordola', name: 'Gordola', postcode: '6596', canton: 'TI', type: 'city' },
  { id: 'geo-city-stabio', name: 'Stabio', postcode: '6855', canton: 'TI', type: 'city' },
  { id: 'geo-city-capriasca', name: 'Capriasca (Tesserete)', postcode: '6950', canton: 'TI', type: 'city' },
  { id: 'geo-city-agno', name: 'Agno', postcode: '6982', canton: 'TI', type: 'city' },
  { id: 'geo-city-caslano', name: 'Caslano', postcode: '6987', canton: 'TI', type: 'city' },
  { id: 'geo-city-manno', name: 'Manno', postcode: '6928', canton: 'TI', type: 'city' },
  { id: 'geo-city-balerna', name: 'Balerna', postcode: '6828', canton: 'TI', type: 'city' },
  { id: 'geo-city-morbio-inferiore', name: 'Morbio Inferiore', postcode: '6834', canton: 'TI', type: 'city' },
  { id: 'geo-city-tenero-contra', name: 'Tenero-Contra', postcode: '6598', canton: 'TI', type: 'city' },
  { id: 'geo-city-faido', name: 'Faido', postcode: '6760', canton: 'TI', type: 'city' },
  { id: 'geo-city-airolo', name: 'Airolo', postcode: '6780', canton: 'TI', type: 'city' },
];

/**
 * Categorie ufficiali tutti.ch (ID ufficiali GraphQL + etichette in italiano).
 */
export const OFFICIAL_CATEGORIES = [
  {
    id: '',
    label: 'Tutte le categorie',
    children: [],
  },
  {
    id: 'household',
    label: 'Casa e giardino',
    children: [
      { id: 'furniture', label: 'Mobili' },
      { id: 'decorationAccessories', label: 'Decorazione e accessori' },
      { id: 'kitchenDining', label: 'Cucina e sala da pranzo' },
      { id: 'householdAppliances', label: 'Elettrodomestici' },
      { id: 'lighting', label: 'Lampade e illuminazione' },
      { id: 'gardenBalcony', label: 'Giardino e balcone' },
      { id: 'diyCrafts', label: 'Fai da te e bricolage' },
      { id: 'otherHousehold', label: 'Altro per la casa' },
    ],
  },
  {
    id: 'computersElectronics',
    label: 'Computer e accessori',
    children: [
      { id: 'computers', label: 'Computer e PC' },
      { id: 'notebooks', label: 'Notebook e portatili' },
      { id: 'tablets', label: 'Tablet' },
      { id: 'monitors', label: 'Monitor' },
      { id: 'components', label: 'Componenti e accessori' },
      { id: 'printersScanners', label: 'Stampanti e scanner' },
      { id: 'software', label: 'Software' },
    ],
  },
  {
    id: 'phonesNavigation',
    label: 'Telefoni e navigazione',
    children: [
      { id: 'mobilePhones', label: 'Cellulari e smartphone' },
      { id: 'phoneAccessories', label: 'Accessori per cellulari' },
      { id: 'smartwatches', label: 'Smartwatch' },
    ],
  },
  {
    id: 'tvAudioPhoto',
    label: 'TV, audio e foto',
    children: [
      { id: 'tvVideo', label: 'TV e video' },
      { id: 'hifiAudio', label: 'Hi-Fi e audio' },
      { id: 'photoCamcorders', label: 'Foto e videocamere' },
    ],
  },
  {
    id: 'gamesConsoles',
    label: 'Videogiochi e console',
    children: [
      { id: 'consoles', label: 'Console' },
      { id: 'videoGames', label: 'Videogiochi' },
    ],
  },
  {
    id: 'bicycles',
    label: 'Biciclette',
    children: [
      { id: 'cityBikes', label: 'City bike' },
      { id: 'mountainBikes', label: 'Mountain bike' },
      { id: 'eBikes', label: 'E-Bike' },
      { id: 'kidsBikes', label: 'Bici per bambini' },
      { id: 'bikeAccessories', label: 'Accessori bici' },
    ],
  },
  {
    id: 'sportOutdoor',
    label: 'Sport e outdoor',
    children: [
      { id: 'winterSports', label: 'Sport invernali' },
      { id: 'fitness', label: 'Fitness' },
      { id: 'camping', label: 'Campeggio' },
      { id: 'waterSports', label: 'Sport acquatici' },
      { id: 'otherSport', label: 'Altri sport' },
    ],
  },
  {
    id: 'babyKids',
    label: 'Bambini e neonati',
    children: [
      { id: 'strollers', label: 'Passeggini e carrozzine' },
      { id: 'kidsClothing', label: 'Abbigliamento bambini' },
      { id: 'toys', label: 'Giocattoli' },
      { id: 'kidsFurniture', label: 'Camerette e mobili' },
    ],
  },
  {
    id: 'clothingAccessories',
    label: 'Abbigliamento e accessori',
    children: [
      { id: 'womensClothing', label: 'Abbigliamento donna' },
      { id: 'mensClothing', label: 'Abbigliamento uomo' },
      { id: 'shoes', label: 'Scarpe' },
      { id: 'bagsAccessories', label: 'Borse e accessori' },
      { id: 'watchesJewelry', label: 'Orologi e gioielli' },
    ],
  },
  {
    id: 'booksMedia',
    label: 'Libri, film e musica',
    children: [
      { id: 'books', label: 'Libri' },
      { id: 'moviesDvd', label: 'Film e DVD' },
      { id: 'musicCdsVinyl', label: 'CD e vinili' },
    ],
  },
  {
    id: 'musicInstruments',
    label: 'Strumenti musicali',
    children: [],
  },
  {
    id: 'antiquesArt',
    label: 'Antiquariato e arte',
    children: [],
  },
  {
    id: 'collectibles',
    label: 'Collezionismo',
    children: [],
  },
  {
    id: 'vehicles',
    label: 'Veicoli',
    children: [
      { id: 'cars', label: 'Auto' },
      { id: 'motorcycles', label: 'Moto e scooter' },
      { id: 'carAccessories', label: 'Accessori auto' },
    ],
  },
  {
    id: 'animals',
    label: 'Animali',
    children: [
      { id: 'animalAccessories', label: 'Accessori per animali' },
    ],
  },
  {
    id: 'businessIndustry',
    label: 'Commercio e industria',
    children: [],
  },
  {
    id: 'ticketsVouchers',
    label: 'Biglietti e buoni',
    children: [],
  },
  {
    id: 'other',
    label: 'Altro',
    children: [],
  },
];

export const OFFICIAL_SELLER_TYPES = [
  { value: '', label: 'Tutti gli inserzionisti' },
  { value: 'private', label: 'Solo Privati' },
  { value: 'company', label: 'Solo Aziende' },
];

export const OFFICIAL_SORT_MODES = [
  { value: 'timestamp:desc', label: 'Più recenti (consigliato per notifiche istantanee)' },
  { value: 'relevance:desc', label: 'Rilevanza' },
];

/**
 * Controlla se un CAP svizzero appartiene al Canton Ticino (6500 - 6999, escludendo Grigioni italiano se necessario,
 * oppure verificando canton === 'TI').
 */
export function isTicinoPostcode(postcode) {
  if (!postcode) return false;
  const num = Number.parseInt(String(postcode).trim(), 10);
  if (Number.isNaN(num)) return false;
  // CAP ticinesi: 6500-6999 (esclusi 6535-6565 Mesolcina/Calanca GR se canton è specificato, ma il controllo canton='TI' ha priorità)
  return num >= 6500 && num <= 6999;
}

/**
 * Estrae il searchToken ufficiale da un link di ricerca copiato da tutti.ch.
 * Esempio: https://www.tutti.ch/it/q/ticino/Ak8DAlMDAkZSlcHJpY2XDAACRk6hsb2NhdGlvbrFnZW8tY2FudG9uLXRpY2lub8A
 */
export function extractTuttiSearchToken(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Se l'utente ha incollato direttamente il token (es. Ak8D...)
  if (/^[A-Za-z0-9_-]{16,}$/.test(trimmed) && !trimmed.includes('://')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname.includes('tutti.ch')) return null;
    // Pattern ufficiale: /{lang}/q/{slug}/{token} oppure /{lang}/q/suche/{token}
    const parts = parsed.pathname.split('/').filter(Boolean);
    const qIndex = parts.indexOf('q');
    if (qIndex !== -1 && parts.length > qIndex + 2) {
      return parts[qIndex + 2];
    }
    if (qIndex !== -1 && parts.length === qIndex + 2 && parts[qIndex + 1].length >= 16) {
      return parts[qIndex + 1];
    }
  } catch {
    return null;
  }
  return null;
}
