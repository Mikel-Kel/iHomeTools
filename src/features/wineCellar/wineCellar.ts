import { startCellarWatch } from "@/features/wineCellar/services/cellarData";

/* =========================
   Module Wine cellar : démarrage

   Lot 1 : lecture de la cave (aucun événement WIN).
   Appelé une fois par main.ts, avant les gardes du cœur.
========================= */

export function startWineCellar() {
  startCellarWatch();
}
