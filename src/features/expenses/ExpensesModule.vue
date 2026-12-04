<script setup lang="ts">
import {
  computed,
  ref,
  type Component,
} from "vue";

import AddView from "@/features/expenses/views/AddView.vue";
import BudgetView from "@/features/expenses/views/BudgetView.vue";
import HistoryView from "@/features/expenses/views/HistoryView.vue";

/* =========================
   Module Expenses

   Onglet courant et barre d'onglets en bas (Add,
   Follow-up, Expenses), sous l'en-tête et les bandeaux
   d'App.vue, qui ne l'ouvre qu'avec la capacité
   mobileExpense (src/shell/modules.ts).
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
</script>

<template>
  <div class="module">
    <main class="content">
      <component :is="currentView" />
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
