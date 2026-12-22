// Reglas de categorización extra: España ampliada (siempre activa) y paquetes por país (se activan en Ajustes).
// Las de serie (defaults.ts) no se tocan: estas van detrás, así que solo clasifican lo que antes quedaba «Sin categoría».
// Ojo: la palabra solo tiene que EMPEZAR limpia (no hay límite por la derecha). Evitar palabras cortas o que empiecen otras (p. ej. «bar», «sky», «costa»).
import type { Rule } from "./categorize";

const r = (category: string, ...kws: string[]): Rule[] => kws.map(keyword => ({ keyword, category }));

/** Antes que las de serie: casos donde una regla de serie los clasificaría mal (p. ej. «repsol luz» no es gasolina). */
export const ES_PRIORIDAD: Rule[] = [
  ...r("Vivienda y suministros", "repsol luz", "repsol gas", "repsol electricidad", "repsol hogar", "iberdrola clientes"),
  ...r("Suscripciones", "movistar plus", "movistar+", "amazon music", "amazon kindle", "amazon audible"),
];

/** España ampliada + servicios internacionales habituales. Siempre activa, detrás de las de serie. */
export const ES_AMPLIADA: Rule[] = [
  ...r("Supermercado", "supermercado", "hipermercado", "supermercados dia", "super dia", "alimerka", "bonpreu", "bon preu", "esclat", "caprabo", "condis", "supersol", "masymas", "mas y mas", "coviran", "supeco", "dialprix", "supercor", "sorli", "vegalsa", "eroski city", "uvesco", "hiperdino", "ametller", "bm supermercados", "carniceria", "fruteria", "pescaderia", "charcuteria", "verduleria", "ultramarinos", "makro"),
  ...r("Restaurantes", "restaurant", "bistro", "brasserie", "trattoria", "ristorante", "takeaway", "cerveceria", "sidreria", "marisqueria", "hamburgueseria", "asador", "meson", "heladeria", "chiringuito", "burger king", "foster", "vips", "ginos", "tgb", "100 montaditos", "lizarran", "goiko", "five guys", "rodilla", "starbucks", "tim hortons", "dunkin", "la tagliatella", "domino", "pizza hut", "papa john", "taco bell", "udon", "kebab", "deliveroo", "krispy kreme", "coffee"),
  ...r("Transporte", "petronor", "plenoil", "ballenoil", "moeve", "estacion de servicio", "autopista", "via-t", "telepeaje", "alvia", "cercanias", "tmb", "tussam", "bicimad", "bicing", "abono transporte", "consorcio de transportes", "consorcio transportes", "freenow", "free now", "flixbus", "monbus", "autocares", "dgt", "norauto", "midas", "feu vert", "neumaticos", "aparcamiento", "telpark", "empark", "zona azul", "ouigo", "iryo", "avlo"),
  ...r("Vivienda y suministros", "hipoteca", "prestamo hipotecario", "totalenergies", "holaluz", "lucera", "som energia", "curenergia", "gas natural", "nedgia", "canal de isabel", "canal isabel", "aqualia", "agbar", "aigues", "emasesa", "orange", "masmovil", "yoigo", "pepephone", "digi spain", "lowi", "jazztel", "euskaltel", "adamo", "finetwork", "simyo", "lycamobile", "edp energia"),
  ...r("Suscripciones", "apple.com/bill", "apple music", "apple one", "apple tv", "google one", "google storage", "microsoft 365", "office 365", "onedrive", "dropbox", "adobe", "notion", "canva", "chatgpt", "anthropic", "claude.ai", "github", "midjourney", "audible", "dazn", "filmin", "paramount", "crunchyroll", "skyshowtime", "atresplayer", "rakuten tv", "mubi", "strava", "duolingo", "linkedin premium", "patreon", "nordvpn", "proton", "1password", "tidal", "deezer", "prime video"),
  ...r("Compras", "amzn", "oysho", "lefties", "springfield", "cortefiel", "women secret", "tezenis", "calzedonia", "sfera", "pepe jeans", "levis", "nike", "adidas", "foot locker", "sprinter", "jd sports", "forum sport", "shein", "temu", "aliexpress", "miravia", "pccomponentes", "mediamarkt", "media markt", "fnac", "worten", "castorama", "bricomart", "bauhaus", "brico depot", "bricodepot", "maisons du monde", "zara home", "kiwoko", "tiendanimal", "conforama", "juguettos", "druni", "sephora", "primor", "perfumeria", "douglas", "rituals", "libreria", "casa del libro", "papeleria", "wallapop", "vinted", "ebay", "etsy", "estanco"),
  ...r("Salud", "parafarmacia", "hospital", "fisioterapia", "fisio", "psicolog", "ginecolog", "dermatolog", "podolog", "centro medico", "quironsalud", "hm hospitales", "vithas", "sanitas", "adeslas", "asisa", "dkv", "general optica", "alain afflelou", "multiopticas", "dental", "dentix", "vitaldent", "basic-fit", "basic fit", "vivagym", "holmes place", "altafit", "mcfit", "fitness", "crossfit", "pilates", "yoga"),
  ...r("Ocio y viajes", "iberia", "air europa", "volotea", "binter", "easyjet", "jet2", "wizz", "lufthansa", "klm", "air france", "british airways", "norwegian", "logitravel", "edreams", "kiwi.com", "skyscanner", "trivago", "hotel", "hostal", "hostel", "parador", "camping", "rentalcars", "europcar", "hertz", "sixt", "goldcar", "cinesa", "yelmo", "kinepolis", "teatro", "entradas", "ticketmaster", "atrapalo", "eventbrite", "concierto", "museo", "port aventura", "steam", "playstation", "nintendo", "xbox", "epic games"),
  ...r("Comisiones", "descubierto", "cuota anual", "cuota tarjeta", "comision"),
  ...r("Intereses y rendimientos", "dividendo", "rendimientos", "dividend"),
  ...r("Nómina e ingresos", "salario", "sueldo", "paga extra", "haberes", "retribucion", "payroll", "salary", "prestacion por desempleo", "servicio publico de empleo"),
  ...r("Compra de fondos", "renta 4", "inversis"),
  ...r("Inversión (aportación)", "degiro", "trade republic", "interactive brokers", "xtb", "etoro", "scalable capital", "bitpanda", "coinbase", "binance", "kraken", "bit2me"),
  ...r("Otros gastos", "seguro", "mapfre", "mutua madrilena", "linea directa", "allianz", "axa seguros", "pelayo", "reale seguros", "generali", "santalucia", "ocaso", "agencia tributaria", "aeat", "seguridad social", "tesoreria general", "ayuntamiento", "impuesto", "correos", "veterinari", "reintegro cajero", "cajero", "retirada de efectivo", "disposicion de efectivo"),
];

export interface Paquete { id: string; nombre: string; bandera: string; reglas: Rule[] }

export const PAQUETES: Paquete[] = [
  { id: "gb", nombre: "Reino Unido", bandera: "🇬🇧", reglas: [
    ...r("Supermercado", "tesco", "sainsbury", "asda", "morrisons", "waitrose", "ocado", "co-op", "marks & spencer", "marks and spencer", "m&s", "iceland foods", "budgens", "londis", "nisa local", "costcutter", "farmfoods", "booths", "whole foods", "planet organic", "groceries"),
    ...r("Restaurantes", "pret a manger", "greggs", "costa coffee", "nando", "wagamama", "pizza express", "wetherspoon", "greene king", "wasabi", "cafe nero", "caffe nero", "bakery", "fish & chips", "pub & kitchen", "gastropub"),
    ...r("Transporte", "tfl", "transport for london", "oyster", "trainline", "national rail", "avanti", "lner", "great western", "gwr", "scotrail", "crosscountry", "southeastern", "southern rail", "northern trains", "transpennine", "megabus", "national express", "santander cycles", "addison lee", "ulez", "congestion charge", "dart charge", "parkmobile", "ringgo", "justpark", "ncp", "esso", "texaco", "dvla", "car park", "petrol", "kwik fit", "halfords"),
    ...r("Vivienda y suministros", "council tax", "thames water", "severn trent", "united utilities", "yorkshire water", "anglian water", "southern water", "welsh water", "british gas", "octopus energy", "e.on next", "eon next", "edf energy", "scottish power", "ovo energy", "bulb energy", "shell energy", "utilita", "utility warehouse", "bt group", "bt broadband", "virgin media", "sky broadband", "sky digital", "plusnet", "talktalk", "giffgaff", "tv licen", "openrent", "spareroom", "mortgage", "ground rent", "service charge"),
    ...r("Suscripciones", "now tv", "britbox", "itvx", "spotify uk"),
    ...r("Compras", "john lewis", "argos", "currys", "b&q", "wickes", "homebase", "dunelm", "tk maxx", "tkmaxx", "asos", "boohoo", "waterstones", "whsmith", "wh smith", "the range", "poundland", "home bargains", "screwfix", "toolstation", "apple store", "new look", "river island", "sports direct", "hobbycraft", "hamleys", "the entertainer", "paperchase", "oliver bonas", "the body shop", "space nk", "very.co.uk"),
    ...r("Salud", "boots", "superdrug", "specsavers", "vision express", "pharmacy", "prescription", "dentist", "optician", "physio", "osteopath", "bupa", "vitality", "holland & barrett", "holland and barrett", "puregym", "pure gym", "the gym group", "david lloyd", "anytime fitness", "virgin active", "third space"),
    ...r("Ocio y viajes", "odeon", "vue cinema", "cineworld", "everyman", "picturehouse", "see tickets", "national trust", "english heritage", "theatre", "museum", "cinema", "premier inn", "travelodge", "hilton", "marriott", "holiday inn", "virgin atlantic", "lastminute", "hostelworld", "expedia", "eurostar"),
    ...r("Comisiones", "monthly account fee", "account fee", "overdraft", "foreign transaction fee", "non-sterling", "non sterling", "fx fee", "atm fee"),
    ...r("Intereses y rendimientos", "interest paid", "gross interest", "interest earned", "interest payment"),
    ...r("Nómina e ingresos", "wages", "child benefit", "universal credit", "dwp", "tax refund"),
    ...r("Compra de fondos", "hargreaves lansdown", "nutmeg", "moneybox", "interactive investor", "aj bell", "wealthify"),
    ...r("Inversión (aportación)", "freetrade", "trading 212", "trading212"),
    ...r("Otros gastos", "cash withdrawal", "cashpoint", "hmrc", "gov.uk", "royal mail"),
  ] },
];

/** Reglas de los paquetes activados (España ampliada no depende de esto). */
export const reglasPaquetes = (ids?: string[]): Rule[] => PAQUETES.filter(p => ids?.includes(p.id)).flatMap(p => p.reglas);
