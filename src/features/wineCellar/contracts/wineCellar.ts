import {
  asArray,
  asNumber,
  asObject,
  asString,
  ContractError,
  type JsonObject,
} from "@/core/contracts/read";

/* =========================
   Cave à vins

   Contrat complet : ../Backend/docs/wine-cellar-contract.md
   (§ 2 format, § 7 côté PWA). Capacité
   wineCellar (contrat multi-environnements § 3.4). Lecteur
   repris de HomeTools (../HomeTools/src/contracts/
   wineCellar.ts), même comportement.

   wine/cellar.json (exportWineCellar, version 2, republié
   après chaque événement WIN et par le housekeeping) :
   listes de référence complètes (éléments inutilisés
   compris) et identifiants dans les vins, qui gardent les
   libellés résolus :
     { "version": 2, "generatedAt": "…",
       "countries":   [ { "id": 1, "name": "France" } ],
       "regions":     [ { "id": 9, "countryId": 1,
                          "name": "Pauillac" } ],
       "wineries":    [ { "id": 1, "name": "…" } ],
       "bottleSizes": [ { "id": 1, "name": "Bottle 75 cl",
                          "factor": 1, "sortOrder": 10 } ],
       "locations":   [ { "id": 3, "name": "EC",
                          "levelCount": 7 } ],
       "wines": [ { "id": 12, "name": "…", "vintage": 1989,
                    "country": "France", "countryId": 1,
                    "region": "Pauillac", "regionId": 9,
                    "color": "Red", "winery": null,
                    "wineryId": null, "bottleSizeId": 1,
                    "bottleSize": "Bottle 75 cl",
                    "quantity": 1, "locationId": 3,
                    "location": "EC", "locationLevel": 6,
                    "locationLabel": "EC6",
                    "priceChf": 100.0, "favorite": false,
                    "drinkBefore": 2010, "holdUntil": null,
                    "purchasedAt": null, "comments": "…",
                    "photo": "wine/Etiquettes/w12.jpg",
                    "updatedAt": "…",
                    "tastings": [ { "id": 31, "date": "2016-12",
                                    "note": "…" } ] } ] }
   Un emplacement y est un meuble nommé, avec un nombre
   d'étages facultatif (1 en haut) ; l'étage est dans le vin.

   Vins triés par nom puis millésime, tous compris
   (quantity 0 = vin bu, historique). Dégustations de la plus
   récente à la plus ancienne ; dates partielles possibles
   (AAAA, AAAA-MM, AAAA-xx), gardées telles quelles.

   Valeur absente ou invalide : null ; favorite : false ;
   listes : []. La version 1 (avant W6) n'est plus produite
   par le backend : refusée.
========================= */

export const WINE_CELLAR_FOLDER = "wine";

export const WINE_CELLAR_FILE = "cellar.json";

/* Couleurs admises par le backend (§ 1). */
export const WINE_COLORS = [
  "Red",
  "White",
  "Rosé",
  "Sparkling",
  "Dessert",
] as const;

/* Meuble nommé, étages facultatifs (1 en haut). */
export interface WineLocation {
  id: number;
  name: string;
  levelCount: number | null;
}

export interface WineCountry {
  id: number;
  name: string;
}

export interface WineRegion {
  id: number;
  countryId: number | null;
  name: string;
}

export interface Winery {
  id: number;
  name: string;
}

export interface WineBottleSize {
  id: number;
  name: string;
  factor: number | null;
  sortOrder: number | null;
}

export interface WineTasting {
  id: number;
  date: string;
  note: string;
}

export interface Wine {
  id: number;
  name: string;
  vintage: number | null;
  country: string | null;
  region: string | null;
  color: string | null;
  winery: string | null;
  quantity: number;
  locationId: number | null;
  priceChf: number | null;
  favorite: boolean;
  drinkBefore: number | null;
  holdUntil: number | null;
  purchasedAt: string | null;
  comments: string | null;
  photo: string | null;
  updatedAt: string | null;
  tastings: WineTasting[];

  /* Libellé affiché de l'emplacement, avec l'étage. */
  locationLabel: string | null;

  countryId: number | null;
  regionId: number | null;
  wineryId: number | null;
  bottleSizeId: number | null;
  bottleSize: string | null;
  location: string | null;
  locationLevel: number | null;
}

export interface WineCellar {
  generatedAt: string | null;
  locations: WineLocation[];
  countries: WineCountry[];
  regions: WineRegion[];
  wineries: Winery[];
  bottleSizes: WineBottleSize[];
  wines: Wine[];
}

/* Éléments d'une liste, ceux sans identifiant entier ignorés. */
function items<T>(
  value: unknown,
  read: (item: JsonObject) => T | null
): T[] {
  return asArray(value)
    .map(asObject)
    .filter(
      (item): item is JsonObject =>
        item !== null
    )
    .map(read)
    .filter(
      (item): item is T =>
        item !== null
    );
}

/* Texte facultatif : vide ou absent = null. */
function asNullableText(
  value: unknown
): string | null {
  return asString(value).trim()
    ? asString(value)
    : null;
}

/* Nombre facultatif : absent ou invalide = null. */
function asNullableNumber(
  value: unknown
): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

/* Entier facultatif (identifiant, étage) : sinon null. */
function asId(
  value: unknown
): number | null {
  const id =
    asNullableNumber(value);

  return id !== null && Number.isInteger(id)
    ? id
    : null;
}

/* Élément nommé d'une liste de référence. */
function readNamed(
  item: JsonObject
): { id: number; name: string } | null {
  const id =
    asId(item.id);

  return id === null
    ? null
    : { id, name: asString(item.name) };
}

function readLocation(
  location: JsonObject
): WineLocation | null {
  const named =
    readNamed(location);

  return named && {
    ...named,
    levelCount: asId(location.levelCount),
  };
}

function readRegion(
  region: JsonObject
): WineRegion | null {
  const named =
    readNamed(region);

  return named && {
    ...named,
    countryId: asId(region.countryId),
  };
}

function readBottleSize(
  size: JsonObject
): WineBottleSize | null {
  const named =
    readNamed(size);

  return named && {
    ...named,
    factor: asNullableNumber(size.factor),
    sortOrder: asId(size.sortOrder),
  };
}

function readTasting(
  tasting: JsonObject
): WineTasting | null {
  const id =
    asId(tasting.id);

  return id === null
    ? null
    : {
        id,
        date: asString(tasting.date),
        note: asString(tasting.note),
      };
}

function readWine(
  wine: JsonObject
): Wine | null {
  const id =
    asId(wine.id);

  if (id === null) {
    return null;
  }

  return {
    id,
    name: asString(wine.name),
    vintage: asNullableNumber(wine.vintage),
    country: asNullableText(wine.country),
    region: asNullableText(wine.region),
    color: asNullableText(wine.color),
    winery: asNullableText(wine.winery),
    quantity: Math.max(0, asNumber(wine.quantity)),
    locationId: asId(wine.locationId),
    priceChf: asNullableNumber(wine.priceChf),
    favorite: wine.favorite === true,
    drinkBefore: asNullableNumber(wine.drinkBefore),
    holdUntil: asNullableNumber(wine.holdUntil),
    purchasedAt: asNullableText(wine.purchasedAt),
    comments: asNullableText(wine.comments),
    photo: asNullableText(wine.photo),
    updatedAt: asNullableText(wine.updatedAt),
    tastings: items(wine.tastings, readTasting),

    locationLabel: asNullableText(wine.locationLabel),
    countryId: asId(wine.countryId),
    regionId: asId(wine.regionId),
    wineryId: asId(wine.wineryId),
    bottleSizeId: asId(wine.bottleSizeId),
    bottleSize: asNullableText(wine.bottleSize),
    location: asNullableText(wine.location),
    locationLevel: asId(wine.locationLevel),
  };
}

export function readWineCellar(
  raw: unknown
): WineCellar {
  const file =
    asObject(raw);

  if (
    !file ||
    asNumber(file.version) !== 2 ||
    !Array.isArray(file.wines)
  ) {
    throw new ContractError(
      WINE_CELLAR_FILE,
      "invalid format"
    );
  }

  return {
    generatedAt: asNullableText(file.generatedAt),
    locations: items(file.locations, readLocation),
    countries: items(file.countries, readNamed),
    regions: items(file.regions, readRegion),
    wineries: items(file.wineries, readNamed),
    bottleSizes: items(file.bottleSizes, readBottleSize),
    wines: items(file.wines, readWine),
  };
}

/* =========================
   Événements émis par l'iPhone (§ 3, gestes du cellier)

   events/PWA-WIN_<AAAAMMJJHHMMSS>_W<WineID>.json
   { eventType, version, timestamp, payload: { …, source } },
   version 1 ; statut écrit par processEvent_WIN, message
   affiché tel quel. Création, modification, photos,
   suppression et données de base : iPad ou Mac seulement.
========================= */

export const WINE_EVENT_TRIGRAM = "WIN";

export const WINE_EVENT_VERSION = 1;

export type WineEventType =
  | "WINE_STOCK_CHANGED"
  | "WINE_TASTING_SAVED";

/*
  WINE_STOCK_CHANGED : payload { wineId, delta, reason,
  source }. Variation (jamais une quantité) : deux appareils
  ne s'écrasent pas. Refus : delta nul ou non entier, stock
  qui deviendrait négatif.
*/
export type WineStockReason =
  | "purchase"
  | "opened"
  | "correction";

export interface WineStockChange {
  wineId: number;
  delta: number;
  reason: WineStockReason;
}

/*
  WINE_TASTING_SAVED : payload { wineId, tastingId, date,
  note, bottleOpened, source } ; tastingId null : ajout
  (seul cas de l'iPhone). date AAAA-MM-JJ, ni invalide ni
  future ; bottleOpened retire aussi une bouteille.
*/
export const TASTING_NOTE_MAX_LENGTH = 500;

export interface WineTastingSave {
  wineId: number;
  tastingId: number | null;
  date: string;
  note: string;
  bottleOpened: boolean;
}

/* Suffixe du nom de fichier d'un événement de vin. */
export function wineEventSuffix(
  wineId: number
): string {
  return `W${wineId}`;
}
