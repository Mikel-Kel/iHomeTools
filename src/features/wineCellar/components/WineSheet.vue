<script setup lang="ts">
import {
  computed,
  ref,
  watch,
} from "vue";

import SheetCloseButton from "@/core/components/SheetCloseButton.vue";

import { formatAmount } from "@/core/utils/amountFormat";

import {
  TASTING_NOTE_MAX_LENGTH,
  type Wine,
} from "@/features/wineCellar/contracts/wineCellar";

import WinePhoto from "@/features/wineCellar/components/WinePhoto.vue";

import {
  addTasting,
  changeStock,
  isWinePending,
  sendBlocked,
  wineRequest,
  wineRequestMessage,
} from "@/features/wineCellar/services/wineEvents";

import {
  formatWineDate,
  isPastDrinkBefore,
} from "@/features/wineCellar/wineFormat";

/* =========================
   Fiche d'un vin

   Panneau du bas de l'écran, comme la fiche de HomeTools
   (WineSheet.vue) : bouteilles et « drink before » (signalé
   quand l'année est passée), photo de l'étiquette, région,
   emplacement, prix, achat, garde, commentaires, puis les
   dégustations (plus récente d'abord, ordre du Mac).

   Gestes du cellier (wineEvents.ts, en ligne seulement) :
   − (bouteille ouverte) et + (bouteille achetée) à côté du
   stock, « Add tasting » (date du jour par défaut, jamais
   future ; « Bottle opened » coché d'avance s'il reste une
   bouteille). Message du Mac affiché tel quel ; boutons
   désactivés pendant une demande, hors ligne et pendant une
   maintenance (raison affichée).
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

const pending =
  computed(() => isWinePending(props.wine.id));

const requestMessage =
  computed(() => wineRequestMessage(props.wine.id));

/* Date locale de l'iPhone, AAAA-MM-JJ. */
function todayIso(): string {
  return new Date().toLocaleDateString("sv-SE");
}

const tastingDate =
  ref(todayIso());

const tastingNote =
  ref("");

const bottleOpened =
  ref(props.wine.quantity > 0);

/* Plus de bouteille : « Bottle opened » décoché et désactivé. */
watch(() => props.wine.quantity, quantity => {
  if (quantity === 0) {
    bottleOpened.value = false;
  }
});

const canAddTasting =
  computed(() =>
    !sendBlocked.value &&
    tastingNote.value.trim() !== "" &&
    /^\d{4}-\d{2}-\d{2}$/.test(tastingDate.value) &&
    tastingDate.value <= todayIso()
  );

function step(
  delta: 1 | -1
) {
  void changeStock({
    wineId: props.wine.id,
    delta,
    reason: delta < 0 ? "opened" : "purchase",
  });
}

async function saveTasting() {
  if (!canAddTasting.value) {
    return;
  }

  await addTasting({
    wineId: props.wine.id,
    tastingId: null,
    date: tastingDate.value,
    note: tastingNote.value.trim(),
    bottleOpened: bottleOpened.value && props.wine.quantity > 0,
  });

  if (wineRequest.value?.phase !== "error") {
    tastingNote.value = "";
    tastingDate.value = todayIso();
  }
}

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

              <span
                v-if="pending"
                class="pending"
              >Pending</span>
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
            <dd class="stock">
              <button
                type="button"
                class="step"
                aria-label="Bottle opened"
                :disabled="!!sendBlocked || wine.quantity === 0"
                @click="step(-1)"
              >
                −
              </button>

              <span
                class="strong"
                :class="{ consumed: wine.quantity === 0 }"
              >
                {{ wine.quantity }}
              </span>

              <button
                type="button"
                class="step"
                aria-label="Bottle purchased"
                :disabled="!!sendBlocked"
                @click="step(1)"
              >
                +
              </button>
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

        <p
          v-if="requestMessage"
          class="request"
          :class="requestMessage.tone"
          role="status"
        >
          {{ requestMessage.text }}
        </p>

        <p
          v-else-if="sendBlocked && !pending"
          class="request"
          role="status"
        >
          {{ sendBlocked }}
        </p>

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

        <form
          class="card tasting-form"
          @submit.prevent="saveTasting"
        >
          <h3>Add tasting</h3>

          <input
            v-model="tastingDate"
            type="date"
            aria-label="Date of the tasting"
            :max="todayIso()"
          >

          <textarea
            v-model="tastingNote"
            rows="3"
            placeholder="Note"
            aria-label="Tasting note"
            :maxlength="TASTING_NOTE_MAX_LENGTH"
          />

          <label class="check">
            <input
              v-model="bottleOpened"
              type="checkbox"
              :disabled="wine.quantity === 0"
            >
            Bottle opened
          </label>

          <button
            type="submit"
            class="button primary"
            :disabled="!canAddTasting"
          >
            Add tasting
          </button>
        </form>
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

.pending {
  margin-left: 6px;
  padding: 1px 8px;

  border-radius: 999px;

  background: var(--warning);
  color: var(--surface);

  font-size: var(--font-size-xs);
  font-weight: 600;
  vertical-align: middle;
}

.stock {
  display: flex;
  align-items: center;
  gap: 12px;
}

.step {
  width: 36px;
  height: 36px;

  border: 1px solid var(--border);
  border-radius: 999px;

  background: var(--surface);
  color: var(--primary);

  font-size: 1.3rem;
  line-height: 1;

  cursor: pointer;
}

.step:disabled {
  color: var(--text-muted);
  opacity: 0.5;
}

.request {
  margin: 0;
  padding: 10px 12px;

  border: 1px solid var(--border);
  border-radius: 12px;

  background: var(--surface);
  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.request.error {
  border-color: var(--negative);

  color: var(--negative);
}

.request.saved,
.request.done {
  color: var(--positive);
}

.tasting-form {
  display: flex;
  flex-direction: column;
  gap: 10px;

  padding: 12px 14px;
}

.tasting-form input[type="date"],
.tasting-form textarea {
  width: 100%;
}

.tasting-form textarea {
  resize: vertical;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
}

.check input {
  width: 20px;
  height: 20px;
  margin: 0;
}

.empty {
  margin: 0;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
}
</style>
