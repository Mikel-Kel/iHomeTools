import { localEnvId } from "./environmentState";

/* =========================
   Grand stockage de l'iPhone (IndexedDB)

   Pour les copies trop lourdes pour localStorage (environ
   5 Mo pour toute l'app), ex. l'index des documents. Base
   « ihometools », magasin « kv » ; clés préfixées
   ht:<envId>: comme dans browserStorage.ts (contrat
   multi-environnements, §10). Valeurs gardées telles
   quelles (clone structuré).

   Sans environnement, ou IndexedDB indisponible : rien n'est
   lu ni écrit (lecture null, écriture false) ; l'app relit
   alors le fichier sur le proxy.
========================= */

const DB_NAME = "ihometools";
const DB_VERSION = 1;
const STORE = "kv";

let opening: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  opening ??= new Promise(resolve => {
    try {
      const request =
        indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);

    } catch {
      resolve(null);
    }
  });

  return opening;
}

function storageKey(
  name: string
): string | null {
  const env =
    localEnvId();

  return env
    ? `ht:${env}:${name}`
    : null;
}

/* Valeur rangée, convertie par read ; null si absente, illisible ou indisponible. */
export async function readStoredLarge<T>(
  name: string,
  read: (raw: unknown) => T
): Promise<T | null> {
  const key =
    storageKey(name);

  const db =
    key ? await openDb() : null;

  if (!key || !db) {
    return null;
  }

  return new Promise(resolve => {
    try {
      const request =
        db.transaction(STORE, "readonly").objectStore(STORE).get(key);

      request.onsuccess = () => {
        try {
          resolve(request.result === undefined ? null : read(request.result));
        } catch {
          resolve(null);
        }
      };

      request.onerror = () => resolve(null);

    } catch {
      resolve(null);
    }
  });
}

/* Faux si l'écriture échoue (espace plein ou indisponible). */
export async function writeStoredLarge(
  name: string,
  value: unknown
): Promise<boolean> {
  const key =
    storageKey(name);

  const db =
    key ? await openDb() : null;

  if (!key || !db) {
    return false;
  }

  return new Promise(resolve => {
    try {
      const transaction =
        db.transaction(STORE, "readwrite");

      transaction.objectStore(STORE).put(value, key);

      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
      transaction.onabort = () => resolve(false);

    } catch {
      resolve(false);
    }
  });
}

/* Faux si la suppression échoue ; une valeur absente n'est pas une erreur. */
export async function removeStoredLarge(
  name: string
): Promise<boolean> {
  const key =
    storageKey(name);

  const db =
    key ? await openDb() : null;

  if (!key || !db) {
    return false;
  }

  return new Promise(resolve => {
    try {
      const transaction =
        db.transaction(STORE, "readwrite");

      transaction.objectStore(STORE).delete(key);

      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
      transaction.onabort = () => resolve(false);

    } catch {
      resolve(false);
    }
  });
}

/* Noms rangés pour l'environnement qui commencent par prefix ; vide si indisponible. */
export async function storedLargeNames(
  prefix: string
): Promise<string[]> {
  const start =
    storageKey(prefix);

  const db =
    start ? await openDb() : null;

  if (!start || !db) {
    return [];
  }

  const envPrefix =
    start.slice(0, start.length - prefix.length);

  return new Promise(resolve => {
    try {
      const request =
        db.transaction(STORE, "readonly").objectStore(STORE).getAllKeys();

      request.onsuccess = () => {
        resolve(
          request.result
            .filter((key): key is string => typeof key === "string" && key.startsWith(start))
            .map(key => key.slice(envPrefix.length))
        );
      };

      request.onerror = () => resolve([]);

    } catch {
      resolve([]);
    }
  });
}
