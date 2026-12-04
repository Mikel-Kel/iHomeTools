import {
  ref,
  watch,
} from "vue";

import {
  asArray,
  asNumber,
  asObject,
  asString,
} from "@/core/contracts/read";

import {
  readStored,
  writeStored,
} from "@/core/services/environment/browserStorage";

import { storedEnvId } from "@/core/services/environment/environmentState";

/* =========================
   Dossiers de base des archives

   archiveFolders d'AppParameters.json (mêmes dossiers que la
   page Documents de HomeTools) : { id, source, label, order },
   triés par order, sans « A Classer » (l'iPhone ne lit pas
   toFile.json). Reçus avec la version de référence
   (onAppParameters, versionGuard.ts) ; gardés sur l'iPhone
   (ht:<envId>:documents.folders) pour l'usage hors ligne.
   Un document y est rattaché par son folder, qui est le
   libellé du dossier (groupe de son fichier d'année,
   contrat documents 2, § 3).
========================= */

const FOLDERS_CACHE = "documents.folders";

const TO_FILE_SOURCE = "A Classer";

export interface ArchiveFolder {
  source: string;
  label: string;
}

export const archiveFolders =
  ref<ArchiveFolder[]>([]);

function readFolders(
  raw: unknown
): ArchiveFolder[] {
  return asArray(raw)
    .map(asObject)
    .filter(folder => folder !== null)
    .map(folder => ({
      source: asString(folder.source),
      label: asString(folder.label) || asString(folder.source),
      order: asNumber(folder.order),
    }))
    .filter(folder => folder.source !== "" && folder.source !== TO_FILE_SOURCE)
    .sort((a, b) => a.order - b.order)
    .map(({ source, label }) => ({ source, label }));
}

/* AppParameters.json reçu : dossiers remplacés s'il en a. */
export function setArchiveFolders(
  appParameters: unknown
) {
  const folders =
    readFolders(asObject(appParameters)?.archiveFolders);

  if (folders.length) {
    archiveFolders.value = folders;
    writeStored(FOLDERS_CACHE, folders);
  }
}

/* Posé une fois au démarrage (documents.ts). */
export function startArchiveFolders() {
  watch(
    storedEnvId,

    env => {
      if (env) {
        archiveFolders.value =
          readStored(FOLDERS_CACHE, raw =>
            asArray(raw)
              .map(asObject)
              .filter(folder => folder !== null)
              .map(folder => ({ source: asString(folder.source), label: asString(folder.label) }))
              .filter(folder => folder.source !== "")
          ) ?? [];
      }
    },

    {
      immediate: true,
    }
  );
}
