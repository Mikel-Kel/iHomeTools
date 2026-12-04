import {
  holdReloadWhile,
  onAppParameters,
} from "@/core/services/version/versionGuard";

import {
  sending,
  startExpenseQueue,
} from "@/features/expenses/services/expenseQueue";

import {
  readWarningPercent,
  setWarningPercent,
  startFollowUpSettings,
} from "@/features/expenses/services/followUpSettings";

import { startMobileDataWatch } from "@/features/expenses/services/mobileData";

/* =========================
   Module Expenses : démarrage

   Données mobiles, réglages de Follow-up et file d'attente.
   Le module s'abonne au cœur : marge d'alerte lue dans
   AppParameters.json avec la version, rechargement de l'app
   retenu pendant un envoi.
   Appelé une fois par main.ts, avant les gardes du cœur.
========================= */

export function startExpenses() {
  startMobileDataWatch();
  startFollowUpSettings();
  startExpenseQueue();

  onAppParameters(raw => setWarningPercent(readWarningPercent(raw)));
  holdReloadWhile(sending);
}
