
import { createApp } from "vue";

import App from "./App.vue";
import "@/assets/theme.css";

import { startAppStatusWatch } from "@/core/services/appStatus/appStatusGuard";
import { startEnvironmentWatch } from "@/core/services/environment/environmentGuard";
import { startVersionWatch } from "@/core/services/version/versionGuard";
import { log } from "@/core/utils/logger";
import { startExpenses } from "@/features/expenses/expenses";
import { startPortfolio } from "@/features/portfolio/portfolio";
import { startDocuments } from "@/features/documents/documents";
import { startHomeSettings } from "@/shell/homeSettings";
import { startModulesWatch } from "@/shell/modules";

/* ============================
   Démarrage

   /api/whoami part en premier (environmentGuard.ts) ; les
   écrans attendent l'environnement, ou celui du coffre hors
   ligne (App.vue). Accueil (src/shell/), modules
   (src/features/) puis gardes du
   cœur (maintenance, version, environnement), qui partent
   dès qu'il est connu.
============================ */

const app =
  createApp(App);

app.config.errorHandler = (err, _instance, info) => {
  log.error("[Vue errorHandler]", err, info);
};

window.addEventListener("unhandledrejection", (e) => {
  log.error("[unhandledrejection]", e.reason);
});

app.mount("#app");

startModulesWatch();
startHomeSettings();
startExpenses();
startPortfolio();
startDocuments();
startAppStatusWatch();
startVersionWatch();
startEnvironmentWatch();
