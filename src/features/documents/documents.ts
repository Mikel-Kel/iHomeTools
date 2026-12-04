import { onAppParameters } from "@/core/services/version/versionGuard";

import {
  setArchiveFolders,
  startArchiveFolders,
} from "@/features/documents/services/archiveFolders";

import { startDocumentsWatch } from "@/features/documents/services/documentsData";

/* =========================
   Module Documents : démarrage

   Lecture seule des archives (aucun événement TOC). Le
   module s'abonne au cœur : dossiers de base lus dans
   AppParameters.json avec la version.
   Appelé une fois par main.ts, avant les gardes du cœur.
========================= */

export function startDocuments() {
  startDocumentsWatch();
  startArchiveFolders();

  onAppParameters(setArchiveFolders);
}
