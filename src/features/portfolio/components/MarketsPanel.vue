<script setup lang="ts">
import { computed } from "vue";

import { formatAmount } from "@/core/utils/amountFormat";

import { formatDay } from "@/features/portfolio/portfolioFormat";

import {
  marketSummary,
  marketSummaryError,
  marketSummaryMissing,
} from "@/features/portfolio/services/marketSummary";

/* =========================
   Marchés et changes

   Sections Markets et FX Rates de l'accueil de HomeTools
   (settings/homeSummary.json), mêmes colonnes et mêmes
   formats : clôture en entier, taux à 4 décimales, Δ D à
   2 décimales, YTD et 1 Y à 1 décimale (pour cent publiés
   par le Mac). « As of » : date la plus récente des deux
   sections.
========================= */

interface MarketRow {
  key: string;
  code: string;
  value: string;
  change: number | null;
  ytd: number | null;
  y1: number | null;
}

const indices =
  computed<MarketRow[]>(() =>
    (marketSummary.value?.indices ?? []).map(index => ({
      key: `index-${index.id}`,
      code: index.code,
      value: formatAmount(index.value, 0),
      change: index.change,
      ytd: index.ytd,
      y1: index.y1,
    }))
  );

const rates =
  computed<MarketRow[]>(() =>
    (marketSummary.value?.fx ?? []).map(rate => ({
      key: `fx-${rate.id}`,
      code: rate.code,
      value: rate.rate.toFixed(4),
      change: rate.change,
      ytd: rate.ytd,
      y1: rate.y1,
    }))
  );

const sections =
  computed(() =>
    [
      { title: "Markets", valueTitle: "Closing", rows: indices.value },
      { title: "FX Rates", valueTitle: "Rate", rows: rates.value },
    ].filter(section => section.rows.length > 0)
  );

/* Les dates ISO se trient telles quelles. */
const asOf =
  computed(() =>
    [
      ...(marketSummary.value?.indices ?? []),
      ...(marketSummary.value?.fx ?? []),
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

      <div
        v-for="row in section.rows"
        :key="row.key"
        class="grid row"
      >
        <span class="code">{{ row.code }}</span>
        <span>{{ row.value }}</span>
        <span :class="performanceClass(row.change)">{{ formatPercent(row.change, 2) }}</span>
        <span :class="performanceClass(row.ytd)">{{ formatPercent(row.ytd, 1) }}</span>
        <span :class="performanceClass(row.y1)">{{ formatPercent(row.y1, 1) }}</span>
      </div>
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
