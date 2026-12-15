<script setup lang="ts">
import {
  computed,
  ref,
} from "vue";

import { formatAmount } from "@/core/utils/amountFormat";

import MarketsPanel from "@/features/portfolio/components/MarketsPanel.vue";
import PortfolioPie from "@/features/portfolio/components/PortfolioPie.vue";
import PositionSheet from "@/features/portfolio/components/PositionSheet.vue";

import type {
  Position,
  SecurityTypeTotals,
} from "@/features/portfolio/contracts/portfolio";

import {
  formatChf,
  formatDay,
  formatPublished,
  formatRate,
  formatSignedChf,
  formatWeight,
  isLate,
  signClass,
} from "@/features/portfolio/portfolioFormat";

import {
  portfolio,
  portfolioError,
  portfolioLoading,
  portfolioMissing,
} from "@/features/portfolio/services/portfolioData";

/* =========================
   Module Portfolio (lecture seule)

   Répartition (PortfolioPie.vue), résumé (totaux du Mac),
   nombre d'avertissements seulement (détail dans HomeTools,
   choix de Michel), positions rangées
   sous un intertitre par type (sortOrder puis libellé, sous-
   total publié par le Mac s'il existe ; titres sans type
   connu à la fin, sous « Other »), dans l'ordre du Mac à
   l'intérieur d'un type, liquidités et positions soldées.
   Toucher une position : son détail (PositionSheet.vue).
   Aucun total calculé par l'iPhone. Pastille Markets :
   marchés et changes du résumé de HomeTools
   (MarketsPanel.vue) ; choix jamais gardé.
========================= */

type PortfolioView =
  | "portfolio"
  | "markets";

const viewOptions: { value: PortfolioView; label: string }[] = [
  { value: "portfolio", label: "Portfolio" },
  { value: "markets", label: "Markets" },
];

const view =
  ref<PortfolioView>("portfolio");

/* Titre touché dans Markets : détail de sa position. */
function openPosition(
  securityId: number
) {
  selected.value =
    portfolio.value?.positions.find(position => position.securityId === securityId) ?? null;
}

interface PositionGroup {
  key: string;
  title: string;
  totals: SecurityTypeTotals | null;
  positions: Position[];
}

const selected =
  ref<Position | null>(null);

function securityLabel(
  securityId: number | null
): string {
  return (
    portfolio.value?.securities.find(security => security.securityId === securityId)?.label ??
    `Security ${securityId ?? "?"}`
  );
}

function securityCurrency(
  securityId: number
): string {
  return portfolio.value?.securities.find(security => security.securityId === securityId)?.currency ?? "";
}

const groups =
  computed<PositionGroup[]>(() => {
    const data =
      portfolio.value;

    if (!data) {
      return [];
    }

    const typeOf =
      (position: Position) =>
        data.securities.find(security => security.securityId === position.securityId)?.securityTypeId ?? null;

    const types =
      [...data.securityTypes].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));

    const result: PositionGroup[] =
      types
        .map(type => ({
          key: String(type.securityTypeId),
          title: type.label,
          totals: type.totals,
          positions: data.positions.filter(position => typeOf(position) === type.securityTypeId),
        }))
        .filter(group => group.positions.length > 0);

    const known =
      new Set(types.map(type => type.securityTypeId));

    const others =
      data.positions.filter(position => {
        const type =
          typeOf(position);

        return type === null || !known.has(type);
      });

    if (others.length) {
      result.push({ key: "other", title: "Other", totals: null, positions: others });
    }

    return result;
  });

/* Au moins une valeur positive à répartir. */
const slicesShown =
  computed(() =>
    portfolio.value !== null &&
    [...portfolio.value.positions, ...portfolio.value.cash].some(item => item.valueChf > 0)
  );

const empty =
  computed(() =>
    portfolio.value !== null &&
    portfolio.value.positions.length === 0 &&
    portfolio.value.cash.length === 0 &&
    portfolio.value.closedPositions.length === 0
  );

/* Cours, devise et date du cours. */
function priceText(
  position: Position
): string {
  return `${formatRate(position.price)} ${securityCurrency(position.securityId)} · ${formatDay(position.priceDate)}`;
}
</script>

<template>
  <main class="portfolio">
    <div
      class="chips"
      role="group"
      aria-label="View"
    >
      <button
        v-for="option in viewOptions"
        :key="option.value"
        type="button"
        class="chip"
        :class="{ active: view === option.value }"
        :aria-pressed="view === option.value"
        @click="view = option.value"
      >
        {{ option.label }}
      </button>
    </div>

    <MarketsPanel
      v-if="view === 'markets'"
      @open-position="openPosition"
    />

    <p
      v-else-if="!portfolio && portfolioLoading"
      class="state"
    >
      Loading…
    </p>

    <p
      v-else-if="!portfolio && portfolioMissing"
      class="state"
    >
      The portfolio is not published yet.
    </p>

    <p
      v-else-if="!portfolio"
      class="state"
    >
      {{ portfolioError || "The portfolio is not available on this iPhone yet." }}
    </p>

    <template v-else>
      <p
        v-if="portfolioError"
        class="note error"
        role="status"
      >
        Not refreshed: {{ portfolioError }}
      </p>

      <section
        v-if="slicesShown"
        class="card pie-card"
      >
        <PortfolioPie :portfolio="portfolio" />
      </section>

      <section class="card summary">
        <!-- Valeur totale déjà au centre de l'anneau ; ici seulement sans anneau. -->
        <template v-if="!slicesShown">
          <p class="summary-label">
            Total value
          </p>

          <p class="summary-value">
            CHF {{ formatChf(portfolio.totals.valueChf) }}
          </p>
        </template>

        <dl class="figures">
          <div>
            <dt>Securities</dt>
            <dd>{{ formatChf(portfolio.totals.securitiesChf) }}</dd>
          </div>

          <div>
            <dt>Cash</dt>
            <dd>{{ formatChf(portfolio.totals.cashChf) }}</dd>
          </div>

          <div>
            <dt>Unrealized P&amp;L</dt>
            <dd :class="signClass(portfolio.totals.unrealizedChf)">
              {{ formatSignedChf(portfolio.totals.unrealizedChf) }}
            </dd>
          </div>

          <div class="sub">
            <dt>Price effect</dt>
            <dd :class="signClass(portfolio.totals.priceEffectChf)">
              {{ formatSignedChf(portfolio.totals.priceEffectChf) }}
            </dd>
          </div>

          <div class="sub">
            <dt>FX effect</dt>
            <dd :class="signClass(portfolio.totals.fxEffectChf)">
              {{ formatSignedChf(portfolio.totals.fxEffectChf) }}
            </dd>
          </div>

          <div>
            <dt>Realized</dt>
            <dd :class="signClass(portfolio.totals.realizedChf)">
              {{ formatSignedChf(portfolio.totals.realizedChf) }}
            </dd>
          </div>

          <div>
            <dt>Income</dt>
            <dd>{{ formatChf(portfolio.totals.incomeChf) }}</dd>
          </div>

          <div>
            <dt>Fees</dt>
            <dd>{{ formatChf(portfolio.totals.feesChf) }}</dd>
          </div>
        </dl>

        <p class="published">
          Published {{ formatPublished(portfolio.generatedAt) }}
        </p>
      </section>

      <p
        v-if="portfolio.warnings.length"
        class="note"
      >
        See warnings on iPad or Mac.
      </p>

      <p
        v-if="empty"
        class="state"
      >
        No positions yet.
      </p>

      <template v-if="groups.length">
        <h2>Positions</h2>

        <ul class="card list">
          <li
            v-for="group in groups"
            :key="group.key"
            class="group"
          >
            <div class="group-title">
              <span class="heading-pill">{{ group.title }}</span>

              <span
                v-if="group.totals"
                class="group-totals"
              >
                {{ formatChf(group.totals.valueChf) }} · {{ formatWeight(group.totals.weight) }}
              </span>
            </div>

            <ul class="rows">
              <li
                v-for="position in group.positions"
                :key="position.securityId"
              >
                <button
                  type="button"
                  class="row"
                  @click="selected = position"
                >
                  <span class="row-main">
                    <span class="row-label">{{ securityLabel(position.securityId) }}</span>

                    <span class="row-value">{{ formatChf(position.valueChf) }}</span>
                  </span>

                  <span class="row-meta">
                    <span>
                      {{ formatWeight(position.weight) }}
                      ·
                      <span :class="signClass(position.unrealizedChf)">{{ formatSignedChf(position.unrealizedChf) }}</span>
                    </span>

                    <span
                      v-if="isLate(position.priceDate, portfolio.generatedAt)"
                      class="late"
                    >
                      {{ priceText(position) }} · late
                    </span>

                    <span v-else>
                      {{ priceText(position) }}
                    </span>
                  </span>
                </button>
              </li>
            </ul>
          </li>
        </ul>
      </template>

      <template v-if="portfolio.cash.length">
        <h2>Cash</h2>

        <ul class="card list rows">
          <li
            v-for="line in portfolio.cash"
            :key="`${line.partyId}-${line.currency}`"
            class="row static"
          >
            <span class="row-main">
              <span class="row-label">{{ line.partyName }}</span>

              <span
                class="row-value"
                :class="{ loss: line.valueChf < 0 }"
              >
                {{ formatChf(line.valueChf) }}
              </span>
            </span>

            <span class="row-meta">
              <span>{{ line.currency }} {{ formatAmount(line.amount) }}</span>

              <span>{{ formatWeight(line.weight) }}</span>
            </span>
          </li>
        </ul>
      </template>

      <template v-if="portfolio.closedPositions.length">
        <h2>Closed positions</h2>

        <ul class="card list rows">
          <li
            v-for="closed in portfolio.closedPositions"
            :key="closed.securityId"
            class="row static"
          >
            <span class="row-main">
              <span class="row-label">{{ securityLabel(closed.securityId) }}</span>

              <span
                class="row-value"
                :class="signClass(closed.realizedChf)"
              >
                {{ formatSignedChf(closed.realizedChf) }}
              </span>
            </span>

            <span class="row-meta">
              <span>Realized</span>

              <span>Income {{ formatChf(closed.incomeChf) }}</span>
            </span>
          </li>
        </ul>
      </template>
    </template>

    <PositionSheet
      v-if="selected && portfolio"
      :position="selected"
      :portfolio="portfolio"
      @close="selected = null"
    />
  </main>
</template>

<style scoped>
.portfolio {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;
  gap: 12px;

  overflow-y: auto;
  overscroll-behavior: contain;

  padding: var(--gutter) var(--gutter) calc(var(--gutter) + var(--safe-bottom));
}

h2 {
  margin: 8px 0 0;

  font-size: var(--font-size-lg);
}

.state {
  margin: 0;
  padding: 2rem 0;

  color: var(--text-soft);
  text-align: center;
}

.chips {
  flex: none;

  display: flex;
  gap: 6px;
}

.chip {
  min-height: 32px;
  padding: 0 14px;

  border: 1px solid var(--border);
  border-radius: 999px;

  background: var(--surface);
  color: var(--text-soft);

  font-size: var(--font-size-sm);
  font-weight: 600;

  cursor: pointer;
}

.chip.active {
  border-color: var(--primary);

  background: var(--primary);
  color: var(--surface);
}

.card {
  flex: none;

  border: 1px solid var(--border);
  border-radius: 14px;

  background: var(--surface);
}

.pie-card {
  padding: 12px;
}

.summary {
  padding: 14px 16px;
}

.summary-label,
.summary-value,
.published {
  margin: 0;
}

.summary-label {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.summary-value {
  font-size: 1.8rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.figures {
  display: grid;
  gap: 4px;

  margin: 0;
}

.summary-value + .figures {
  margin-top: 12px;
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

  font-variant-numeric: tabular-nums;
}

.figures .sub dt {
  padding-left: 1rem;

  font-size: var(--font-size-sm);
}

.figures .sub dd {
  font-size: var(--font-size-sm);
}

.published {
  margin-top: 10px;

  color: var(--text-muted);
  font-size: var(--font-size-xs);
}

.note {
  flex: none;

  margin: 0;
  padding: 10px 12px;

  border: 1px solid var(--warning);
  border-radius: 12px;

  background: var(--surface);
  color: var(--warning);
  font-size: var(--font-size-sm);
}

.note.error {
  border-color: var(--negative);
  color: var(--negative);
}

/* flex: none : la liste garde sa hauteur et c'est l'écran qui défile. */
.list {
  margin: 0;
  padding: 0;

  list-style: none;

  overflow: hidden;
}

.rows {
  margin: 0;
  padding: 0;

  list-style: none;
}

.group + .group {
  border-top: 1px solid var(--border);
}

.group-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;

  padding: 10px 14px 6px;
}

/* Intertitre en pastille, comme dans Expenses. */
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

.group-totals {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
}

.row {
  display: flex;
  flex-direction: column;
  gap: 2px;

  width: 100%;
  padding: 10px 14px;

  border: none;
  border-top: 1px solid var(--border);

  background: transparent;
  color: var(--text);

  font: inherit;
  text-align: left;
}

.rows > li:first-child > .row,
.rows > .row:first-child {
  border-top: none;
}

.group .rows > li:first-child > .row {
  border-top: 1px solid var(--border);
}

button.row {
  cursor: pointer;
}

button.row:active {
  background: var(--primary-soft);
}

.row-main,
.row-meta {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

.row-label {
  min-width: 0;

  font-weight: 600;
  overflow-wrap: anywhere;
}

.row-value {
  flex: none;

  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.row-meta {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
}

.gain {
  color: var(--positive);
}

.loss {
  color: var(--negative);
}

.late {
  color: var(--warning);
}
</style>
