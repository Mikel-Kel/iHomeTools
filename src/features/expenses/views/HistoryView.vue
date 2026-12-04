<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
} from "vue";

import ExpenseSheet from "@/features/expenses/components/ExpenseSheet.vue";
import type { FormScope } from "@/features/expenses/components/ExpenseForm.vue";
import StatusPill, { type StatusTone } from "@/features/expenses/components/StatusPill.vue";

import {
  discardExpense,
  queue,
  type QueuedExpense,
} from "@/features/expenses/services/expenseQueue";

import {
  mobileData,
  ownEntries,
  partyLabel,
  paymentLabel,
  subCategoryLabel,
} from "@/features/expenses/services/mobileData";

import type {
  MobileEntry,
  MobileExpenseSave,
} from "@/features/expenses/contracts/mobile";

import { deviceOwner } from "@/core/services/environment/environmentState";

import { formatAmount } from "@/core/utils/amountFormat";

import {
  dayText,
  groupByDay,
  weekdayDate,
} from "@/core/utils/dayGroups";

/* =========================
   Saisies récentes et leur état

   D'abord les saisies encore dans la file de l'iPhone
   (expenseQueue.ts), puis celles que publie mobile.json
   pour le propriétaire de l'iPhone (60 derniers jours et
   toutes les saisies ouvertes ; contrat mobile, § 5), de la
   plus récente à la plus ancienne. Une saisie présente des
   deux côtés est montrée une fois, avec l'état de la file et
   sa dernière version voulue.

   États : On iPhone, Sending, Sent, Cancelling (file) ;
   Received, Linked, Allocated, Recorded (carte hors suivi,
   tout modifiable et annulable), Cancelled (Mac) ; Rejected
   avec le message du Mac et « Discard ».

   Toucher une saisie ouvre ExpenseSheet.vue. Règles (§ 4.1,
   § 4.2) : saisie ouverte ou refusée, tout modifiable et
   annulable ; liée, sous-catégorie, commerçant et commentaire seulement,
   annulable (le Mac défait la liaison, contrat § 4.2) ; allouée, annulée, en cours d'envoi ou
   d'annulation : lecture seule.

   Intertitres par jour du paiement : Today, Yesterday,
   Last week (2 à 7 jours, jour sur chaque ligne), puis
   « Mon 17.11 ».
========================= */

interface EditRules {
  scope: FormScope;
  cancellable: boolean;
  note: string;
}

interface HistoryRow extends EditRules {
  expense: MobileExpenseSave;
  state: string;
  tone: StatusTone;
  message: string;
  rejected: boolean;
  openTooLong: boolean;
}

function queueState(
  item: QueuedExpense
): { label: string; tone: StatusTone } {
  if (item.step === "rejected") {
    return { label: "Rejected", tone: "negative" };
  }

  if (item.action === "cancel") {
    return { label: "Cancelling", tone: "warning" };
  }

  return {
    queued: { label: "On iPhone", tone: "warning" as StatusTone },
    written: { label: "Sending", tone: "warning" as StatusTone },
    sent: { label: "Sent", tone: "primary" as StatusTone },
  }[item.step];
}

function entryState(
  entry: MobileEntry
): { label: string; tone: StatusTone } {
  if (entry.state === "cancelled") {
    return { label: "Cancelled", tone: "neutral" };
  }

  if (entry.allocated) {
    return { label: "Allocated", tone: "positive" };
  }

  if (entry.state === "recorded") {
    return { label: "Recorded", tone: "positive" };
  }

  return entry.state === "linked"
    ? { label: "Linked", tone: "positive" }
    : { label: "Received", tone: "primary" };
}

/* Ce que permet la saisie : état de la file d'abord, puis celui du Mac. */
function editRules(
  item: QueuedExpense | undefined,
  entry: MobileEntry | undefined
): EditRules {
  if (item?.step === "written") {
    return { scope: "none", cancellable: false, note: "Being sent: changes are possible in a moment." };
  }

  if (item?.action === "cancel" && item.step !== "rejected") {
    return { scope: "none", cancellable: false, note: "Cancellation on its way to the server." };
  }

  if (entry?.state === "cancelled") {
    return { scope: "none", cancellable: false, note: "Cancelled." };
  }

  if (entry?.allocated) {
    return { scope: "none", cancellable: false, note: "Allocated in HomeTools: no change is possible." };
  }

  if (entry?.state === "linked") {
    return {
      scope: "classification",
      cancellable: true,
      note: "Linked to a bank movement: only the expense category, the merchant and the comment can change. Cancelling removes the link.",
    };
  }

  return { scope: "all", cancellable: true, note: "" };
}

function entryExpense(
  entry: MobileEntry
): MobileExpenseSave {
  return {
    id: entry.id,
    paidAt: entry.paidAt,
    cardId: entry.cardId,
    twint: entry.twint,
    amount: entry.amount,
    currency: entry.currency,
    subCategoryId: entry.subCategoryId,
    comment: entry.comment,
    partyId: entry.partyId,
    partyName: entry.partyName,
    clientUpdatedAt: entry.clientUpdatedAt,
  };
}

/*
  Mouvement bancaire lié : date, texte de la banque et montant
  payé en CHF (amountChf est négatif pour une dépense ; affiché
  en positif comme les saisies). Jamais comparé au montant saisi.
*/
function movementText(
  entry: MobileEntry
): string {
  const movement =
    entry.movement;

  if (!movement) {
    return "";
  }

  const date =
    /^\d{4}-(\d{2})-(\d{2})/.exec(movement.date);

  return [
    "Bank",
    date ? `${date[2]}.${date[1]}` : movement.date,
    movement.text,
    `${formatAmount(-movement.amountChf)} CHF`,
  ]
    .filter(part => part !== "")
    .join(" · ");
}

/* Commerçant : partie (libellé actuel), sinon texte libre, sinon rien. */
function merchantText(
  expense: MobileExpenseSave
): string {
  return expense.partyId !== null
    ? partyLabel(expense.partyId)
    : expense.partyName ?? "";
}

/* Cartes publiées (toutes, propriétaire compris) : couleur. */
const cards =
  computed(() =>
    new Map(
      (mobileData.value?.paymentMeans ?? []).map(mean => [mean.cardId, mean])
    )
  );

function cardStyle(
  id: number
): Record<string, string> | undefined {
  const color =
    cards.value.get(id)?.color;

  return color
    ? { "--card-color": color }
    : undefined;
}

const rows =
  computed<HistoryRow[]>(() => {
    const entries =
      new Map(ownEntries.value.map(entry => [entry.id, entry]));

    const tooLong =
      new Set(
        (mobileData.value?.warnings ?? [])
          .filter(warning => warning.code === "OPEN_TOO_LONG")
          .map(warning => warning.id)
      );

    const queued =
      queue.value.map(item => {
        const entry =
          entries.get(item.expense.id);

        const state =
          queueState(item);

        return {
          ...editRules(item, entry),
          expense: item.expense,
          state: state.label,
          tone: state.tone,
          message: item.message,
          rejected: item.step === "rejected",
          openTooLong: false,
        };
      });

    const queuedIds =
      new Set(queue.value.map(item => item.expense.id));

    const published =
      ownEntries.value
        .filter(entry => !queuedIds.has(entry.id))
        .map(entry => {
          const state =
            entryState(entry);

          return {
            ...editRules(undefined, entry),
            expense: entryExpense(entry),
            state: state.label,
            tone: state.tone,
            message: movementText(entry),
            rejected: false,
            openTooLong: tooLong.has(entry.id),
          };
        });

    return [...queued, ...published]
      .sort((a, b) => b.expense.paidAt.localeCompare(a.expense.paidAt));
  });

/* Jour de l'iPhone, relu au retour au premier plan (Today et Yesterday justes après minuit). */
const today =
  ref(dayText(new Date()));

function refreshToday(): void {
  if (document.visibilityState === "visible") {
    today.value = dayText(new Date());
  }
}

onMounted(() => {
  document.addEventListener("visibilitychange", refreshToday);
});

onUnmounted(() => {
  document.removeEventListener("visibilitychange", refreshToday);
});

/* Lignes par jour du paiement, dans l'ordre de la liste. */
const dayGroups =
  computed(() =>
    groupByDay(rows.value, row => row.expense.paidAt.slice(0, 10), today.value)
  );

/* Saisie ouverte dans le panneau ; ses règles suivent la file et mobile.json. */
const selectedId =
  ref<string | null>(null);

const selected =
  computed(() =>
    rows.value.find(row => row.expense.id === selectedId.value) ?? null
  );

/* AAAA-MM-JJTHH:MM:SS → HH:MM, précédée du jour (« Mon 24.11 ») si l'intertitre couvre plusieurs jours. */
function rowTime(
  value: string,
  dated: boolean
): string {
  const match =
    /T(\d{2}):(\d{2})/.exec(value);

  const time =
    match ? `${match[1]}:${match[2]}` : value;

  return dated
    ? `${weekdayDate(value.slice(0, 10))} ${time}`
    : time;
}
</script>

<template>
  <div class="history-view">
    <p
      v-if="!deviceOwner"
      class="state"
    >
      This iPhone has no owner: only entries still on this iPhone are shown.
    </p>

    <p
      v-else-if="!rows.length"
      class="state"
    >
      No entry yet.
    </p>

    <ul
      v-if="rows.length"
      class="rows"
    >
      <template
        v-for="group in dayGroups"
        :key="group.key"
      >
        <li class="day-title">
          <span class="heading-pill">{{ group.title }}</span>
        </li>

        <li
          v-for="row in group.items"
          :key="row.expense.id"
          class="row"
        >
          <button
            type="button"
            class="row-open"
            @click="selectedId = row.expense.id"
          >
            <span class="row-main">
              <span class="row-title">
                {{ subCategoryLabel(row.expense.subCategoryId) }}
              </span>

              <span class="row-amount">
                {{ formatAmount(row.expense.amount) }} {{ row.expense.currency }}
              </span>
            </span>

            <span class="row-meta">
              <span>
                <span
                  class="card-dot"
                  :style="cardStyle(row.expense.cardId)"
                />
                {{ rowTime(row.expense.paidAt, group.dated) }} · {{ paymentLabel(row.expense.cardId, row.expense.twint) }}
                <template v-if="merchantText(row.expense)"> · {{ merchantText(row.expense) }}</template>
                <template v-if="row.expense.comment"> · {{ row.expense.comment }}</template>
              </span>

              <span class="pills">
                <StatusPill
                  v-if="row.openTooLong"
                  tone="warning"
                >
                  Not linked yet
                </StatusPill>

                <StatusPill :tone="row.tone">
                  {{ row.state }}
                </StatusPill>
              </span>
            </span>

            <span
              v-if="row.message"
              class="row-message"
              :class="{ error: row.rejected }"
            >
              {{ row.message }}
            </span>
          </button>

          <button
            v-if="row.rejected"
            type="button"
            class="button discard"
            @click="discardExpense(row.expense.id)"
          >
            Discard
          </button>
        </li>
      </template>
    </ul>

    <ExpenseSheet
      v-if="selected"
      :expense="selected.expense"
      :scope="selected.scope"
      :cancellable="selected.cancellable"
      :note="selected.note"
      @close="selectedId = null"
    />
  </div>
</template>

<style scoped>
.history-view {
  padding: var(--gutter);
}

.state {
  margin: 1rem 0 0;

  color: var(--text-soft);
  text-align: center;
}

.rows {
  margin: 0;
  padding: 0;

  border: 1px solid var(--border);
  border-radius: 14px;

  background: var(--surface);

  list-style: none;
}

.row {
  display: flex;
  flex-direction: column;
  gap: 6px;

  padding: 10px 14px;

  border-top: 1px solid var(--border);
}

.day-title {
  padding: 12px 14px 6px;

  border-top: 1px solid var(--border);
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

.day-title:first-child {
  padding-top: 8px;

  border-top: none;
}

.day-title + .row {
  border-top: none;
}

.row-open {
  display: flex;
  flex-direction: column;
  gap: 4px;

  width: 100%;
  padding: 0;

  border: none;

  background: none;
  color: inherit;

  font: inherit;
  text-align: left;

  cursor: pointer;
}

.row-main,
.row-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.row-title {
  font-weight: 600;
}

.row-amount {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.row-meta {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.card-dot {
  display: inline-block;

  width: 10px;
  height: 10px;
  margin-right: 4px;

  border-radius: 50%;

  background: var(--card-color, var(--text-muted));
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.15);
}

.pills {
  display: inline-flex;
  gap: 4px;
}

.row-message {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.row-message.error {
  color: var(--negative);
}

.discard {
  align-self: flex-start;
  min-height: 36px;
}
</style>
