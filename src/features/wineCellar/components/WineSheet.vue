<script setup lang="ts">
import { computed } from "vue";

import SheetCloseButton from "@/core/components/SheetCloseButton.vue";

import { formatAmount } from "@/core/utils/amountFormat";

import type { Wine } from "@/features/wineCellar/contracts/wineCellar";

import WinePhoto from "@/features/wineCellar/components/WinePhoto.vue";

import {
  formatWineDate,
  isPastDrinkBefore,
} from "@/features/wineCellar/wineFormat";

/* =========================
   Fiche d'un vin (lecture)

   Panneau du bas de l'écran, comme la fiche de HomeTools
   (WineSheet.vue) : bouteilles et « drink before » (signalé
   quand l'année est passée), photo de l'étiquette, région,
   emplacement, prix, achat, garde, commentaires, puis les
   dégustations (plus récente d'abord, ordre du Mac).
========================= */

const props =
  defineProps<{
    wine: Wine;

    /* Taille autre que la bouteille de 75 cl, sinon null. */
    sizeLabel: string | null;
  }>();

const emit =
  defineEmits<{
    close: [];
  }>();

const subtitle =
  computed(() =>
    [props.wine.vintage, props.sizeLabel, props.wine.color, props.wine.winery]
      .filter(value => value !== null && value !== "")
      .join(" · ")
  );

const origin =
  computed(() =>
    [props.wine.region, props.wine.country]
      .filter((value): value is string => value !== null)
      .join(", ")
  );

/* Champs affichés, valeur vide = « — ». */
const fields =
  computed(() => [
    { label: "Region", value: origin.value },
    { label: "Location", value: props.wine.locationLabel ?? "" },
    { label: "Price", value: props.wine.priceChf === null ? "" : `CHF ${formatAmount(props.wine.priceChf)}` },
    { label: "Purchased", value: formatWineDate(props.wine.purchasedAt) },
    { label: "Hold until", value: props.wine.holdUntil?.toString() ?? "" },
  ]);
</script>

<template>
  <Teleport to="body">
    <div
      class="backdrop"
      @click.self="emit('close')"
    >
      <section
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wine-sheet-title"
      >
        <header class="sheet-header">
          <div class="heading">
            <h2 id="wine-sheet-title">
              <span
                v-if="wine.favorite"
                class="favorite"
                aria-label="Favorite"
              >★</span>
              {{ wine.name }}
            </h2>

            <p
              v-if="subtitle"
              class="subtitle"
            >
              {{ subtitle }}
            </p>
          </div>

          <SheetCloseButton
            class="close"
            @close="emit('close')"
          />
        </header>

        <dl class="card figures">
          <div>
            <dt>Bottles</dt>
            <dd
              class="strong"
              :class="{ consumed: wine.quantity === 0 }"
            >
              {{ wine.quantity }}
            </dd>
          </div>

          <div>
            <dt>Drink before</dt>
            <dd :class="{ late: isPastDrinkBefore(wine) }">
              {{ wine.drinkBefore ?? "—" }}
            </dd>
          </div>

          <div
            v-for="field in fields"
            :key="field.label"
          >
            <dt>{{ field.label }}</dt>
            <dd>{{ field.value || "—" }}</dd>
          </div>
        </dl>

        <WinePhoto
          :photo-key="wine.photo"
          size="sheet"
        />

        <template v-if="wine.comments">
          <h3>Comments</h3>
          <p class="card text">{{ wine.comments }}</p>
        </template>

        <h3>Tastings</h3>

        <ul
          v-if="wine.tastings.length"
          class="card tastings"
        >
          <li
            v-for="tasting in wine.tastings"
            :key="tasting.id"
          >
            <span class="tasting-date">{{ formatWineDate(tasting.date) }}</span>
            <span class="tasting-note">{{ tasting.note }}</span>
          </li>
        </ul>

        <p
          v-else
          class="empty"
        >
          No tasting yet.
        </p>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;

  display: flex;
  align-items: flex-end;

  background: rgba(0, 0, 0, 0.4);
}

.sheet {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;

  width: 100%;
  max-height: calc(100% - var(--safe-top) - var(--app-header-height));
  overflow-y: auto;
  overscroll-behavior: contain;

  padding: var(--gutter) var(--gutter) calc(var(--gutter) + var(--safe-bottom));

  border-radius: 18px 18px 0 0;

  background: var(--bg);
  box-shadow: var(--shadow-lg);
}

.sheet-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.heading {
  min-width: 0;
}

/* Icône alignée sur le titre, la zone touchable débordant sur la marge. */
.close {
  margin: -6px -6px 0 0;
}

.sheet-header h2 {
  margin: 0;

  font-size: var(--font-size-lg);
  overflow-wrap: anywhere;
}

.favorite {
  margin-right: 4px;

  color: var(--warning);
}

.subtitle {
  margin: 2px 0 0;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

h3 {
  margin: 0;

  font-size: var(--font-size-md);
}

.card {
  flex: none;

  margin: 0;

  border: 1px solid var(--border);
  border-radius: 14px;

  background: var(--surface);
}

.figures {
  display: grid;
  gap: 4px;

  padding: 12px 14px;
}

.figures div {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.figures dt {
  color: var(--text-soft);
}

.figures dd {
  margin: 0;

  text-align: right;
  overflow-wrap: anywhere;
}

.strong {
  font-weight: 700;
}

.consumed {
  color: var(--text-muted);
}

.late {
  color: var(--negative);
  font-weight: 600;
}

.text {
  padding: 12px 14px;

  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.tastings {
  padding: 0;

  list-style: none;
}

.tastings li {
  display: flex;
  flex-direction: column;
  gap: 2px;

  padding: 10px 14px;
}

.tastings li + li {
  border-top: 1px solid var(--border);
}

.tasting-date {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.tasting-note {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.empty {
  margin: 0;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
}
</style>
