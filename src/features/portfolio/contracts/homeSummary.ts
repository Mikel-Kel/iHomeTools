import {
  asArray,
  asNullableNumber,
  asNumber,
  asObject,
  asString,
  type JsonObject,
} from "@/core/contracts/read";

/* =========================
   settings/homeSummary.json

   Repris de HomeTools (src/contracts/home.ts, readHomeSummary) :
   garder le même comportement. Exporté par exportHomeSummary
   (résumé de l'accueil de HomeTools) :
     { "markets": {
         "indices": [ { id, code, close, delta, ytd, y1, asOf } ],
         "fx":      [ { id, code, rate, tag, delta, ytd, y1, asOf } ],
         "securities": [ { id, code, close, delta, ytd, y1, asOf,
                           description, isin, currency } ]
     } }
   delta, ytd et y1 sont déjà en pour cent. Seuls les taux de
   change marqués tag "S" sont affichés. Titres : ceux de
   securities.list d'AppParameters.json marqués enabled, dans
   cet ordre, avec leur description (exportHomeSummary) ;
   HomeTools relit AppParameters.json pour le même résultat,
   l'iPhone prend ceux du fichier. Un titre sans cours n'est
   pas affiché.
========================= */

export const HOME_SUMMARY_FOLDER = "settings";
export const HOME_SUMMARY_FILE = "homeSummary.json";

export interface Performance {
  change: number | null;
  ytd: number | null;
  y1: number | null;
  asOf: string | null;
}

export interface MarketIndex
  extends Performance {
  id: number;
  code: string;
  value: number;
}

export interface FXRate
  extends Performance {
  id: number;
  code: string;
  rate: number;
}

export interface SecurityQuote
  extends Performance {
  id: number;
  code: string;
  value: number;
  description: string;
  isin: string | null;
  currency: string | null;
}

export interface HomeSummary {
  indices: MarketIndex[];
  fx: FXRate[];
  securities: SecurityQuote[];
}

function asNullableString(
  value: unknown
): string | null {
  return typeof value === "string" && value.length > 0
    ? value
    : null;
}

function readPerformance(
  item: JsonObject
): Performance {
  return {
    change: asNullableNumber(item.delta),
    ytd: asNullableNumber(item.ytd),
    y1: asNullableNumber(item.y1),
    asOf: asNullableString(item.asOf),
  };
}

function objects(
  value: unknown
): JsonObject[] {
  return asArray(value)
    .map(asObject)
    .filter((item): item is JsonObject => item !== null);
}

export function readHomeSummary(
  raw: unknown
): HomeSummary {
  const summary =
    asObject(raw);

  const markets =
    asObject(summary?.markets);

  return {
    indices:
      objects(markets?.indices).map((item, index) => ({
        ...readPerformance(item),
        id: asNumber(item.id, index),
        code: asString(item.code),
        value: asNumber(item.close ?? item.value),
      })),

    fx:
      objects(markets?.fx)
        .filter(item => item.tag === "S")
        .map((item, index) => ({
          ...readPerformance(item),
          id: asNumber(item.id, index),
          code: asString(item.code),
          rate: asNumber(item.rate),
        })),

    /*
      Emplacement attendu : markets.securities. La racine
      du fichier est tolérée si la section y est déplacée.
    */
    securities:
      objects(markets?.securities ?? summary?.securities)
        .map((item, index) => ({
          ...readPerformance(item),
          id: asNumber(item.id, index),
          code: asString(item.code),
          value: asNullableNumber(item.close ?? item.value ?? item.rate ?? item.price),
          description: asString(item.description, asString(item.code)),
          isin: asNullableString(item.isin),
          currency: asNullableString(item.currency),
        }))
        .filter((item): item is SecurityQuote => item.value !== null),
  };
}
