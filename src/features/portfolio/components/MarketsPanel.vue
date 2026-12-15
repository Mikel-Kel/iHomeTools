<script setup lang="ts">
import { computed } from "vue";

import { formatAmount } from "@/core/utils/amountFormat";

import { formatDay } from "@/features/portfolio/portfolioFormat";

import { portfolio } from "@/features/portfolio/services/portfolioData";

import {
  marketSummary,
  marketSummaryError,
  marketSummaryMissing,
} from "@/features/portfolio/services/marketSummary";

/* =========================
   Marchés et changes

   Sections Markets, FX Rates et Securities de l'accueil de
   HomeTools (settings/homeSummary.json), mêmes colonnes et
   mêmes formats : clôture d'un indice en entier, d'un titre
   à 2 décimales (description et devise en dessous), taux à
   4 décimales, Δ D à 2 décimales, YTD et 1 Y à 1 décimale
   (pour cent publiés par le Mac). « As of » : date la plus
   récente des trois sections. Toucher un titre détenu : sa
   position (comme le lien de HomeTools vers Portfolio).
========================= */

const emit =
  defineEmits<{
    openPosition: [securityId: number];
  }>();

interface MarketRow {
  key: string;
  code: string;
  detail: string;
  value: string;
  change: number | null;
  ytd: number | null;
  y1: number | null;
  /* Titre détenu dans le portefeuille : ligne touchable. */
  securityId: number | null;
}

const indices =
  computed<MarketRow[]>(() =>
    (marketSummary.value?.indices ?? []).map(index => ({
      key: `index-${index.id}`,
      code: index.code,
      detail: "",
      value: formatAmount(index.value, 0),
      change: index.change,
      ytd: index.ytd,
      y1: index.y1,
      securityId: null,
    }))
  );

const rates =
  computed<MarketRow[]>(() =>
    (marketSummary.value?.fx ?? []).map(rate => ({
      key: `fx-${rate.id}`,
      code: rate.code,
      detail: "",
      value: rate.rate.toFixed(4),
      change: rate.change,
      ytd: rate.ytd,
      y1: rate.y1,
      securityId: null,
    }))
  );

/* Position ouverte du titre (par l'ISIN), sinon null. */
function heldSecurityId(
  isin: string | null
): number | null {
  const data =
    portfolio.value;

  if (!data || !isin) {
    return null;
  }

  const security =
    data.securities.find(item => item.isin === isin);

  return security && data.positions.some(position => position.securityId === security.securityId)
    ? security.securityId
    : null;
}

const securities =
  computed<MarketRow[]>(() =>
    (marketSummary.value?.securities ?? []).map(security => ({
      key: `security-${security.id}`,
      code: security.code,
      detail: [security.description, security.currency]
        .filter(part => part && part !== security.code)
        .join(" · "),
      value: formatAmount(security.value, 2),
      change: security.change,
      ytd: security.ytd,
      y1: security.y1,
      securityId: heldSecurityId(security.isin),
    }))
  );

const sections =
  computed(() =>
    [
      { title: "Markets", valueTitle: "Closing", rows: indices.value },
      { title: "FX Rates", valueTitle: "Rate", rows: rates.value },
      { title: "Securities", valueTitle: "Closing", rows: securities.value },
    ].filter(section => section.rows.length > 0)
  );

/* Les dates ISO se trient telles quelles. */
const asOf =
  computed(() =>
    [
      ...(marketSummary.value?.indices ?? []),
      ...(marketSummary.value?.fx ?? []),
      ...(marketSummary.value?.securities ?? []),
    ]
      .map(item => item.asOf)
      .filter((day): day is string => day !== null)
      .sort()
      .at(-1) ?? null
  );

/* +1.23% / −0.4% ; « – » sans valeur. */
function formatPercent(
  value: number | null,
  decimals: number
): string {
  if (value === null) {
    return "–";
  }

  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(decimals)}%`;
}

/* Comme HomeTools : zéro compté en hausse. */
function performanceClass(
  value: number | null
): string {
  if (value === null) {
    return "";
  }

  return value >= 0 ? "gain" : "loss";
}
</script>

<template>
  <p
    v-if="marketSummaryError && marketSummary"
    class="note error"
    role="status"
  >
    Not refreshed: {{ marketSummaryError }}
  </p>

  <p
    v-if="!marketSummary && marketSummaryError"
    class="state"
  >
    {{ marketSummaryError }}
  </p>

  <p
    v-else-if="!marketSummary && marketSummaryMissing"
    class="state"
  >
    Markets are not published yet.
  </p>

  <p
    v-else-if="!marketSummary"
    class="state"
  >
    Markets are not available on this iPhone yet.
  </p>

  <p
    v-else-if="!sections.length"
    class="state"
  >
    No market data.
  </p>

  <template v-else>
    <section
      v-for="section in sections"
      :key="section.title"
      class="card markets"
    >
      <div class="grid header">
        <span class="code">{{ section.title }}</span>
        <span>{{ section.valueTitle }}</span>
        <span>Δ D</span>
        <span>YTD</span>
        <span>1 Y</span>
      </div>

      <component
        :is="row.securityId === null ? 'div' : 'button'"
        v-for="row in section.rows"
        :key="row.key"
        :type="row.securityId === null ? undefined : 'button'"
        class="grid row"
        :class="{ link: row.securityId !== null }"
        @click="row.securityId !== null && emit('openPosition', row.securityId)"
      >
        <span class="code">
          {{ row.code }}

          <span
            v-if="row.detail"
            class="detail"
          >
            {{ row.detail }}
          </span>
        </span>
        <span>{{ row.value }}</span>
        <span :class="performanceClass(row.change)">{{ formatPercent(row.change, 2) }}</span>
        <span :class="performanceClass(row.ytd)">{{ formatPercent(row.ytd, 1) }}</span>
        <span :class="performanceClass(row.y1)">{{ formatPercent(row.y1, 1) }}</span>
      </component>
    </section>

    <p
      v-if="asOf"
      class="as-of"
    >
      As of {{ formatDay(asOf) }}
    </p>
  </template>
</template>

<style scoped>
.state {
  margin: 0;
  padding: 2rem 0;

  color: var(--text-soft);
  text-align: center;
}

.note {
  flex: none;

  margin: 0;
  padding: 10px 12px;

  border: 1px solid var(--negative);
  border-radius: 12px;

  background: var(--surface);
  color: var(--negative);
  font-size: var(--font-size-sm);
}

.card {
  flex: none;

  border: 1px solid var(--border);
  border-radius: 14px;

  background: var(--surface);
}

.markets {
  padding: 6px 0;
}

/* Code, valeur, puis trois pour cent alignés à droite. */
.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 4.2rem 3.8rem 3.8rem;
  gap: 0.5rem;
  align-items: baseline;

  padding: 6px 14px;

  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
}

.grid > span {
  text-align: right;
  white-space: nowrap;
}

.grid > .code {
  min-width: 0;

  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
}

.header {
  color: var(--text-soft);
  font-size: var(--font-size-xs);
  font-weight: 600;
}

.header > .code {
  color: var(--text);
  font-size: var(--font-size-sm);
  font-weight: 700;
}

.row {
  border-top: 1px solid var(--border);
}

.row > .code {
  font-weight: 600;
}

/* Description et devise d'un titre, sous son code. */
.detail {
  display: block;

  overflow: hidden;

  color: var(--text-soft);
  font-size: var(--font-size-xs);
  font-weight: 400;
  text-overflow: ellipsis;
}

button.row {
  width: 100%;

  border-right: none;
  border-bottom: none;
  border-left: none;

  background: transparent;
  color: var(--text);

  font: inherit;
  font-size: var(--font-size-sm);
  text-align: left;

  cursor: pointer;
}

button.row:active {
  background: var(--primary-soft);
}

.gain {
  color: var(--positive);
}

.loss {
  color: var(--negative);
}

.as-of {
  margin: 0;

  color: var(--text-muted);
  font-size: var(--font-size-xs);
  text-align: center;
}
</style>
