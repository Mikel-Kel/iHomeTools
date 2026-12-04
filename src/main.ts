
import { createApp } from "vue";

import App from "./App.vue";
import "@/assets/theme.css";

import { startAppStatusWatch } from "@/core/services/appStatus/appStatusGuard";
import { startEnvironmentWatch } from "@/core/services/environment/environmentGuard";
import { startVersionWatch } from "@/core/services/version/versionGuard";
import { log } from "@/core/utils/logger";
import { startExpenses } from "@/features/expenses/expenses";

/* ============================
   Démarrage

   /api/whoami part en premier (environmentGuard.ts) ; les
   écrans attendent l'environnement, ou celui du coffre hors
   ligne (App.vue). Modules (src/features/) puis gardes du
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

startExpenses();
startAppStatusWatch();
startVersionWatch();
startEnvironmentWatch();
