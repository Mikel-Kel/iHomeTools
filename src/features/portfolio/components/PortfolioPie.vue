<script setup lang="ts">
import {
  computed,
  ref,
} from "vue";

import type { Portfolio } from "@/features/portfolio/contracts/portfolio";

import {
  formatChf,
  formatWeight,
} from "@/features/portfolio/portfolioFormat";

/* =========================
   Répartition du portefeuille

   Anneau des valeurs en CHF publiées par le Mac, comme la
   page Portfolio de HomeTools : les liquidités d'abord (une
   tranche par ligne, en gris), puis une tranche par position,
   dans l'ordre des types de titres (sortOrder puis libellé,
   titres sans type à la fin), par valeur décroissante dans un
   même type. Pas de regroupement « Other » : l'iPhone
   n'additionne aucun montant, chaque part est le poids
   publié. Couleurs des séries du thème, attribuées par titre
   (ordre des identifiants) pour qu'une tranche garde sa
   couleur ; au-delà de six titres, elles reprennent.
   Valeur négative (liquidités) : pas de tranche, ligne de
   légende seule.

   Toucher une tranche ou une ligne de la légende : sa part
   et sa valeur au centre (sinon la valeur totale) ; toucher
   encore : retour au total.
========================= */

const SERIES_COLORS = [
  "var(--chart-series-1)",
  "var(--chart-series-2)",
  "var(--chart-series-3)",
  "var(--chart-series-4)",
  "var(--chart-series-5)",
  "var(--chart-series-6)",
];

const CASH_COLOR = "var(--text-muted)";

const RADIUS = 70;
const INNER_RADIUS = 48;
const CENTER = 80;

interface PieItem {
  key: string;
  label: string;
  valueChf: number;
  weight: number;
  color: string;
}

interface PieSlice extends PieItem {
  path: string;
  full: boolean;
}

const props =
  defineProps<{
    portfolio: Portfolio;
  }>();

const activeKey =
  ref<string | null>(null);

const items =
  computed<PieItem[]>(() => {
    const data =
      props.portfolio;

    const types =
      [...data.securityTypes].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));

    const security =
      (securityId: number) => data.securities.find(item => item.securityId === securityId);

    const typeRank =
      (securityId: number) => {
        const rank =
          types.findIndex(type => type.securityTypeId === security(securityId)?.securityTypeId);

        return rank < 0 ? types.length : rank;
      };

    const positions =
      [...data.positions].sort(
        (a, b) => typeRank(a.securityId) - typeRank(b.securityId) || b.valueChf - a.valueChf
      );

    const colorOrder =
      positions
        .map(position => position.securityId)
        .sort((a, b) => a - b);

    return [
      ...data.cash.map(line => ({
        key: `C${line.partyId}-${line.currency}`,
        label: data.cash.length > 1 ? `Cash ${line.currency} · ${line.partyName}` : "Cash",
        valueChf: line.valueChf,
        weight: line.weight,
        color: CASH_COLOR,
      })),
      ...positions.map(position => ({
        key: `S${position.securityId}`,
        label: security(position.securityId)?.label ?? `Security ${position.securityId}`,
        valueChf: position.valueChf,
        weight: position.weight,
        color: SERIES_COLORS[colorOrder.indexOf(position.securityId) % SERIES_COLORS.length],
      })),
    ];
  });

function point(
  angle: number,
  radius: number
): string {
  const x =
    CENTER + radius * Math.sin(angle);

  const y =
    CENTER - radius * Math.cos(angle);

  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

/* Angles en proportion des poids publiés ; tranches positives seulement. */
const slices =
  computed<PieSlice[]>(() => {
    const positive =
      items.value.filter(item => item.valueChf > 0 && item.weight > 0);

    const scale =
      positive.reduce((sum, item) => sum + item.weight, 0);

    if (scale <= 0) {
      return [];
    }

    let start = 0;

    return positive.map(item => {
      const end =
        start + (item.weight / scale) * 2 * Math.PI;

      const large =
        end - start > Math.PI ? 1 : 0;

      const path = [
        `M ${point(start, RADIUS)}`,
        `A ${RADIUS} ${RADIUS} 0 ${large} 1 ${point(end, RADIUS)}`,
        `L ${point(end, INNER_RADIUS)}`,
        `A ${INNER_RADIUS} ${INNER_RADIUS} 0 ${large} 0 ${point(start, INNER_RADIUS)}`,
        "Z",
      ].join(" ");

      start = end;

      return {
        ...item,
        path,
        full: positive.length === 1,
      };
    });
  });

const active =
  computed(() =>
    items.value.find(item => item.key === activeKey.value) ?? null
  );

function toggle(
  key: string
) {
  activeKey.value =
    activeKey.value === key
      ? null
      : key;
}
</script>

<template>
  <div class="portfolio-pie">
    <svg
      class="pie"
      viewBox="0 0 160 160"
      role="img"
      aria-label="Portfolio allocation"
    >
      <template
        v-for="slice in slices"
        :key="slice.key"
      >
        <circle
          v-if="slice.full"
          class="slice ring"
          :class="{ dimmed: activeKey && activeKey !== slice.key }"
          :cx="CENTER"
          :cy="CENTER"
          :r="(RADIUS + INNER_RADIUS) / 2"
          fill="none"
          :stroke="slice.color"
          :stroke-width="RADIUS - INNER_RADIUS"
          @click="toggle(slice.key)"
        />

        <path
          v-else
          class="slice"
          :class="{ dimmed: activeKey && activeKey !== slice.key }"
          :d="slice.path"
          :fill="slice.color"
          @click="toggle(slice.key)"
        />
      </template>

      <text
        class="center-label"
        :x="CENTER"
        :y="CENTER - 6"
      >
        {{ active ? formatWeight(active.weight) : "Total CHF" }}
      </text>

      <text
        class="center-value"
        :x="CENTER"
        :y="CENTER + 12"
      >
        {{ formatChf(active ? active.valueChf : portfolio.totals.valueChf) }}
      </text>
    </svg>

    <ul class="legend">
      <li
        v-for="item in items"
        :key="item.key"
      >
        <button
          type="button"
          class="legend-row"
          :class="{ active: activeKey === item.key }"
          @click="toggle(item.key)"
        >
          <span
            class="swatch"
            :style="{ background: item.valueChf > 0 ? item.color : 'transparent' }"
          />

          <span class="legend-label">{{ item.label }}</span>

          <span
            class="legend-weight"
            :class="{ loss: item.valueChf < 0 }"
          >
            {{ formatWeight(item.weight) }}
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.portfolio-pie {
  display: flex;
  align-items: center;
  gap: 12px;

  min-width: 0;
}

.pie {
  flex: 0 0 auto;

  width: 140px;
  height: 140px;
}

.slice {
  stroke: var(--surface);
  stroke-width: 2px;

  transition: opacity 0.15s;

  cursor: pointer;
}

.slice.ring {
  stroke-width: 22px;
}

.slice.dimmed {
  opacity: 0.35;
}

.center-label,
.center-value {
  text-anchor: middle;
  font-variant-numeric: tabular-nums;
}

.center-label {
  fill: var(--text-soft);
  font-size: 10px;
}

.center-value {
  fill: var(--text);
  font-size: 15px;
  font-weight: 700;
}

.legend {
  flex: 1;
  min-width: 0;

  display: flex;
  flex-direction: column;
  gap: 2px;

  margin: 0;
  padding: 0;

  list-style: none;
}

.legend-row {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;

  width: 100%;
  min-height: 30px;
  padding: 2px 6px;

  border: none;
  border-radius: 6px;

  background: transparent;
  color: var(--text);

  font: inherit;
  font-size: var(--font-size-sm);
  text-align: left;

  cursor: pointer;
}

.legend-row.active {
  background: var(--primary-soft);
}

.swatch {
  width: 10px;
  height: 10px;

  border: 1px solid var(--border);
  border-radius: 3px;
}

.legend-label {
  overflow: hidden;

  text-overflow: ellipsis;
  white-space: nowrap;
}

.legend-weight {
  font-variant-numeric: tabular-nums;
}

.loss {
  color: var(--negative);
}
</style>
