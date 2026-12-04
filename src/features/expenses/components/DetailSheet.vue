<script setup lang="ts">
import {
  computed,
  onMounted,
  ref,
  watch,
} from "vue";

import type { DetailLine } from "@/features/expenses/contracts/details";

import { mobileData } from "@/features/expenses/services/mobileData";

import {
  detailsError,
  detailsLoading,
  detailsMissing,
  loadMobileDetails,
  mobileDetails,
} from "@/features/expenses/services/mobileDetails";

import { formatAmount } from "@/core/utils/amountFormat";

import {
  dayText,
  groupByDay,
  groupByMonth,
  weekdayDate,
} from "@/core/utils/dayGroups";

import SheetCloseButton from "@/core/components/SheetCloseButton.vue";

/* =========================
   Détail d'une sous-catégorie (Follow-up)

   Panneau du bas de l'écran, ouvert par un toucher sur une
   ligne de BudgetView.vue : lignes de mobile/details.json
   (contrat § 5.1) de la sous-catégorie dont le mois est dans
   la période montrée (mois montré, ou mois de l'année
   civile en cours), dans l'ordre du Mac (plus récentes
   d'abord). Aucun total : le montant de la ligne de
   Follow-up en est la somme.

   Texte : commentaire, sinon texte de la banque, et montant ;
   en dessous, date suivie du commerçant s'il est différent.
   Non confirmé : marque « Unconfirmed ». Fond alterné d'une
   ligne à l'autre dans chaque intertitre.

   Intertitres : Month, par jour (Today, Yesterday, Last week,
   puis « Mon 17.11 ») ; Year to date et Year, par mois de
   référence (« November »), jour sur chaque ligne.
   Pastilles All et « Unconfirmed · n » (nombre de lignes,
   pas de montant), seulement s'il y a des lignes non
   confirmées ; jamais gardé, All à chaque ouverture.
   Relu à l'ouverture et quand mobile.json change pendant que
   le panneau est ouvert (mobileDetails.ts).
========================= */

const props =
  defineProps<{
    subCategoryId: number;
    label: string;
    category: string;

    /* Période montrée, déjà mise en forme (« November 2026 », « Year to date 2026 »). */
    period: string;

    /* Mois de la période (AAAA-MM). */
    months: string[];
  }>();

const emit =
  defineEmits<{
    close: [];
  }>();

const lines =
  computed<DetailLine[]>(() =>
    (mobileDetails.value?.lines ?? [])
      .filter(line => line.subCategoryId === props.subCategoryId && props.months.includes(line.month))
  );

/* Jour de l'iPhone à l'ouverture du panneau. */
const today =
  dayText(new Date());

const unconfirmedCount =
  computed(() =>
    lines.value.filter(line => line.kind === "pending").length
  );

const chosenUnconfirmed =
  ref(false);

/* Filtre devenu vide (lignes confirmées entre-temps) : retour à All. */
const onlyUnconfirmed =
  computed(() =>
    chosenUnconfirmed.value && unconfirmedCount.value > 0
  );

const shownLines =
  computed(() =>
    onlyUnconfirmed.value
      ? lines.value.filter(line => line.kind === "pending")
      : lines.value
  );

/* Un seul mois : par jour ; plusieurs : par mois de référence. */
const groups =
  computed(() =>
    props.months.length === 1
      ? groupByDay(shownLines.value, line => line.date, today)
      : groupByMonth(shownLines.value, line => line.month, today)
  );

/* Copie plus ancienne que les montants affichés (lecture échouée, hors ligne). */
const stale =
  computed(() =>
    mobileDetails.value !== null &&
    mobileDetails.value.generatedAt !== mobileData.value?.generatedAt &&
    !detailsLoading.value
  );

function mainText(
  line: DetailLine
): string {
  return line.comment ?? line.bankText ?? line.partyLabel ?? "No text";
}

/* Jour (si l'intertitre en couvre plusieurs) et commerçant, séparés par « · ». */
function metaText(
  line: DetailLine,
  dated: boolean
): string {
  return [
    dated ? weekdayDate(line.date) : "",
    merchantText(line),
  ]
    .filter(part => part !== "")
    .join(" · ");
}

function merchantText(
  line: DetailLine
): string {
  return line.partyLabel && line.partyLabel !== mainText(line)
    ? line.partyLabel
    : "";
}

onMounted(() => {
  void loadMobileDetails();
});

watch(
  () => mobileData.value?.generatedAt,

  () => {
    void loadMobileDetails();
  }
);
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
        aria-labelledby="detail-sheet-title"
      >
        <header class="sheet-header">
          <div class="heading">
            <h2 id="detail-sheet-title">
              {{ label }}
            </h2>

            <p class="subtitle">
              {{ category }} · {{ period }}
            </p>
          </div>

          <SheetCloseButton
            class="close"
            @close="emit('close')"
          />
        </header>

        <p
          v-if="detailsError"
          class="note"
        >
          Details not read: {{ detailsError }}
        </p>

        <p
          v-else-if="stale"
          class="note"
        >
          These details may be older than the figures shown.
        </p>

        <div
          v-if="unconfirmedCount > 0"
          class="filters"
          role="group"
          aria-label="Filter"
        >
          <button
            type="button"
            class="chip"
            :class="{ active: !onlyUnconfirmed }"
            :aria-pressed="!onlyUnconfirmed"
            @click="chosenUnconfirmed = false"
          >
            All
          </button>

          <button
            type="button"
            class="chip unconfirmed-chip"
            :class="{ active: onlyUnconfirmed }"
            :aria-pressed="onlyUnconfirmed"
            @click="chosenUnconfirmed = true"
          >
            Unconfirmed · {{ unconfirmedCount }}
          </button>
        </div>

        <p
          v-if="!mobileDetails && detailsLoading"
          class="state"
        >
          Loading…
        </p>

        <p
          v-else-if="!mobileDetails && detailsMissing"
          class="state"
        >
          No details published by the server yet.
        </p>

        <p
          v-else-if="!mobileDetails"
          class="state"
        >
          No details on this iPhone yet: connect to the home services.
        </p>

        <p
          v-else-if="!lines.length"
          class="state"
        >
          Nothing for this period.
        </p>

        <ul
          v-else-if="lines.length"
          class="lines"
        >
          <li
            v-for="group in groups"
            :key="group.key"
            class="group"
          >
            <p class="group-title">
              <span class="heading-pill">{{ group.title }}</span>
            </p>

            <ul class="group-lines">
              <li
                v-for="(line, index) in group.items"
                :key="line.expenseId ?? `${line.date}-${index}`"
                class="line"
              >
                <div class="line-main">
                  <span class="line-text">{{ mainText(line) }}</span>

                  <span class="line-amount">
                    {{ formatAmount(line.amount) }}
                  </span>
                </div>

                <div
                  v-if="metaText(line, group.dated) || line.kind === 'pending'"
                  class="line-sub"
                >
                  <span class="line-meta">
                    {{ metaText(line, group.dated) }}
                  </span>

                  <span
                    v-if="line.kind === 'pending'"
                    class="unconfirmed"
                  >
                    Unconfirmed
                  </span>
                </div>
              </li>
            </ul>
          </li>
        </ul>

        <p class="footnote">
          In CHF, most recent first.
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

.subtitle {
  margin: 2px 0 0;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.note {
  margin: 0;
  padding: 10px 12px;

  border: 1px solid var(--border);
  border-radius: 12px;

  background: var(--surface);
  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.state {
  margin: 0.5rem 0;

  color: var(--text-soft);
  text-align: center;
}

/* flex: none : avec overflow hidden (coins arrondis), la liste rétrécirait à la hauteur du panneau au lieu de le faire défiler. */
.lines {
  flex: none;

  margin: 0;
  padding: 0;

  border: 1px solid var(--border);
  border-radius: 14px;

  background: var(--surface);

  list-style: none;

  overflow: hidden;
}

.group + .group {
  border-top: 1px solid var(--border);
}

.group-title {
  margin: 0;
  padding: 10px 14px 6px;
}

/* Intertitre en pastille, distinct des lignes. */
.heading-pill {
  display: inline-block;
  padding: 2px 10px;

  border: 1px solid color-mix(in srgb, var(--primary) 35%, transparent);
  border-radius: 999px;

  background: var(--primary-soft);
  color: var(--primary);

  font-size: var(--font-size-sm);
  font-weight: 700;
}

.group-lines {
  margin: 0;
  padding: 0;

  list-style: none;
}

.line {
  display: flex;
  flex-direction: column;
  gap: 1px;

  padding: 7px 14px;
}

.line:nth-child(even) {
  background: var(--primary-soft);
}

/* Pastilles de filtre. */
.filters {
  display: flex;
  gap: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;

  min-height: 36px;
  padding: 0 14px;

  border: 1px solid var(--border);
  border-radius: 18px;

  background: var(--surface);
  color: var(--text);

  font: inherit;
  font-size: var(--font-size-sm);
  font-weight: 600;
  white-space: nowrap;

  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.chip.unconfirmed-chip {
  color: var(--warning);
}

.chip.active {
  border-color: var(--primary);

  background: var(--primary);
  color: var(--btn-primary-text);
}

.line-main,
.line-sub {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.line-text {
  min-width: 0;

  overflow-wrap: anywhere;
}

.line-meta {
  min-width: 0;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.line-amount {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
}

.unconfirmed {
  color: var(--warning);
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.footnote {
  margin: 0;

  color: var(--text-muted);
  font-size: var(--font-size-xs);
  text-align: center;
}
</style>
