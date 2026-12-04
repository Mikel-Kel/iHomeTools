<script setup lang="ts">
import {
  computed,
  ref,
} from "vue";

import homeIcon from "@/assets/icons/home.png";

import AppUnavailable from "@/core/components/AppUnavailable.vue";

import { maintenance } from "@/core/services/appStatus/appStatusGuard";

import { environmentChecking } from "@/core/services/environment/environmentGuard";

import {
  appUsable,
  environment,
  environmentBlock,
  storedEnvId,
} from "@/core/services/environment/environmentState";

import {
  queue,
  sendError,
} from "@/features/expenses/services/expenseQueue";

import { mobileError } from "@/features/expenses/services/mobileData";

import {
  availableVersion,
  declineVersion,
  reloadApp,
  reloading,
} from "@/core/services/version/versionGuard";

import HomeScreen from "@/shell/HomeScreen.vue";

import {
  availableModules,
  type AppModule,
} from "@/shell/modules";

/* =========================
   Cadre de l'app

   En-tête (environnement, version, « Refresh »), bandeau
   d'état (connexion, maintenance, file), bandeau de nouvelle
   version (« Reload », « Later »), puis l'écran d'accueil ou
   un module (src/shell/modules.ts).

   Accueil seulement avec plus d'un module autorisé : l'app
   s'ouvre toujours dessus (choix de Michel) et l'icône de
   l'en-tête y ramène depuis un module. Avec un seul module,
   ni accueil ni retour : l'app s'ouvre sur lui. Un module
   ouvert garde son état (onglet, saisie en cours) jusqu'au
   prochain lancement.

   Les écrans s'ouvrent dès que l'environnement est connu,
   par whoami ou, hors ligne, par le coffre de la clé
   (appUsable) ; sinon « Connecting… » ou AppUnavailable.
========================= */

const homeEnabled =
  computed(() => availableModules.value.length > 1);

/* Module ouvert depuis l'accueil ; null : accueil. */
const openedId =
  ref<string | null>(null);

const currentModule =
  computed<AppModule | null>(() =>
    homeEnabled.value
      ? availableModules.value.find(module => module.id === openedId.value) ?? null
      : availableModules.value[0] ?? null
  );

const title =
  computed(() =>
    homeEnabled.value && currentModule.value
      ? currentModule.value.label
      : "iHomeTools"
  );

function openModule(
  module: AppModule
) {
  openedId.value = module.id;
}

function goHome() {
  openedId.value = null;
}

const waiting =
  computed(() =>
    queue.value.filter(item => item.step !== "rejected").length
  );

const rejected =
  computed(() =>
    queue.value.filter(item => item.step === "rejected").length
  );

const banner =
  computed(() => {
    if (environmentBlock.value?.kind === "unreachable") {
      return {
        tone: "warning",
        text: waiting.value
          ? `Offline: ${waiting.value} ${waiting.value === 1 ? "entry" : "entries"} kept on this iPhone, sent later.`
          : "Offline: new entries are kept on this iPhone and sent later.",
      };
    }

    if (!environment.value) {
      return {
        tone: "neutral",
        text: environmentChecking.value ? "Connecting…" : "Not connected yet.",
      };
    }

    if (maintenance.value) {
      const since =
        sinceText(maintenance.value.since);

      return {
        tone: "warning",
        text:
          "Under maintenance" +
          (since ? ` since ${since}` : "") +
          (maintenance.value.message ? `: ${maintenance.value.message}` : "") +
          ". Entries are kept on this iPhone and sent afterwards.",
      };
    }

    if (rejected.value) {
      return {
        tone: "error",
        text: `${rejected.value} ${rejected.value === 1 ? "entry" : "entries"} rejected: see Expenses.`,
      };
    }

    if (sendError.value && waiting.value) {
      return {
        tone: "warning",
        text: `${waiting.value} ${waiting.value === 1 ? "entry" : "entries"} not sent yet: retried every minute.`,
      };
    }

    if (mobileError.value) {
      return {
        tone: "error",
        text: mobileError.value,
      };
    }

    return null;
  });

/* Début de la maintenance (UTC) → JJ.MM HH:MM, heure de l'iPhone. */
function sinceText(
  value: string | null
): string {
  const time =
    Date.parse(value ?? "");

  if (Number.isNaN(time)) {
    return "";
  }

  const date =
    new Date(time);

  const pad =
    (part: number) => String(part).padStart(2, "0");

  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const envLabel =
  computed(() => environment.value?.label ?? storedEnvId.value ?? "");

const version =
  __APP_VERSION__;
</script>

<template>
  <div
    v-if="appUsable()"
    class="shell"
  >
    <header class="app-header">
      <button
        v-if="homeEnabled && currentModule"
        type="button"
        class="app-icon home-button"
        aria-label="Home"
        @click="goHome"
      >
        <img
          :src="homeIcon"
          width="48"
          height="48"
          alt=""
          draggable="false"
        >
      </button>

      <img
        v-else
        class="app-icon"
        :src="homeIcon"
        width="48"
        height="48"
        alt=""
        draggable="false"
      >

      <div class="title">
        <h1>{{ title }}</h1>

        <span class="subtitle">{{ envLabel }} · v{{ version }}</span>
      </div>

      <button
        v-if="environment && currentModule?.refresh"
        type="button"
        class="button"
        :disabled="currentModule.refresh.loading()"
        @click="currentModule.refresh.run()"
      >
        {{ currentModule.refresh.loading() ? "Loading…" : "Refresh" }}
      </button>
    </header>

    <p
      v-if="banner"
      class="banner"
      :class="banner.tone"
      role="status"
    >
      {{ banner.text }}
    </p>

    <div
      v-if="availableVersion"
      class="banner version"
      role="status"
    >
      <span class="version-text">
        {{ reloading ? "Finishing sending, then reloading…" : `Version ${availableVersion} available.` }}
      </span>

      <button
        type="button"
        class="button"
        :disabled="reloading"
        @click="declineVersion"
      >
        Later
      </button>

      <button
        type="button"
        class="button primary"
        :disabled="reloading"
        @click="reloadApp"
      >
        Reload
      </button>
    </div>

    <p
      v-if="!availableModules.length"
      class="state"
    >
      Nothing is enabled for this iPhone in this environment.
    </p>

    <KeepAlive v-else>
      <component
        :is="currentModule.view"
        v-if="currentModule"
        :key="currentModule.id"
      />

      <HomeScreen
        v-else
        @open="openModule"
      />
    </KeepAlive>
  </div>

  <p
    v-else-if="!environmentBlock"
    class="connecting"
  >
    Connecting…
  </p>

  <AppUnavailable />
</template>

<style scoped>
/*
  Écran fixe : en-tête, bandeaux et barre d'onglets restent en
  place, seul le contenu défile (aussi pendant le rebond
  d'iOS en haut et en bas de la liste).
*/
.shell {
  position: fixed;
  inset: 0;

  display: flex;
  flex-direction: column;
}

.app-header {
  flex: none;

  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;

  padding: calc(var(--safe-top) + 10px) var(--gutter) 10px;

  border-bottom: 1px solid var(--border);

  background: var(--surface);
}

.app-icon {
  flex: none;

  user-select: none;
}

/* Icône de l'app, bouton de retour à l'accueil dans un module. */
.home-button {
  padding: 0;

  border: none;

  background: transparent;

  cursor: pointer;
}

.home-button:active {
  opacity: 0.6;
}

.home-button img {
  display: block;
}

/* Titre à gauche, à côté de l'icône ; Refresh poussé à droite. */
.title {
  flex: 1;
  min-width: 0;
}

.title h1 {
  margin: 0;

  font-size: var(--font-size-xl);
}

.subtitle {
  color: var(--text-soft);
  font-size: var(--font-size-xs);
}

.banner {
  flex: none;

  margin: 0;
  padding: 8px var(--gutter);

  font-size: var(--font-size-sm);
}

.banner.neutral {
  background: var(--surface-soft);
  color: var(--text-soft);
}

.banner.warning {
  background: var(--surface-soft);
  color: var(--warning);
}

.banner.error {
  background: var(--surface-soft);
  color: var(--negative);
}

.banner.version {
  display: flex;
  align-items: center;
  gap: 0.5rem;

  background: var(--primary-soft);
  color: var(--primary);
}

.version-text {
  flex: 1;
  min-width: 0;

  font-weight: 600;
}

.banner.version .button {
  min-height: 36px;
}

.state {
  margin: 0;
  padding: 2rem var(--gutter);

  color: var(--text-soft);
  text-align: center;
}

.connecting {
  margin: 0;
  padding: calc(var(--safe-top) + 2rem) var(--gutter) 2rem;

  color: var(--text-soft);
  text-align: center;
}
</style>
