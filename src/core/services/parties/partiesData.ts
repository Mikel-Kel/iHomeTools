import {
  computed,
  shallowRef,
  watch,
} from "vue";

import {
  PARTIES_FILE,
  PARTIES_FOLDER,
  partiesCache,
  readParties,
  type Party,
} from "@/core/contracts/parties";

import {
  readStored,
  writeStored,
} from "@/core/services/environment/browserStorage";

import {
  environmentEstablished,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import { readDataJson } from "@/core/services/storage/dataStore";

import { log } from "@/core/utils/logger";

/* =========================
   Parties de settings/parties.json (partagées)

   Une seule liste pour tous les modules (environ 440 Ko) :
   commerçant d'Expenses, partie d'un document de Documents.
   Copie réduite gardée sur l'iPhone (ht:<envId>:parties) :
   noms disponibles hors ligne.

   Fichier lourd : jamais relu en continu. refreshParties le
   relit (connexion et refus du Mac côté Expenses, « Refresh »
   d'un module) ; ensureParties seulement s'il n'a pas encore
   été lu depuis l'ouverture de l'app (Documents). Fichier
   absent : liste vide ; illisible ou proxy injoignable :
   liste précédente. Une lecture en cours sert aux appels
   suivants.
========================= */

const PARTIES_CACHE = "parties";

export const parties =
  shallowRef<Party[]>([]);

const labels =
  computed(() => new Map(parties.value.map(party => [party.id, party.label])));

/* Libellé de la partie, null si elle n'est pas connue. */
export function partyName(
  id: number
): string | null {
  return labels.value.get(id) ?? null;
}

let reading: Promise<void> | null = null;

let read = false;

export function refreshParties(): Promise<void> {
  if (!environmentEstablished()) {
    return Promise.resolve();
  }

  reading ??= (async () => {
    try {
      const raw =
        await readDataJson(`${PARTIES_FOLDER}/${PARTIES_FILE}`);

      parties.value =
        raw === null
          ? []
          : readParties(raw);

      writeStored(PARTIES_CACHE, partiesCache(parties.value));
      read = true;

    } catch (err) {
      log.warn("[Parties] not read", err);

    } finally {
      reading = null;
    }
  })();

  return reading;
}

/* Lues une fois depuis l'ouverture de l'app, sinon rien. */
export function ensureParties(): Promise<void> {
  return read
    ? Promise.resolve()
    : refreshParties();
}

/* Posé une fois au démarrage (main.ts) : copie de l'iPhone, par environnement. */
export function startPartiesWatch() {
  watch(
    storedEnvId,

    (env, previous) => {
      if (env && env !== previous) {
        parties.value =
          readStored(PARTIES_CACHE, readParties) ?? [];

        read = false;
      }
    },

    {
      immediate: true,
    }
  );
}
