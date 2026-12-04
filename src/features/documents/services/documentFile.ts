import {
  ProxyError,
  proxyFetch,
} from "@/core/services/proxy/proxyClient";

import { log } from "@/core/utils/logger";

import type { ArchiveItem } from "@/features/documents/contracts/archive";

/* =========================
   Fichier d'un document

   Lu par le proxy dans le magasin archives
   (/api/s3/read, store=archives, clé = physicalName en NFC,
   octets bruts, contrat multi-environnements §5.3). Jamais
   gardé sur l'iPhone. Type tiré de l'extension (contrat
   documents § 6) : un objet sans type enregistré serait
   sinon proposé au téléchargement au lieu d'être affiché.
   Le délai de proxyFetch ne court que jusqu'aux en-têtes :
   un gros fichier n'est pas coupé pendant sa lecture.
========================= */

export type FileKind = "pdf" | "image" | "other";

const MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  heic: "image/heic",
  tif: "image/tiff",
  tiff: "image/tiff",
};

/* Au-delà : confirmation avant d'ouvrir (données mobiles). */
export const LARGE_FILE_BYTES =
  20 * 1024 * 1024;

export function fileExtension(
  key: string
): string {
  const name =
    key.split("/").pop() ?? key;

  const dot =
    name.lastIndexOf(".");

  return dot < 0
    ? ""
    : name.slice(dot + 1).toLowerCase();
}

export function fileKind(
  key: string
): FileKind {
  const type =
    MIME_TYPES[fileExtension(key)] ?? "";

  if (type === "application/pdf") {
    return "pdf";
  }

  return type.startsWith("image/")
    ? "image"
    : "other";
}

/* 254321 → « 248 KB », 12345678 → « 11.8 MB ». */
export function formatSize(
  bytes: number
): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function fetchDocumentFile(
  document: ArchiveItem
): Promise<File> {
  let response: Response;

  try {
    response =
      await proxyFetch(
        "/api/s3/read",
        { params: { store: "archives", key: document.physicalName } }
      );

  } catch (err) {
    log.warn("[Documents] file not read", err);

    throw new Error(
      err instanceof ProxyError && (err.kind === "unreachable" || err.kind === "timeout")
        ? "The home server is not answering: try again later."
        : err instanceof Error ? err.message : String(err)
    );
  }

  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? "Document not found in the archive storage."
        : `Read from the archive storage failed (HTTP ${response.status}).`
    );
  }

  const blob =
    await response.blob();

  const type =
    MIME_TYPES[fileExtension(document.physicalName)] ?? (blob.type || "application/octet-stream");

  return new File(
    [blob],
    document.physicalName.split("/").pop() ?? "document",
    { type }
  );
}
