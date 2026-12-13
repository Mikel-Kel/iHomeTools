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

import { loadMarketSummary } from "@/features/portfolio/services/marketSummary";

import {
  PORTFOLIO_FILE,
  PORTFOLIO_FOLDER,
  readPortfolio,
  type Portfolio,
} from "@/features/portfolio/contracts/portfolio";

/* =========================
   Portefeuille publié par le Mac

   portfolio/portfolio.json, lu seulement avec la capacité
   portfolio (contrat multi-environnements 1.10, § 3.4) : à la
   connexion, au retour au premier plan et sur « Refresh ».
   Copie gardée sur l'iPhone (ht:<envId>:portfolio, environ
   5 Ko) : l'écran s'ouvre hors ligne avec la dernière reçue.
   Les données affichées restent en place pendant un
   rechargement et après un échec.
========================= */

const PORTFOLIO_CACHE = "portfolio";

export const portfolio =
  shallowRef<Portfolio | null>(null);

export const portfolioLoading =
  ref(false);

/* portfolio.json absent : pas encore publié par le Mac. */
export const portfolioMissing =
  ref(false);

export const portfolioError =
  ref("");

let running = false;

function restoreCache() {
  portfolio.value =
    readStored(PORTFOLIO_CACHE, readPortfolio);
}

async function loadPortfolio() {
  if (running || !environmentEstablished() || !hasCapability("portfolio")) {
    return;
  }

  running = true;
  portfolioLoading.value = true;

  try {
    const raw =
      await readDataJson(`${PORTFOLIO_FOLDER}/${PORTFOLIO_FILE}`);

    portfolioMissing.value =
      raw === null;

    if (raw !== null) {
      portfolio.value = readPortfolio(raw);
      writeStored(PORTFOLIO_CACHE, raw);
    }

    portfolioError.value = "";

  } catch (err) {
    log.warn("[Portfolio] not read", err);

    portfolioError.value =
      err instanceof Error
        ? err.message
        : String(err);

  } finally {
    running = false;
    portfolioLoading.value = false;
  }
}

/* « Refresh » : portefeuille, marchés et changes. */
export function refreshPortfolio() {
  return Promise.all([
    loadPortfolio(),
    loadMarketSummary(),
  ]);
}

/* Posé une fois au démarrage (portfolio.ts). */
export function startPortfolioWatch() {
  watch(
    storedEnvId,

    env => {
      if (env && !portfolio.value) {
        restoreCache();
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
        void loadPortfolio();
      }
    }
  );

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void loadPortfolio();
    }
  });
}
