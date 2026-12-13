import {
  computed,
  defineAsyncComponent,
  ref,
  watch,
  type Component,
} from "vue";

import bookshelfIcon from "@/assets/icons/bookshelf.png";
import creditcardIcon from "@/assets/icons/creditcard.png";
import portfolioIcon from "@/assets/icons/portfolio.png";
import wineIcon from "@/assets/icons/wine.png";

import type { Capabilities } from "@/core/contracts/environment";

import {
  readStored,
  writeStored,
} from "@/core/services/environment/browserStorage";

import {
  environment,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import {
  mobileLoading,
  refreshMobileData,
} from "@/features/expenses/services/mobileData";

import {
  documentsLoading,
  refreshDocuments,
} from "@/features/documents/services/documentsData";

import {
  portfolioLoading,
  refreshPortfolio,
} from "@/features/portfolio/services/portfolioData";

import {
  cellarLoading,
  refreshCellar,
} from "@/features/wineCellar/services/cellarData";

/* =========================
   Modules de l'app

   Un module par domaine (src/features/), autorisé par une
   capacité de l'environnement (contrat multi-environnements,
   §3.4). Écran chargé à la première ouverture.

   Modules autorisés : connus par whoami, gardés sur l'iPhone
   (ht:<envId>:modules) ; hors ligne, les derniers connus,
   sinon Expenses seul (comportement d'avant l'accueil).
========================= */

export interface AppModule {
  id: string;
  label: string;
  icon: string;
  capability: keyof Capabilities;
  view: Component;

  /* Bouton « Refresh » de l'en-tête, s'il y en a un. */
  refresh?: {
    run: () => void;
    loading: () => boolean;
  };
}

export const APP_MODULES: AppModule[] = [
  {
    id: "expenses",
    label: "Expenses",
    icon: creditcardIcon,
    capability: "mobileExpense",
    view: defineAsyncComponent(() => import("@/features/expenses/ExpensesModule.vue")),
    refresh: {
      run: () => void refreshMobileData(),
      loading: () => mobileLoading.value,
    },
  },
  {
    id: "portfolio",
    label: "Portfolio",
    icon: portfolioIcon,
    capability: "portfolio",
    view: defineAsyncComponent(() => import("@/features/portfolio/PortfolioModule.vue")),
    refresh: {
      run: () => void refreshPortfolio(),
      loading: () => portfolioLoading.value,
    },
  },
  {
    id: "documents",
    label: "Documents",
    icon: bookshelfIcon,
    capability: "documents",
    view: defineAsyncComponent(() => import("@/features/documents/DocumentsModule.vue")),
    refresh: {
      run: () => void refreshDocuments(),
      loading: () => documentsLoading.value,
    },
  },
  {
    id: "wineCellar",
    label: "Wine cellar",
    icon: wineIcon,
    capability: "wineCellar",
    view: defineAsyncComponent(() => import("@/features/wineCellar/WineCellarModule.vue")),
    refresh: {
      run: () => void refreshCellar(),
      loading: () => cellarLoading.value,
    },
  },
];

const MODULES_CACHE = "modules";

const OFFLINE_DEFAULT = ["expenses"];

const knownIds =
  ref<string[]>(OFFLINE_DEFAULT);

function readIds(
  raw: unknown
): string[] | null {
  return Array.isArray(raw) && raw.every(item => typeof item === "string")
    ? raw
    : null;
}

/* Modules autorisés pour cet iPhone, dans l'ordre du registre. */
export const availableModules =
  computed<AppModule[]>(() => {
    const info =
      environment.value;

    return info
      ? APP_MODULES.filter(module => info.capabilities[module.capability])
      : APP_MODULES.filter(module => knownIds.value.includes(module.id));
  });

/* Posé une fois au démarrage (main.ts). */
export function startModulesWatch() {
  watch(
    storedEnvId,

    env => {
      if (env) {
        knownIds.value =
          readStored(MODULES_CACHE, readIds) ?? OFFLINE_DEFAULT;
      }
    },

    {
      immediate: true,
    }
  );

  watch(
    environment,

    info => {
      if (info) {
        knownIds.value =
          availableModules.value.map(module => module.id);

        writeStored(MODULES_CACHE, knownIds.value);
      }
    }
  );
}
