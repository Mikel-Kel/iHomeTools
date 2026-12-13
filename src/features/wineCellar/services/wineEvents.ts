import {
  computed,
  ref,
  watch,
} from "vue";

import { maintenance } from "@/core/services/appStatus/appStatusGuard";

import {
  deviceName,
  environmentEstablished,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import {
  eventFileName,
  readEventStatus,
  writeEvent,
  writePullRequest,
} from "@/core/services/storage/eventFiles";

import { log } from "@/core/utils/logger";

import {
  WINE_EVENT_TRIGRAM,
  WINE_EVENT_VERSION,
  wineEventSuffix,
  type WineEventType,
  type WineStockChange,
  type WineTastingSave,
} from "@/features/wineCellar/contracts/wineCellar";

import {
  cellar,
  refreshCellar,
} from "@/features/wineCellar/services/cellarData";

/* =========================
   Gestes du cellier (événements WIN)

   Contrat ../Backend/docs/wine-cellar-contract.md, § 3 :
   variation du stock et ajout d'une dégustation. Seulement
   en ligne (choix de Michel) : sans proxy, ou pendant une
   maintenance, rien ne part et l'écran le dit ; pas de file
   d'attente. Une demande à la fois :
   1. événement events/PWA-WIN_<AAAAMMJJHHMMSS>_W<id>.json,
      puis demande de rapatriement (eventFiles.ts) ;
   2. statut du Mac lu toutes les 5 secondes : refus
      (message affiché tel quel) ou succès ;
   3. après le succès, cellar.json relu jusqu'à sa
      republication (au plus une minute) : le stock affiché
      vient toujours du Mac.
   « Pending » pour le vin jusqu'à la fin de l'étape 3. Sans
   réponse après 2 minutes, l'écran le dit ; l'événement
   reste dans events/ et sera traité au retour du Mac (suivi
   arrêté après 15 minutes).
========================= */

const POLL_MS =
  5 * 1000;

const NO_ANSWER_MS =
  2 * 60 * 1000;

const GIVE_UP_MS =
  15 * 60 * 1000;

const REPUBLISH_WAIT_MS =
  60 * 1000;

type RequestPhase =
  | "sending"
  | "sent"
  | "saved"
  | "done"
  | "error";

interface WineRequest {
  wineId: number;
  fileName: string;
  phase: RequestPhase;
  message: string;
  sentAt: number;
  savedAt: number;

  /* generatedAt de la cave au moment de l'envoi. */
  cellarAt: string | null;
}

export const wineRequest =
  ref<WineRequest | null>(null);

const now =
  ref(Date.now());

const inProgress =
  computed(() =>
    wineRequest.value !== null &&
    ["sending", "sent", "saved"].includes(wineRequest.value.phase)
  );

/* Raison pour laquelle aucun geste ne peut partir, sinon "". */
export const sendBlocked =
  computed(() => {
    if (!environmentEstablished()) {
      return "Offline: changes need the home server.";
    }

    if (maintenance.value) {
      return "Maintenance in progress: try again later.";
    }

    return inProgress.value
      ? "Waiting for the Mac…"
      : "";
  });

export function isWinePending(
  wineId: number
): boolean {
  return inProgress.value && wineRequest.value?.wineId === wineId;
}

/* Message de la demande en cours ou de la dernière, pour ce vin. */
export function wineRequestMessage(
  wineId: number
): { text: string; tone: RequestPhase } | null {
  const request =
    wineRequest.value;

  if (!request || request.wineId !== wineId) {
    return null;
  }

  if (request.phase === "sent" && now.value - request.sentAt > NO_ANSWER_MS) {
    return { text: "Sent. No answer from the Mac yet.", tone: "sent" };
  }

  return { text: request.message, tone: request.phase };
}

function update(
  changes: Partial<WineRequest>
) {
  if (wineRequest.value) {
    wineRequest.value = { ...wineRequest.value, ...changes };
  }
}

let timer = 0;

function stopPolling() {
  window.clearInterval(timer);
  timer = 0;
}

async function poll() {
  const request =
    wineRequest.value;

  now.value = Date.now();

  if (!request || !inProgress.value) {
    stopPolling();
    return;
  }

  try {
    if (request.phase === "sent") {
      if (now.value - request.sentAt > GIVE_UP_MS) {
        update({ phase: "done", message: "No answer from the Mac: the change will be applied when it is back." });
        return;
      }

      const status =
        await readEventStatus(request.fileName);

      if (status?.status === "error") {
        update({ phase: "error", message: status.message || "Rejected by the Mac." });
        void refreshCellar();

      } else if (status?.status === "success") {
        update({ phase: "saved", message: status.message || "Done.", savedAt: Date.now() });
        await refreshCellar();
      }
    }

    const current =
      wineRequest.value;

    if (current?.phase === "saved") {
      if (cellar.value?.generatedAt !== current.cellarAt || now.value - current.savedAt > REPUBLISH_WAIT_MS) {
        update({ phase: "done" });
      } else {
        await refreshCellar();
      }
    }

  } catch (err) {
    log.warn("[Wine cellar] status not read", err);
  }
}

async function send(
  eventType: WineEventType,
  wineId: number,
  payload: object
) {
  if (sendBlocked.value) {
    return;
  }

  const fileName =
    eventFileName(WINE_EVENT_TRIGRAM, wineEventSuffix(wineId));

  wineRequest.value = {
    wineId,
    fileName,
    phase: "sending",
    message: "Sending…",
    sentAt: Date.now(),
    savedAt: 0,
    cellarAt: cellar.value?.generatedAt ?? null,
  };

  try {
    await writeEvent(
      fileName,
      {
        eventType,
        version: WINE_EVENT_VERSION,
        timestamp: new Date().toISOString(),
        payload: {
          ...payload,
          source: deviceName(),
        },
      }
    );

    await writePullRequest(fileName, "Wine cellar");

    update({ phase: "sent", message: "Sent, waiting for the Mac…", sentAt: Date.now() });

    stopPolling();
    timer = window.setInterval(() => void poll(), POLL_MS);

  } catch (err) {
    log.warn("[Wine cellar] event not sent", err);

    update({
      phase: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

/* Variation du stock : +1 achat (purchase), −1 bouteille ouverte (opened). */
export function changeStock(
  change: WineStockChange
): Promise<void> {
  return send("WINE_STOCK_CHANGED", change.wineId, change);
}

/* Ajout d'une dégustation, bouteille ouverte en même temps si bottleOpened. */
export function addTasting(
  tasting: WineTastingSave
): Promise<void> {
  return send("WINE_TASTING_SAVED", tasting.wineId, tasting);
}

/* Posé une fois au démarrage (wineCellar.ts) : autre environnement, suivi oublié. */
export function startWineEventsWatch() {
  watch(
    storedEnvId,

    (env, previous) => {
      if (previous && env !== previous) {
        stopPolling();
        wineRequest.value = null;
      }
    }
  );
}
