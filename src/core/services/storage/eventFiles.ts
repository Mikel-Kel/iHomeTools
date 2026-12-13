import { asObject } from "@/core/contracts/read";

import {
  readDataJson,
  writeDataJson,
} from "@/core/services/storage/dataStore";

/* =========================
   Événements envoyés au Mac (communs aux modules)

   events/PWA-<trigramme>_<AAAAMMJJHHMMSS>_<suffixe>.json,
   puis demande de rapatriement events/control/<eventId>.json
   (STORAGE_PULL_REQUESTED version 2, même forme que celle de
   la PWA, source « iphone »). Statut du Mac lu dans
   events/status/<nom de l'événement>.
========================= */

const EVENTS_FOLDER = "events";

const CONTROL_FOLDER = "events/control";

const STATUS_FOLDER = "events/status";

function pad(
  value: number
): string {
  return String(value).padStart(2, "0");
}

/* Heure locale, AAAAMMJJHHMMSS (nom des événements de la PWA). */
function fileStamp(
  date: Date
): string {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/* Nom d'un nouvel événement, à l'heure de l'iPhone. */
export function eventFileName(
  trigram: string,
  suffix: string
): string {
  return `PWA-${trigram}_${fileStamp(new Date())}_${suffix}.json`;
}

export async function writeEvent(
  fileName: string,
  event: object
) {
  await writeDataJson(`${EVENTS_FOLDER}/${fileName}`, event);
}

/* Demande de rapatriement de l'événement, même forme que celle de la PWA (version 2). */
export async function writePullRequest(
  fileName: string,
  reason: string
) {
  const now =
    new Date();

  const eventId =
    `PWA-${now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")}` +
    `-iphone-${crypto.randomUUID()}`;

  const path =
    `${EVENTS_FOLDER}/${fileName}`;

  await writeDataJson(
    `${CONTROL_FOLDER}/${eventId}.json`,
    {
      eventId,
      type: "STORAGE_PULL_REQUESTED",
      typeVersion: 2,
      source: "iphone",
      createdAt: now.toISOString(),
      schemaVersion: 2,
      payload: {
        downloadPaths: [path],
        deletePaths: [],
        paths: [path],
        reason,
      },
    }
  );
}

export interface EventStatus {
  status: "success" | "error";

  /* null : statut sans message. */
  message: string | null;
}

/* Statut écrit par le Mac, null tant qu'il n'y en a pas. */
export async function readEventStatus(
  fileName: string
): Promise<EventStatus | null> {
  const status =
    asObject(await readDataJson(`${STATUS_FOLDER}/${fileName}`));

  const value =
    status?.status;

  return value === "success" || value === "error"
    ? { status: value, message: typeof status?.message === "string" ? status.message : null }
    : null;
}
