import {
  ref,
  shallowRef,
  watch,
} from "vue";

import {
  readStored,
  writeStored,
} from "@/core/services/environment/browserStorage";

import {
  environment,
  environmentEstablished,
  hasCapability,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import { readDataJson } from "@/core/services/storage/dataStore";

import { log } from "@/core/utils/logger";

import {
  HOME_SUMMARY_FILE,
  HOME_SUMMARY_FOLDER,
  readHomeSummary,
  type HomeSummary,
} from "@/features/portfolio/contracts/homeSummary";

/* =========================
   Marchés et changes (pastille Markets de Portfolio)

   settings/homeSummary.json, le résumé de l'accueil de
   HomeTools, lu avec la capacité portfolio aux mêmes moments
   que le portefeuille : connexion, retour au premier plan,
   « Refresh ». Copie gardée sur l'iPhone (ht:<envId>:markets,
   environ 2 Ko) pour l'usage hors ligne. Les données
   affichées restent en place pendant un rechargement et
   après un échec.
========================= */

const MARKETS_CACHE = "markets";

export const marketSummary =
  shallowRef<HomeSummary | null>(null);

/* homeSummary.json absent : pas encore publié par le Mac. */
export const marketSummaryMissing =
  ref(false);

export const marketSummaryError =
  ref("");

let running = false;

export async function loadMarketSummary() {
  if (running || !environmentEstablished() || !hasCapability("portfolio")) {
    return;
  }

  running = true;

  try {
    const raw =
      await readDataJson(`${HOME_SUMMARY_FOLDER}/${HOME_SUMMARY_FILE}`);

    marketSummaryMissing.value =
      raw === null;

    if (raw !== null) {
      marketSummary.value = readHomeSummary(raw);
      writeStored(MARKETS_CACHE, raw);
    }

    marketSummaryError.value = "";

  } catch (err) {
    log.warn("[Portfolio] markets not read", err);

    marketSummaryError.value =
      err instanceof Error
        ? err.message
        : String(err);

  } finally {
    running = false;
  }
}

/* Posé une fois au démarrage (portfolio.ts). */
export function startMarketSummaryWatch() {
  watch(
    storedEnvId,

    env => {
      if (env && !marketSummary.value) {
        marketSummary.value =
          readStored(MARKETS_CACHE, readHomeSummary);
      }
    },

    {
      immediate: true,
    }
  );

  watch(
    environment,

    (current, previous) => {
      if (current && !previous) {
        void loadMarketSummary();
      }
    }
  );

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void loadMarketSummary();
    }
  });
}
