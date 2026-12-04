<script setup lang="ts">
import {
  computed,
  ref,
  type Component,
} from "vue";

import {
  environment,
  hasCapability,
} from "@/core/services/environment/environmentState";

import AddView from "@/features/expenses/views/AddView.vue";
import BudgetView from "@/features/expenses/views/BudgetView.vue";
import HistoryView from "@/features/expenses/views/HistoryView.vue";

/* =========================
   Module Expenses

   Onglet courant et barre d'onglets en bas (Add,
   Follow-up, Expenses), sous l'en-tête et les bandeaux
   d'App.vue. Capacité mobileExpense absente (connue par
   whoami ; hors ligne, on s'en tient aux données gardées) :
   message à la place de l'onglet.
========================= */

type Tab = "add" | "budget" | "history";

const tabs: { value: Tab; label: string; view: Component }[] = [
  { value: "add", label: "Add", view: AddView },
  { value: "budget", label: "Follow-up", view: BudgetView },
  { value: "history", label: "Expenses", view: HistoryView },
];

const tab =
  ref<Tab>("add");

const currentView =
  computed(() => tabs.find(item => item.value === tab.value)!.view);

const disabled =
  computed(() =>
    environment.value !== null &&
    !hasCapability("mobileExpense")
  );
</script>

<template>
  <div class="module">
    <main class="content">
      <p
        v-if="disabled"
        class="state"
      >
        Mobile expenses are not enabled for this environment.
      </p>

      <component
        :is="currentView"
        v-else
      />
    </main>

    <nav
      class="tab-bar"
      aria-label="Sections"
    >
      <button
        v-for="item in tabs"
        :key="item.value"
        type="button"
        class="tab"
        :class="{ active: item.value === tab }"
        :aria-current="item.value === tab ? 'page' : undefined"
        @click="tab = item.value"
      >
        {{ item.label }}
      </button>
    </nav>
  </div>
</template>

<style scoped>
/* Occupe la place sous l'en-tête ; seul le contenu défile. */
.module {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;
}

.content {
  flex: 1;
  min-height: 0;

  overflow-y: auto;
  overscroll-behavior: contain;
}

.state {
  margin: 0;
  padding: 2rem var(--gutter);

  color: var(--text-soft);
  text-align: center;
}

.tab-bar {
  flex: none;

  display: grid;
  grid-template-columns: repeat(3, 1fr);

  padding: 6px 8px calc(var(--safe-bottom) + 6px);

  border-top: 1px solid var(--border);

  background: var(--surface);
}

.tab {
  min-height: 48px;

  border: none;
  border-radius: 12px;

  background: transparent;
  color: var(--text-soft);

  font-weight: 600;

  cursor: pointer;
}

.tab.active {
  background: var(--primary-soft);
  color: var(--primary);
}
</style>
