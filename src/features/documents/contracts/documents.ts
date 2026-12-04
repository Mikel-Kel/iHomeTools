import {
  asArray,
  asNullableNumber,
  asNumber,
  asObject,
  asString,
  ContractError,
} from "@/core/contracts/read";

/* =========================
   archive/documents.json (lecture seule)

   Contrat : ../Backend/docs/documents-contract.md, version 1
   (§ 2, § 4). Documents classés de toutes les années, sans
   « A Classer », du plus récent au plus ancien (ordre du
   fichier, gardé).

   Lignes à colonnes nommées : chaque valeur est lue par le
   nom de sa colonne dans columns, jamais par sa position
   (une colonne ajoutée ne change rien). Une colonne
   attendue absente, une version autre que 1 ou une ligne sans
   tocid ou sans key rend le fichier invalide.

   - key : clé du document dans le magasin archives (NFC) ;
     type du fichier = extension de key.
   - size : octets, null si inconnue (nouveau document jusqu'à
     la nuit).
   - refAmount : CHF, null sans montant. tagIds : [] sans tag,
     0 est un vrai tag.
   - parties { partyId, label }, tags { tagId, label, color } :
     libellés ; le module ne lit aucun autre fichier.
========================= */

export const DOCUMENTS_FOLDER = "archive";
export const DOCUMENTS_FILE = "documents.json";

const DOCUMENTS_VERSION = 1;

const COLUMNS = [
  "tocid", "documentDate", "folder", "partyId", "info1",
  "info2", "refAmount", "tagIds", "key", "size",
] as const;

type Column = typeof COLUMNS[number];

export interface ArchiveDocument {
  tocid: number;
  documentDate: string;
  folder: string;
  partyId: number | null;
  info1: string;
  info2: string;
  refAmount: number | null;
  tagIds: number[];
  key: string;
  size: number | null;
}

export interface DocumentTag {
  tagId: number;
  label: string;
  color: string;
}

export interface DocumentsIndex {
  generatedAt: string;
  documents: ArchiveDocument[];
  parties: Map<number, string>;
  tags: Map<number, DocumentTag>;
}

export function readDocuments(
  raw: unknown
): DocumentsIndex {
  const root =
    asObject(raw);

  if (!root || root.version !== DOCUMENTS_VERSION) {
    throw new ContractError(
      DOCUMENTS_FILE,
      `unsupported version (expected ${DOCUMENTS_VERSION})`
    );
  }

  const columns =
    asArray(root.columns).map(column => asString(column));

  const at =
    Object.fromEntries(
      COLUMNS.map(name => [name, columns.indexOf(name)])
    ) as Record<Column, number>;

  const missing =
    COLUMNS.filter(name => at[name] < 0);

  if (missing.length) {
    throw new ContractError(DOCUMENTS_FILE, `missing columns: ${missing.join(", ")}`);
  }

  const documents =
    asArray(root.rows).map(value => {
      const row =
        asArray(value);

      const tocid =
        asNullableNumber(row[at.tocid]);

      const key =
        asString(row[at.key]);

      if (tocid === null || !key) {
        throw new ContractError(DOCUMENTS_FILE, "row without tocid or key");
      }

      return {
        tocid,
        documentDate: asString(row[at.documentDate]),
        folder: asString(row[at.folder]),
        partyId: asNullableNumber(row[at.partyId]),
        info1: asString(row[at.info1]),
        info2: asString(row[at.info2]),
        refAmount: asNullableNumber(row[at.refAmount]),
        tagIds: asArray(row[at.tagIds])
          .map(id => asNullableNumber(id))
          .filter((id): id is number => id !== null),
        key,
        size: asNullableNumber(row[at.size]),
      };
    });

  const parties =
    new Map(
      asArray(root.parties)
        .map(asObject)
        .filter(party => party !== null)
        .map(party => [asNumber(party.partyId, Number.NaN), asString(party.label)] as const)
        .filter(([id]) => Number.isInteger(id))
    );

  const tags =
    new Map(
      asArray(root.tags)
        .map(asObject)
        .filter(tag => tag !== null)
        .map(tag => ({
          tagId: asNumber(tag.tagId, Number.NaN),
          label: asString(tag.label),
          color: asString(tag.color),
        }))
        .filter(tag => Number.isInteger(tag.tagId))
        .map(tag => [tag.tagId, tag] as const)
    );

  return {
    generatedAt: asString(root.generatedAt),
    documents,
    parties,
    tags,
  };
}
