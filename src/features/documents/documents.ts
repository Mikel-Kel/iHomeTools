import { startDocumentsWatch } from "@/features/documents/services/documentsData";

/* =========================
   Module Documents : démarrage

   Lecture seule des archives (aucun événement TOC).
   Appelé une fois par main.ts, avant les gardes du cœur.
========================= */

export function startDocuments() {
  startDocumentsWatch();
}
