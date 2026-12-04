<script setup lang="ts" generic="T extends string | number">
import {
  computed,
  nextTick,
  onMounted,
  ref,
  watch,
} from "vue";

/* =========================
   Pastilles sur une ligne, avec flèches

   Une seule ligne qui défile au doigt ; ‹ et › choisissent la
   pastille précédente ou suivante, montrée au centre. Première
   pastille « All » (valeur null). Sert aux dates de paiement
   de Bills et aux sous-dossiers de Various et Tourism.
========================= */

export interface StripItem<V> {
  value: V;
  label: string;
}

const props = defineProps<{
  items: StripItem<T>[];
  ariaLabel: string;
}>();

const model =
  defineModel<T | null>({ required: true });

/* null (All) en premier. */
const values =
  computed<(T | null)[]>(() => [null, ...props.items.map(item => item.value)]);

const position =
  computed(() => Math.max(0, values.value.indexOf(model.value)));

const line =
  ref<HTMLElement | null>(null);

function step(
  delta: number
) {
  const next =
    position.value + delta;

  if (next >= 0 && next < values.value.length) {
    model.value = values.value[next];
  }
}

/* Pastille choisie au centre de la ligne. */
async function reveal(
  smooth: boolean
) {
  await nextTick();

  line.value
    ?.querySelector<HTMLElement>(".chip.active")
    ?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "nearest", inline: "center" });
}

watch(model, () => void reveal(true));

onMounted(() => void reveal(false));
</script>

<template>
  <div
    class="strip"
    role="group"
    :aria-label="ariaLabel"
  >
    <button
      type="button"
      class="arrow"
      aria-label="Previous"
      :disabled="position === 0"
      @click="step(-1)"
    >
      ‹
    </button>

    <div
      ref="line"
      class="line"
    >
      <button
        type="button"
        class="chip"
        :class="{ active: model === null }"
        @click="model = null"
      >
        All
      </button>

      <button
        v-for="item in items"
        :key="item.value"
        type="button"
        class="chip"
        :class="{ active: model === item.value }"
        @click="model = item.value"
      >
        {{ item.label }}
      </button>
    </div>

    <button
      type="button"
      class="arrow"
      aria-label="Next"
      :disabled="position === values.length - 1"
      @click="step(1)"
    >
      ›
    </button>
  </div>
</template>

<style scoped>
.strip {
  display: flex;
  align-items: center;
  gap: 4px;

  margin-top: 8px;
}

.line {
  flex: 1;
  min-width: 0;

  display: flex;
  gap: 6px;

  overflow-x: auto;
  scrollbar-width: none;
  overscroll-behavior-x: contain;
}

.line::-webkit-scrollbar {
  display: none;
}

.arrow {
  flex: none;

  width: 32px;
  height: 32px;

  border: none;
  border-radius: 999px;

  background: transparent;
  color: var(--primary);

  font-size: 1.4rem;
  line-height: 1;

  cursor: pointer;
}

.arrow:disabled {
  color: var(--text-muted);
  opacity: 0.4;
}

.chip {
  flex: none;

  min-height: 32px;
  padding: 0 12px;

  border: 1px solid var(--border);
  border-radius: 999px;

  background: var(--surface);
  color: var(--text-soft);

  font-size: var(--font-size-sm);
  font-weight: 600;
  white-space: nowrap;

  cursor: pointer;
}

.chip.active {
  border-color: var(--primary);

  background: var(--primary);
  color: var(--surface);
}
</style>
