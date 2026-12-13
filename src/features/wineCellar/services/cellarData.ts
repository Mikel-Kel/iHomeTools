import {
  ref,
  shallowRef,
  watch,
} from "vue";

import {
  readStoredLarge,
  writeStoredLarge,
} from "@/core/services/environment/largeStorage";

import {
  environmentEstablished,
  hasCapability,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import { readDataJson } from "@/core/services/storage/dataStore";

import { log } from "@/core/utils/logger";

import {
  readWineCellar,
  WINE_CELLAR_FILE,
  WINE_CELLAR_FOLDER,
  type WineCellar,
} from "@/features/wineCellar/contracts/wineCellar";

import {
  clearWinePhotos,
  keepWinePhotos,
} from "@/features/wineCellar/services/winePhotos";

/* =========================
   Cave publiée par le Mac

   wine/cellar.json (contrat ../Backend/docs/
   wine-cellar-contract.md, § 2, version 2, environ 180 Ko),
   lu seulement avec la capacité wineCellar et seulement
   quand le module est à l'écran : ouverture, retour depuis
   l'accueil, retour au premier plan, reconnexion, et sur
   « Refresh ». Copie dans IndexedDB (ht:<envId>:wine,
   largeStorage.ts) : la cave s'ouvre hors ligne. Après
   chaque lecture, les photos des étiquettes sont gardées sur
   l'iPhone (winePhotos.ts). Les données affichées restent en
   place pendant une lecture et après un échec.
========================= */

const CELLAR_CACHE = "wine";

export const cellar =
  shallowRef<WineCellar | null>(null);

export const cellarLoading =
  ref(false);

/* cellar.json absent : pas encore publié par le Mac. */
export const cellarMissing =
  ref(false);

export const cellarError =
  ref("");

let running = false;

let restored: Promise<void> | null = null;

/* Copie de l'iPhone, une fois par environnement. */
function restoreCache(): Promise<void> {
  restored ??= readStoredLarge(CELLAR_CACHE, readWineCellar)
    .then(cached => {
      if (cached && !cellar.value) {
        cellar.value = cached;
      }
    });

  return restored;
}

async function loadCellar() {
  if (running || !environmentEstablished() || !hasCapability("wineCellar")) {
    return;
  }

  running = true;
  cellarLoading.value = true;

  try {
    const raw =
      await readDataJson(`${WINE_CELLAR_FOLDER}/${WINE_CELLAR_FILE}`);

    cellarMissing.value =
      raw === null;

    if (raw !== null) {
      const data =
        readWineCellar(raw);

      if (data.generatedAt !== cellar.value?.generatedAt) {
        cellar.value = data;
        void writeStoredLarge(CELLAR_CACHE, raw);
      }

      void keepWinePhotos(data.wines);
    }

    cellarError.value = "";

  } catch (err) {
    log.warn("[Wine cellar] not read", err);

    cellarError.value =
      err instanceof Error
        ? err.message
        : String(err);

  } finally {
    running = false;
    cellarLoading.value = false;
  }
}

/* Module à l'écran ou « Refresh » : copie de l'iPhone d'abord, puis le proxy. */
export async function refreshCellar() {
  await restoreCache();
  await loadCellar();
}

/* Posé une fois au démarrage (wineCellar.ts) : autre environnement, autre copie. */
export function startCellarWatch() {
  watch(
    storedEnvId,

    (env, previous) => {
      if (previous && env !== previous) {
        cellar.value = null;
        restored = null;
        clearWinePhotos();
      }
    }
  );
}
