import {
  ref,
  shallowRef,
  watch,
  type ShallowRef,
} from "vue";

import {
  asObject,
  ContractError,
  type JsonObject,
} from "@/core/contracts/read";

import {
  readStored,
  writeStored,
} from "@/core/services/environment/browserStorage";

import {
  readStoredLarge,
  writeStoredLarge,
} from "@/core/services/environment/largeStorage";

import {
  environmentEstablished,
  hasCapability,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import {
  ensureParties,
  refreshParties,
} from "@/core/services/parties/partiesData";

import { readDataJson } from "@/core/services/storage/dataStore";

import { log } from "@/core/utils/logger";

import {
  ARCHIVE_FOLDER,
  ARCHIVE_INDEX_FILE,
  archiveYearFile,
  readArchiveIndex,
  readArchiveYear,
  type ArchiveIndex,
  type ArchiveItem,
} from "@/features/documents/contracts/archive";

import {
  ARCHIVE_SUB_FOLDERS_FOLDER,
  readTourismFolders,
  readVariousFolders,
  TOURISM_FOLDERS_FILE,
  VARIOUS_FOLDERS_FILE,
  type SubFolder,
} from "@/features/documents/contracts/archiveSubFolders";

import {
  DOCUMENT_TAGS_FILE,
  DOCUMENT_TAGS_FOLDER,
  readDocumentTags,
  type DocumentTag,
} from "@/features/documents/contracts/documentTags";

/* =========================
   Documents publiés par le Mac (source unique)

   Mêmes fichiers que HomeTools (contrat documents 2.1, § 7) :
   archive/index.json, puis les fichiers d'année
   (archive/<année>.json, environ 2,6 Mo en tout dans Home) ;
   tags de settings/documentTags.json, sous-dossiers de
   settings/variousFolders.json et tourismFolders.json
   (petits, relus à chaque lecture) ; noms des parties par le
   service commun (partiesData.ts).

   Lus seulement avec la capacité documents, et seulement
   quand le module est à l'écran (pas à la connexion :
   fichiers lourds) : à sa première ouverture, puis à chaque
   retour si la dernière lecture date de plus de 30 minutes.
   index.json d'abord, puis chaque année dont la date
   (yearsUpdatedAt) diffère de celle de la copie, et toute
   année pas encore gardée ; les années absentes de years sont
   oubliées. Index sans yearsUpdatedAt (plus ancien) : s'il a
   un autre updatedAt, années de foldersUpdated (« toFile »
   ignoré), ou toutes s'il est absent ou vide. « Refresh »
   relit tout.
   Une année manquante ou illisible : rien n'est changé, tout
   est retenté à la lecture suivante.

   Copie dans IndexedDB (ht:<envId>:documents, largeStorage.ts :
   index et années tels que publiés, relus par les mêmes
   lecteurs) ; tags et sous-dossiers dans localStorage
   (ht:<envId>:documents.tags, documents.various,
   documents.tourism). Liste disponible hors ligne ;
   les données affichées restent en place pendant une lecture
   et après un échec.
========================= */

const DOCUMENTS_CACHE = "documents";

const TAGS_CACHE = "documents.tags";

const VARIOUS_CACHE = "documents.various";

const TOURISM_CACHE = "documents.tourism";

const RELOAD_AFTER_MS =
  30 * 60 * 1000;

/* Fichiers d'année lus en même temps. */
const PARALLEL_READS = 4;

/* Fichiers tels que publiés, gardés et relus par les lecteurs du contrat. */
interface ArchiveCopy {
  index: unknown;
  updatedAt: string | null;
  yearsUpdatedAt: Record<string, string> | null;
  years: Record<string, unknown>;
}

/* Documents de toutes les années, date décroissante puis tocid décroissant. */
export const documents =
  shallowRef<ArchiveItem[] | null>(null);

/* Tags des documents, dans l'ordre publié. */
export const documentTags =
  shallowRef<DocumentTag[]>([]);

/* Sous-dossiers (parties) de Various et de Tourism, dans l'ordre publié. */
export const variousFolders =
  shallowRef<SubFolder[]>([]);

export const tourismFolders =
  shallowRef<SubFolder[]>([]);

/* Petits fichiers de libellés, chacun avec sa copie. */
interface LabelFile<T> {
  path: string;
  cache: string;
  read: (raw: unknown) => T[];
  target: ShallowRef<T[]>;
}

const labelFiles: LabelFile<unknown>[] = [
  {
    path: `${DOCUMENT_TAGS_FOLDER}/${DOCUMENT_TAGS_FILE}`,
    cache: TAGS_CACHE,
    read: readDocumentTags,
    target: documentTags,
  },
  {
    path: `${ARCHIVE_SUB_FOLDERS_FOLDER}/${VARIOUS_FOLDERS_FILE}`,
    cache: VARIOUS_CACHE,
    read: readVariousFolders,
    target: variousFolders,
  },
  {
    path: `${ARCHIVE_SUB_FOLDERS_FOLDER}/${TOURISM_FOLDERS_FILE}`,
    cache: TOURISM_CACHE,
    read: readTourismFolders,
    target: tourismFolders,
  },
] as LabelFile<unknown>[];

export const documentsLoading =
  ref(false);

/* index.json absent : pas encore publié par le Mac. */
export const documentsMissing =
  ref(false);

export const documentsError =
  ref("");

let copy: ArchiveCopy | null = null;

let running = false;

let loadedAt = 0;

let restored: Promise<void> | null = null;

function readCopy(
  raw: unknown
): ArchiveCopy {
  const stored =
    asObject(raw);

  const years =
    asObject(stored?.years);

  if (!stored || !asObject(stored.index) || !years) {
    throw new ContractError(DOCUMENTS_CACHE, "invalid copy");
  }

  const index =
    readArchiveIndex(stored.index);

  return {
    index: stored.index,
    updatedAt: index.updatedAt,
    yearsUpdatedAt: index.yearsUpdatedAt,
    years,
  };
}

function sortedDocuments(
  years: Record<string, unknown>
): ArchiveItem[] {
  return Object.values(years)
    .flatMap(raw => readArchiveYear(raw))
    .sort((a, b) =>
      b.documentDate.localeCompare(a.documentDate) ||
      b.tocid - a.tocid
    );
}

function show(
  next: ArchiveCopy
) {
  copy = next;
  documents.value = sortedDocuments(next.years);
}

/* Copie de l'iPhone, une fois par environnement. */
function restoreCache(): Promise<void> {
  restored ??= readStoredLarge(DOCUMENTS_CACHE, readCopy)
    .then(cached => {
      if (cached && !copy) {
        show(cached);
      }

      for (const file of labelFiles) {
        if (!file.target.value.length) {
          file.target.value =
            readStored(file.cache, file.read) ?? [];
        }
      }
    });

  return restored;
}

/* Années à lire : toutes, ou celles qui ont changé et celles pas encore gardées. */
function yearsToRead(
  index: ArchiveIndex,
  all: boolean
): string[] {
  const {
    years,
    updatedAt,
    foldersUpdated,
    yearsUpdatedAt,
  } = index;

  if (all || !copy) {
    return years;
  }

  const kept =
    copy.years;

  const missing =
    years.filter(year => !(year in kept));

  if (yearsUpdatedAt) {
    const keptDates =
      copy.yearsUpdatedAt ?? {};

    return years.filter(year => missing.includes(year) || yearsUpdatedAt[year] !== keptDates[year]);
  }

  if (updatedAt === copy.updatedAt) {
    return missing;
  }

  if (!foldersUpdated.length) {
    return years;
  }

  return years.filter(year => foldersUpdated.includes(year) || missing.includes(year));
}

/* Fichiers d'année, PARALLEL_READS à la fois ; année absente : aucun document. */
async function readYears(
  years: string[]
): Promise<Record<string, unknown>> {
  const read: Record<string, unknown> = {};

  const queue =
    [...years];

  async function worker() {
    for (let year = queue.shift(); year !== undefined; year = queue.shift()) {
      const raw =
        await readDataJson(`${ARCHIVE_FOLDER}/${archiveYearFile(year)}`);

      read[year] =
        raw ?? ({ groups: {} } satisfies JsonObject);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(PARALLEL_READS, years.length) }, worker)
  );

  return read;
}

/* Tags et sous-dossiers : liste précédente si le fichier est absent ou illisible. */
async function loadLabels() {
  await Promise.all(
    labelFiles.map(async file => {
      try {
        const raw =
          await readDataJson(file.path);

        if (raw !== null) {
          file.target.value = file.read(raw);
          writeStored(file.cache, raw);
        }
      } catch (err) {
        log.warn(`[Documents] ${file.path} not read`, err);
      }
    })
  );
}

async function loadDocuments(
  all: boolean
) {
  if (running || !environmentEstablished() || !hasCapability("documents")) {
    return;
  }

  running = true;
  documentsLoading.value = true;

  try {
    const indexRaw =
      await readDataJson(`${ARCHIVE_FOLDER}/${ARCHIVE_INDEX_FILE}`);

    documentsMissing.value =
      indexRaw === null;

    if (indexRaw !== null) {
      const index =
        readArchiveIndex(indexRaw);

      const toRead =
        yearsToRead(index, all);

      if (toRead.length || index.updatedAt !== copy?.updatedAt) {
        const read =
          await readYears(toRead);

        const kept =
          copy?.years ?? {};

        const years =
          Object.fromEntries(
            index.years.map(year => [year, read[year] ?? kept[year]])
          );

        show({ index: indexRaw, updatedAt: index.updatedAt, yearsUpdatedAt: index.yearsUpdatedAt, years });

        void writeStoredLarge(DOCUMENTS_CACHE, { index: indexRaw, years });
      }
    }

    await loadLabels();

    await (all ? refreshParties() : ensureParties());

    loadedAt = Date.now();
    documentsError.value = "";

  } catch (err) {
    log.warn("[Documents] not read", err);

    documentsError.value =
      err instanceof Error
        ? err.message
        : String(err);

  } finally {
    running = false;
    documentsLoading.value = false;
  }
}

/* Module à l'écran : copie de l'iPhone d'abord, puis le proxy si la dernière lecture date. */
export async function showDocuments() {
  await restoreCache();

  if (Date.now() - loadedAt > RELOAD_AFTER_MS) {
    await loadDocuments(false);
  }
}

/* « Refresh » : tout est relu. */
export async function refreshDocuments() {
  await restoreCache();
  await loadDocuments(true);
}

/* Posé une fois au démarrage (documents.ts) : autre environnement, autre copie. */
export function startDocumentsWatch() {
  watch(
    storedEnvId,

    (env, previous) => {
      if (previous && env !== previous) {
        copy = null;
        documents.value = null;
        labelFiles.forEach(file => {
          file.target.value = [];
        });
        restored = null;
        loadedAt = 0;
      }
    }
  );
}
