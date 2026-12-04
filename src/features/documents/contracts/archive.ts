import {
  asArray,
  asNullableNumber,
  asNumber,
  asObject,
  asString,
  type JsonObject,
} from "@/core/contracts/read";

/* =========================
   Fichiers d'archive (lecture seule)

   Contrat : ../Backend/docs/documents-contract.md, version 2.1
   (§ 2, § 3, § 6, § 7) : mêmes fichiers que la page Documents de
   HomeTools (lecteur ../HomeTools/src/contracts/archive.ts,
   repris ici sans « A Classer » ni QR-facture, avec size).
   L'iPhone ne lit pas archive/toFile.json.
========================= */

export const ARCHIVE_FOLDER = "archive";
export const ARCHIVE_INDEX_FILE = "index.json";

export function archiveYearFile(
  year: number | string
): string {
  return `${year}.json`;
}

function objects(
  value: unknown
): JsonObject[] {
  return asArray(value)
    .map(asObject)
    .filter(
      (item): item is JsonObject =>
        item !== null
    );
}

/* =========================
   archive/index.json

     { "updatedAt": "…", "totalCount": 120,
       "toFile": { "count": 3 },
       "years": [2026, 2025, …],
       "foldersUpdated": ["2026", "toFile"],
       "yearsUpdatedAt": { "2026": "…", "2025": "…" } }

   yearsUpdatedAt (version 2.1) : updatedAt du fichier de
   chaque année ; règle de lecture sûre (relire chaque année
   dont la date a changé). null : index plus ancien, règle de
   foldersUpdated : fichiers réécrits par le dernier
   classement ou la dernière suppression (années et
   « toFile », ignoré ici) ; absent ou vide = tout relire.
========================= */

export interface ArchiveIndex {
  updatedAt: string | null;
  years: string[];
  foldersUpdated: string[];
  yearsUpdatedAt: Record<string, string> | null;
}

export function readArchiveIndex(
  raw: unknown
): ArchiveIndex {
  const index =
    asObject(raw);

  return {
    updatedAt:
      asString(index?.updatedAt) || null,

    years:
      asArray(index?.years)
        .map(year => asNumber(year, Number.NaN))
        .filter(year => Number.isInteger(year))
        .map(String),

    foldersUpdated:
      asArray(index?.foldersUpdated)
        .map(folder => asString(folder))
        .filter(Boolean),

    yearsUpdatedAt:
      readYearsUpdatedAt(index?.yearsUpdatedAt),
  };
}

function readYearsUpdatedAt(
  value: unknown
): Record<string, string> | null {
  const dates =
    asObject(value);

  return dates
    ? Object.fromEntries(
        Object.entries(dates)
          .map(([year, date]) => [year, asString(date)] as const)
          .filter(([, date]) => date !== "")
      )
    : null;
}

/* =========================
   archive/<année>.json

     { "groups": { "<libellé du dossier>":
                     { "count": 1, "items": [ <document> ] } } }

   <document> :
     { "tocid": 102, "documentDate": "2026-11-28",
       "dtaDate": "2026-11-30" | null, "indicatorDTA": 1,
       "info1": "…", "info2": "…", "partyID": 12,
       "physicalName": "2026/<dossier>/P00012/…",
       "refAmount": 58.50 | null, "tagIDs": [3],
       "size": 254321 | null }

   - Groupes par libellé (label d'archiveFolders) ; « other »
     pour un dossier qui n'y est pas.
   - physicalName : clé du document dans le magasin archives,
     ramenée en NFC (quelques noms anciens publiés en NFD).
   - refAmount : null ou 0 = sans montant (ramené à null).
   - tagIDs : 0 est un vrai tag.
   - size : octets, null si inconnue (absente avant la
     version 2, ou document classé depuis la nuit).
   Ordre du fichier non garanti : le module trie lui-même.
========================= */

export interface ArchiveItem {
  tocid: number;

  /* Libellé du dossier (clé du groupe). */
  folder: string;

  documentDate: string;
  dtaDate: string | null;
  info1: string;
  info2: string;
  indicatorDTA: number;
  physicalName: string;
  partyID: number;
  refAmount: number | null;
  tagIDs: number[];
  size: number | null;
}

function readArchiveItem(
  item: JsonObject,
  folder: string
): ArchiveItem {
  const refAmount =
    asNullableNumber(item.refAmount);

  return {
    tocid:
      asNumber(item.tocid),

    folder,

    documentDate:
      asString(item.documentDate),

    dtaDate:
      asString(item.dtaDate) || null,

    info1:
      asString(item.info1),

    info2:
      asString(item.info2),

    indicatorDTA:
      asNumber(item.indicatorDTA),

    physicalName:
      asString(item.physicalName).normalize("NFC"),

    partyID:
      asNumber(item.partyID),

    refAmount:
      refAmount === 0 ? null : refAmount,

    tagIDs:
      asArray(item.tagIDs)
        .map(tag => asNumber(tag, Number.NaN))
        .filter(tag => Number.isInteger(tag)),

    size:
      asNullableNumber(item.size),
  };
}

/* Documents d'une année ; ceux sans nom physique sont écartés (rien à ouvrir). */
export function readArchiveYear(
  raw: unknown
): ArchiveItem[] {
  const groups =
    asObject(
      asObject(raw)?.groups
    ) ?? {};

  return Object.entries(groups).flatMap(
    ([label, group]) =>
      objects(
        asObject(group)?.items
      )
        .map(item => readArchiveItem(item, label))
        .filter(item => item.physicalName !== "")
  );
}
