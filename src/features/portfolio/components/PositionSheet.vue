<script setup lang="ts">
import { computed } from "vue";

import SheetCloseButton from "@/core/components/SheetCloseButton.vue";

import { formatAmount } from "@/core/utils/amountFormat";

import type {
  Portfolio,
  Position,
  ValueSource,
} from "@/features/portfolio/contracts/portfolio";

import {
  formatChf,
  formatDay,
  formatQuantity,
  formatRate,
  formatSignedChf,
  formatWeight,
  isLate,
  signClass,
} from "@/features/portfolio/portfolioFormat";

/* =========================
   Détail d'une position (lecture seule)

   Panneau du bas de l'écran : quantité, valeur et poids,
   cours et change avec leur source et leur date (« late »
   au-delà de 7 jours), prix et change moyens, P&L latent
   décomposé, réalisé et revenus, puis la part de chaque
   dépositaire s'il y en a plusieurs. Tout vient du Mac.
========================= */

const props =
  defineProps<{
    position: Position;
    portfolio: Portfolio;
  }>();

const emit =
  defineEmits<{
    close: [];
  }>();

const security =
  computed(() =>
    props.portfolio.securities.find(item => item.securityId === props.position.securityId) ?? null
  );

const typeLabel =
  computed(() =>
    props.portfolio.securityTypes.find(type => type.securityTypeId === security.value?.securityTypeId)?.label ?? ""
  );

const currency =
  computed(() => security.value?.currency ?? "");

/* Pas de change pour un titre en CHF (fx = 1, sans date ni source). */
const foreign =
  computed(() => currency.value !== "" && currency.value !== "CHF");

const subtitle =
  computed(() =>
    [typeLabel.value, currency.value, security.value?.isin]
      .filter(Boolean)
      .join(" · ")
  );

function sourceText(
  source: ValueSource | null,
  day: string | null
): string {
  const late =
    isLate(day, props.portfolio.generatedAt) ? " · late" : "";

  return source === "market"
    ? `market, ${formatDay(day)}${late}`
    : `last transaction, ${formatDay(day)}${late}`;
}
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
        aria-labelledby="position-sheet-title"
      >
        <header class="sheet-header">
          <div class="heading">
            <h2 id="position-sheet-title">
              {{ security?.label ?? `Security ${position.securityId}` }}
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
            <dt>Value</dt>
            <dd class="strong">CHF {{ formatChf(position.valueChf) }}</dd>
          </div>

          <div>
            <dt>Weight</dt>
            <dd>{{ formatWeight(position.weight) }}</dd>
          </div>

          <div>
            <dt>Quantity</dt>
            <dd>{{ formatQuantity(position.quantity) }}</dd>
          </div>

          <div>
            <dt>Price</dt>
            <dd>{{ formatRate(position.price) }} {{ currency }}</dd>
          </div>

          <div class="sub">
            <dt>Source</dt>
            <dd :class="{ late: isLate(position.priceDate, portfolio.generatedAt) }">
              {{ sourceText(position.priceSource, position.priceDate) }}
            </dd>
          </div>

          <div>
            <dt>Average price</dt>
            <dd>{{ formatRate(position.avgPrice) }} {{ currency }}</dd>
          </div>

          <template v-if="foreign">
            <div>
              <dt>FX rate</dt>
              <dd>{{ formatRate(position.fx) }}</dd>
            </div>

            <div class="sub">
              <dt>Source</dt>
              <dd :class="{ late: isLate(position.fxDate, portfolio.generatedAt) }">
                {{ sourceText(position.fxSource, position.fxDate) }}
              </dd>
            </div>

            <div>
              <dt>Average FX rate</dt>
              <dd>{{ formatRate(position.avgFx) }}</dd>
            </div>
          </template>
        </dl>

        <dl class="card figures">
          <div v-if="foreign">
            <dt>Unrealized ({{ currency }})</dt>
            <dd :class="signClass(position.unrealizedCcy)">
              {{ formatSignedChf(position.unrealizedCcy) }}
            </dd>
          </div>

          <div>
            <dt>Unrealized P&amp;L</dt>
            <dd :class="signClass(position.unrealizedChf)">
              {{ formatSignedChf(position.unrealizedChf) }}
            </dd>
          </div>

          <div class="sub">
            <dt>Price effect</dt>
            <dd :class="signClass(position.priceEffectChf)">
              {{ formatSignedChf(position.priceEffectChf) }}
            </dd>
          </div>

          <div class="sub">
            <dt>FX effect</dt>
            <dd :class="signClass(position.fxEffectChf)">
              {{ formatSignedChf(position.fxEffectChf) }}
            </dd>
          </div>

          <div>
            <dt>Realized</dt>
            <dd :class="signClass(position.realizedChf)">
              {{ formatSignedChf(position.realizedChf) }}
            </dd>
          </div>

          <div>
            <dt>Income</dt>
            <dd>{{ formatChf(position.incomeChf) }}</dd>
          </div>
        </dl>

        <template v-if="position.byCustodian.length > 1">
          <h3>By custodian</h3>

          <ul class="card custodians">
            <li
              v-for="holding in position.byCustodian"
              :key="holding.partyId"
            >
              <span class="custodian-main">
                <span class="custodian-name">{{ holding.partyName }}</span>

                <span class="custodian-value">{{ formatChf(holding.valueChf) }}</span>
              </span>

              <span class="custodian-meta">
                <span>{{ formatQuantity(holding.quantity) }} · avg {{ formatAmount(holding.avgPrice) }}</span>

                <span :class="signClass(holding.unrealizedChf)">{{ formatSignedChf(holding.unrealizedChf) }}</span>
              </span>
            </li>
          </ul>
        </template>

        <p
          v-else-if="position.byCustodian.length === 1"
          class="custodian-single"
        >
          Held at {{ position.byCustodian[0].partyName }}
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
  font-variant-numeric: tabular-nums;
}

.figures .sub dt {
  padding-left: 1rem;

  font-size: var(--font-size-sm);
}

.figures .sub dd {
  font-size: var(--font-size-sm);
}

.strong {
  font-weight: 700;
}

.custodians {
  padding: 0;

  list-style: none;
}

.custodians li {
  display: flex;
  flex-direction: column;
  gap: 2px;

  padding: 10px 14px;
}

.custodians li + li {
  border-top: 1px solid var(--border);
}

.custodian-main,
.custodian-meta {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

.custodian-name {
  min-width: 0;

  font-weight: 600;
  overflow-wrap: anywhere;
}

.custodian-value {
  flex: none;

  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.custodian-meta {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
}

.custodian-single {
  margin: 0;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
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
