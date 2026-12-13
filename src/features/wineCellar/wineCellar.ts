import { startCellarWatch } from "@/features/wineCellar/services/cellarData";

import { startWineEventsWatch } from "@/features/wineCellar/services/wineEvents";

/* =========================
   Module Wine cellar : démarrage

   Lecture de la cave et gestes du cellier (événements WIN,
   en ligne seulement). Appelé une fois par main.ts, avant
   les gardes du cœur.
========================= */

export function startWineCellar() {
  startCellarWatch();
  startWineEventsWatch();
}
