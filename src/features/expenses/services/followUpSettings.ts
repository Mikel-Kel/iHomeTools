import {
  ref,
  watch,
} from "vue";

import {
  asNullableNumber,
  asObject,
} from "@/core/contracts/read";

import {
  readStored,
  writeStored,
} from "@/core/services/environment/browserStorage";

import { storedEnvId } from "@/core/services/environment/environmentState";

/* =========================
   Réglages de Follow-up

   Marge d'alerte (followUp.warningPercent
   d'AppParameters.json, orange à moins de p % du budget,
   partagée avec HomeTools ; 10 si absente ou invalide),
   reçue avec la version de référence (onAppParameters,
   versionGuard.ts) ; gardée sur l'iPhone
   (ht:<envId>:followUp.warningPercent) pour l'usage hors
   ligne. 10 tant que rien n'est lu.
========================= */

const WARNING_CACHE = "followUp.warningPercent";

const DEFAULT_WARNING_PERCENT = 10;

/* Marge d'alerte en %, strictement entre 0 et 100 ; sinon la valeur par défaut. */
export function readWarningPercent(
  raw: unknown
): number {
  const value =
    asNullableNumber(asObject(asObject(raw)?.followUp)?.warningPercent);

  return value !== null && value > 0 && value < 100
    ? value
    : DEFAULT_WARNING_PERCENT;
}

export const warningPercent =
  ref(DEFAULT_WARNING_PERCENT);

export function setWarningPercent(
  value: number
) {
  warningPercent.value = value;
  writeStored(WARNING_CACHE, value);
}

/* Posé une fois au démarrage (expenses.ts). */
export function startFollowUpSettings() {
  watch(
    storedEnvId,

    env => {
      if (env) {
        warningPercent.value =
          readStored(WARNING_CACHE, raw => (typeof raw === "number" && raw > 0 && raw < 100 ? raw : null)) ??
          DEFAULT_WARNING_PERCENT;
      }
    },

    {
      immediate: true,
    }
  );
}
