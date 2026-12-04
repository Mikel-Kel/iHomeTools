import {
  computed,
  ref,
  watch,
} from "vue";

import {
  readStored,
  writeStored,
} from "@/core/services/environment/browserStorage";

import { storedEnvId } from "@/core/services/environment/environmentState";

import {
  availableModules,
  type AppModule,
} from "@/shell/modules";

/* =========================
   Écran d'accueil : réglage de cet iPhone

   Ordre des tuiles et modules masqués, gardés sur l'iPhone
   (ht:<envId>:home). Un module absent du réglage (nouveau)
   vient après les autres, dans l'ordre du registre, et est
   montré. Au moins une tuile reste montrée.
========================= */

interface HomeSettings {
  order: string[];
  hidden: string[];
}

const HOME_CACHE = "home";

const settings =
  ref<HomeSettings>({ order: [], hidden: [] });

function readSettings(
  raw: unknown
): HomeSettings | null {
  const value =
    raw as Partial<HomeSettings> | null;

  const strings =
    (list: unknown) => Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];

  return value && typeof value === "object"
    ? { order: strings(value.order), hidden: strings(value.hidden) }
    : null;
}

function save(
  next: HomeSettings
) {
  settings.value = next;
  writeStored(HOME_CACHE, next);
}

/* Modules autorisés, dans l'ordre choisi sur cet iPhone. */
export const orderedModules =
  computed<AppModule[]>(() => {
    const rank =
      (module: AppModule) => {
        const index =
          settings.value.order.indexOf(module.id);

        return index < 0 ? Number.MAX_SAFE_INTEGER : index;
      };

    return [...availableModules.value].sort((a, b) => rank(a) - rank(b));
  });

export function isHidden(
  module: AppModule
): boolean {
  return settings.value.hidden.includes(module.id);
}

/* Tuiles de l'accueil ; toutes si le réglage n'en laisse aucune (capacité retirée). */
export const homeModules =
  computed(() => {
    const shown =
      orderedModules.value.filter(module => !isHidden(module));

    return shown.length
      ? shown
      : orderedModules.value;
  });

/* Échange le module avec son voisin (step : -1 vers le haut, 1 vers le bas). */
export function moveModule(
  module: AppModule,
  step: -1 | 1
) {
  const ids =
    orderedModules.value.map(item => item.id);

  const index =
    ids.indexOf(module.id);

  const target =
    index + step;

  if (index < 0 || target < 0 || target >= ids.length) {
    return;
  }

  [ids[index], ids[target]] = [ids[target], ids[index]];

  save({ ...settings.value, order: ids });
}

/* Montre ou masque une tuile ; la dernière montrée reste. */
export function toggleModule(
  module: AppModule
) {
  const hidden =
    isHidden(module);

  if (!hidden && homeModules.value.length <= 1) {
    return;
  }

  save({
    ...settings.value,
    hidden: hidden
      ? settings.value.hidden.filter(id => id !== module.id)
      : [...settings.value.hidden, module.id],
  });
}

/* Posé une fois au démarrage (main.ts). */
export function startHomeSettings() {
  watch(
    storedEnvId,

    env => {
      if (env) {
        settings.value =
          readStored(HOME_CACHE, readSettings) ?? { order: [], hidden: [] };
      }
    },

    {
      immediate: true,
    }
  );
}
