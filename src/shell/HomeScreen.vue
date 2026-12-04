<script setup lang="ts">
import { ref } from "vue";

import {
  homeModules,
  isHidden,
  moveModule,
  orderedModules,
  toggleModule,
} from "@/shell/homeSettings";

import type { AppModule } from "@/shell/modules";

/* =========================
   Écran d'accueil

   Une tuile par module autorisé et montré sur cet iPhone.
   « Edit » : liste des modules autorisés, montrés ou masqués
   (case), ordre changé par ↑ ↓ ; « Done » revient aux
   tuiles. Réglage gardé sur l'iPhone (homeSettings.ts).
========================= */

const emit =
  defineEmits<{
    open: [module: AppModule];
  }>();

const editing =
  ref(false);

/* La dernière tuile montrée ne peut pas être masquée. */
function lastShown(
  module: AppModule
): boolean {
  return !isHidden(module) && homeModules.value.length <= 1;
}
</script>

<template>
  <main class="home">
    <div class="toolbar">
      <button
        type="button"
        class="button"
        @click="editing = !editing"
      >
        {{ editing ? "Done" : "Edit" }}
      </button>
    </div>

    <ul
      v-if="!editing"
      class="tiles"
    >
      <li
        v-for="module in homeModules"
        :key="module.id"
      >
        <button
          type="button"
          class="tile"
          @click="emit('open', module)"
        >
          <img
            :src="module.icon"
            width="48"
            height="48"
            alt=""
            draggable="false"
          >

          <span class="tile-label">{{ module.label }}</span>
        </button>
      </li>
    </ul>

    <ul
      v-else
      class="edit-list"
    >
      <li
        v-for="(module, index) in orderedModules"
        :key="module.id"
        class="edit-row"
      >
        <label class="edit-toggle">
          <input
            type="checkbox"
            :checked="!isHidden(module)"
            :disabled="lastShown(module)"
            @change="toggleModule(module)"
          >

          <img
            :src="module.icon"
            width="32"
            height="32"
            alt=""
            draggable="false"
          >

          <span>{{ module.label }}</span>
        </label>

        <button
          type="button"
          class="button move"
          :disabled="index === 0"
          :aria-label="`Move ${module.label} up`"
          @click="moveModule(module, -1)"
        >
          ↑
        </button>

        <button
          type="button"
          class="button move"
          :disabled="index === orderedModules.length - 1"
          :aria-label="`Move ${module.label} down`"
          @click="moveModule(module, 1)"
        >
          ↓
        </button>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.home {
  flex: 1;
  min-height: 0;

  overflow-y: auto;
  overscroll-behavior: contain;

  padding: var(--gutter) var(--gutter) calc(var(--gutter) + var(--safe-bottom));
}

.toolbar {
  display: flex;
  justify-content: flex-end;

  margin-bottom: var(--gutter);
}

.tiles,
.edit-list {
  margin: 0;
  padding: 0;

  list-style: none;
}

.tiles {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;

  width: 100%;
  min-height: 120px;
  padding: 16px 8px;

  border: 1px solid var(--border);
  border-radius: 18px;

  background: var(--surface);
  color: var(--text);

  cursor: pointer;
}

.tile:active {
  background: var(--primary-soft);
}

.tile img {
  user-select: none;
}

.tile-label {
  font-size: var(--font-size-md);
  font-weight: 600;
}

.edit-list {
  display: flex;
  flex-direction: column;

  border: 1px solid var(--border);
  border-radius: 14px;

  background: var(--surface);
}

.edit-row {
  display: flex;
  align-items: center;
  gap: 8px;

  padding: 8px 12px;
}

.edit-row + .edit-row {
  border-top: 1px solid var(--border);
}

.edit-toggle {
  flex: 1;
  min-width: 0;

  display: flex;
  align-items: center;
  gap: 10px;

  min-height: 44px;

  font-weight: 600;
}

.edit-toggle input {
  width: 22px;
  height: 22px;
}

.move {
  min-width: 44px;
  min-height: 44px;
  padding: 0;
}
</style>
