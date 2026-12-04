import {
  ref,
  shallowRef,
  watch,
} from "vue";

import {
  readStoredLarge,
  writeStoredLarge,
} from "@/core/services/environment/largeStorage";

import {
  environmentEstablished,
  hasCapability,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import { readDataJson } from "@/core/services/storage/dataStore";

import { log } from "@/core/utils/logger";

import {
  DOCUMENTS_FILE,
  DOCUMENTS_FOLDER,
  readDocuments,
  type DocumentsIndex,
} from "@/features/documents/contracts/documents";

/* =========================
   Index des documents publié par le Mac

   archive/documents.json (environ 1,6 Mo dans Home), lu
   seulement avec la capacité documents, et seulement quand
   le module est à l'écran (pas à la connexion : fichier
   lourd) : à sa première ouverture, puis à chaque retour s'il
   date de plus de 30 minutes, et sur « Refresh ». Copie
   gardée dans IndexedDB (ht:<envId>:documents,
   largeStorage.ts) : liste disponible hors ligne. Fichier
   relu au même generatedAt : rien ne change. Les données
   affichées restent en place pendant un rechargement et après
   un échec.
========================= */

const DOCUMENTS_CACHE = "documents";

const RELOAD_AFTER_MS =
  30 * 60 * 1000;

export const documentsIndex =
  shallowRef<DocumentsIndex | null>(null);

export const documentsLoading =
  ref(false);

/* documents.json absent : pas encore publié par le Mac. */
export const documentsMissing =
  ref(false);

export const documentsError =
  ref("");

let running = false;

let loadedAt = 0;

let restored: Promise<void> | null = null;

/* Copie de l'iPhone, une fois par environnement. */
function restoreCache(): Promise<void> {
  restored ??= readStoredLarge(DOCUMENTS_CACHE, readDocuments)
    .then(cached => {
      if (cached && !documentsIndex.value) {
        documentsIndex.value = cached;
      }
    });

  return restored;
}

async function loadDocuments() {
  if (running || !environmentEstablished() || !hasCapability("documents")) {
    return;
  }

  running = true;
  documentsLoading.value = true;

  try {
    const raw =
      await readDataJson(`${DOCUMENTS_FOLDER}/${DOCUMENTS_FILE}`);

    documentsMissing.value =
      raw === null;

    if (raw !== null) {
      const index =
        readDocuments(raw);

      if (index.generatedAt !== documentsIndex.value?.generatedAt) {
        documentsIndex.value = index;
        void writeStoredLarge(DOCUMENTS_CACHE, raw);
      }
    }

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
    await loadDocuments();
  }
}

export function refreshDocuments() {
  return loadDocuments();
}

/* Posé une fois au démarrage (documents.ts) : autre environnement, autre copie. */
export function startDocumentsWatch() {
  watch(
    storedEnvId,

    (env, previous) => {
      if (previous && env !== previous) {
        documentsIndex.value = null;
        restored = null;
        loadedAt = 0;
      }
    }
  );
}
