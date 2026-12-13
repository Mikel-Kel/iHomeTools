import {
  readStoredLarge,
  removeStoredLarge,
  storedLargeNames,
  writeStoredLarge,
} from "@/core/services/environment/largeStorage";

import { environmentEstablished } from "@/core/services/environment/environmentState";

import { readDataBlob } from "@/core/services/storage/dataStore";

import { log } from "@/core/utils/logger";

import type { Wine } from "@/features/wineCellar/contracts/wineCellar";

/* =========================
   Photos des étiquettes

   Contrat ../Backend/docs/wine-cellar-contract.md, § 5 :
   photo d'un vin = clé de l'image (JPEG) dans le magasin
   data, lue par /api/s3/read. Une nouvelle image prend
   toujours une nouvelle clé : une photo gardée ne change
   jamais.

   Gardées sur l'iPhone (choix de Michel, environ 9 Mo pour
   Home) : IndexedDB, une entrée par clé
   (ht:<envId>:wine.photo:<clé>, octets et type). Après chaque
   lecture de cellar.json (keepWinePhotos), les photos
   manquantes sont lues en arrière-plan, deux à la fois, et
   celles qui ne servent plus sont retirées. Affichage
   (loadWinePhoto) : mémoire de la session, puis copie de
   l'iPhone, puis le proxy. Image absente ou proxy
   injoignable : pas de photo, retentée à la demande
   suivante.
========================= */

const PHOTO_PREFIX = "wine.photo:";

const MAX_PARALLEL = 2;

interface StoredPhoto {
  type: string;
  data: ArrayBuffer;
}

/* URL d'objet par clé, pour la session. */
const urls =
  new Map<string, Promise<string | null>>();

let running = 0;

const waiting: (() => void)[] = [];

async function withSlot<T>(
  task: () => Promise<T>
): Promise<T> {
  if (running >= MAX_PARALLEL) {
    await new Promise<void>(resolve => waiting.push(resolve));
  }

  running += 1;

  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

function readStoredPhoto(
  raw: unknown
): StoredPhoto {
  const photo =
    raw as Partial<StoredPhoto> | null;

  if (!photo || typeof photo.type !== "string" || !(photo.data instanceof ArrayBuffer)) {
    throw new Error("invalid photo copy");
  }

  return { type: photo.type, data: photo.data };
}

/* Photo lue par le proxy et gardée ; null si elle n'existe pas. */
async function fetchPhoto(
  key: string
): Promise<StoredPhoto | null> {
  const blob =
    await withSlot(() => readDataBlob(key));

  if (!blob) {
    return null;
  }

  const photo = {
    type: blob.type.startsWith("image/") ? blob.type : "image/jpeg",
    data: await blob.arrayBuffer(),
  };

  await writeStoredLarge(PHOTO_PREFIX + key, photo);

  return photo;
}

async function resolvePhoto(
  key: string
): Promise<string | null> {
  const photo =
    await readStoredLarge(PHOTO_PREFIX + key, readStoredPhoto) ??
    (environmentEstablished() ? await fetchPhoto(key) : null);

  return photo
    ? URL.createObjectURL(new Blob([photo.data], { type: photo.type }))
    : null;
}

/* URL de l'image pour l'affichage, null sans image disponible. */
export function loadWinePhoto(
  key: string
): Promise<string | null> {
  let url =
    urls.get(key);

  if (!url) {
    url = resolvePhoto(key)
      .catch(err => {
        log.warn("[Wine cellar] photo not read", err);
        return null;
      })
      .then(result => {
        if (result === null) {
          urls.delete(key);
        }

        return result;
      });

    urls.set(key, url);
  }

  return url;
}

let keeping = false;

/* Copie de l'iPhone alignée sur la cave : photos manquantes lues, anciennes retirées. */
export async function keepWinePhotos(
  wines: Wine[]
) {
  if (keeping) {
    return;
  }

  keeping = true;

  try {
    const wanted =
      new Set(wines.map(wine => wine.photo).filter((key): key is string => key !== null));

    const stored =
      new Set(
        (await storedLargeNames(PHOTO_PREFIX)).map(name => name.slice(PHOTO_PREFIX.length))
      );

    await Promise.all(
      [...stored]
        .filter(key => !wanted.has(key))
        .map(key => removeStoredLarge(PHOTO_PREFIX + key))
    );

    await Promise.all(
      [...wanted]
        .filter(key => !stored.has(key) && environmentEstablished())
        .map(key =>
          fetchPhoto(key).catch(err => {
            log.warn("[Wine cellar] photo not kept", err);
          })
        )
    );

  } finally {
    keeping = false;
  }
}

/* Autre environnement : images de la session oubliées. */
export function clearWinePhotos() {
  for (const url of urls.values()) {
    void url.then(value => {
      if (value) {
        URL.revokeObjectURL(value);
      }
    });
  }

  urls.clear();
}
