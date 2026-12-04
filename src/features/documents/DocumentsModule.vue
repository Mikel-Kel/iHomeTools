<script setup lang="ts">
import {
  computed,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from "vue";

import { RESERVED_PARTY_IDS } from "@/core/contracts/parties";

import { environment } from "@/core/services/environment/environmentState";

import { partyName } from "@/core/services/parties/partiesData";

import { formatAmount } from "@/core/utils/amountFormat";

import { searchKey } from "@/core/utils/searchText";

import ChipStrip from "@/features/documents/components/ChipStrip.vue";
import DocumentViewer from "@/features/documents/components/DocumentViewer.vue";

import type { ArchiveItem } from "@/features/documents/contracts/archive";

import type { DocumentTag } from "@/features/documents/contracts/documentTags";

import {
  fileExtension,
  fileKind,
  formatSize,
  LARGE_FILE_BYTES,
} from "@/features/documents/services/documentFile";

import {
  archiveFolders,
  type ArchiveFolder,
} from "@/features/documents/services/archiveFolders";

import {
  documents,
  documentsError,
  documentsLoading,
  documentTags,
  documentsMissing,
  showDocuments,
  tourismFolders,
  variousFolders,
} from "@/features/documents/services/documentsData";

/* =========================
   Module Documents (lecture seule)

   Recherche dans un seul champ, sans casse ni accents : tous
   les mots doivent se trouver dans la partie, la
   description, l'information complémentaire, le dossier, la
   date (année comprise) ou le montant. Filtres en plus
   (choix de Michel), combinés avec la recherche, jamais
   gardés : dossier (pastilles, dossiers de base de HomeTools,
   archiveFolders.ts) et tags (petits carrés de leur couleur
   seuls, ordre publié, libellé montré un instant au toucher),
   avec les règles de la page Documents de HomeTools
   (useArchiveFilters.ts, useArchivePayDates.ts) : plusieurs
   tags possibles, un document en a au moins un ; dossier
   Bills choisi : tags remis à zéro, et sans tag choisi,
   documents du tag 7 cachés. Sur une ligne avec flèches
   (ChipStrip.vue) : dates de paiement de Bills (dtaDate,
   date à venir la plus proche choisie d'avance, sinon la
   dernière) et sous-dossiers de Various et Tourism (partie
   du document). Changer de dossier les remet à zéro. Plus récents d'abord (documentsData.ts) ;
   sans recherche ni filtre, les plus récents. Au plus 100
   lignes montrées. Partie : nom de parties.json (service
   commun), aucune pour -1 (N/A) et 0 (To assign).
   Toucher un document : visualiseur (DocumentViewer.vue),
   après confirmation au-delà de 20 Mo.

   Documents lus quand le module est à l'écran (showDocuments) :
   ouverture, retour depuis l'accueil, retour au premier
   plan, reconnexion.
========================= */

const MAX_SHOWN = 100;

interface Entry {
  document: ArchiveItem;
  party: string;
  search: string;
}

const query =
  ref("");

/*
  Contrat documents 2.1, § 5.3 (même règle que HomeTools,
  useArchiveFilters.ts) : dans le dossier
  Bills (libellé), sans tag choisi, les documents de ce tag
  sont cachés.
*/
const BILLS_LABEL = "Bills";

const BILLS_HIDDEN_TAG_ID = 7;

const VARIOUS_LABEL = "Various";

const TOURISM_LABEL = "Tourism";

/* Durée du libellé d'un tag montré au toucher. */
const TAG_HINT_MS = 1500;

/* Filtres : null ou [] = tous. */
const folder =
  ref<ArchiveFolder | null>(null);

const tagIds =
  ref<number[]>([]);

/* Date de paiement (Bills) et sous-dossier (Various, Tourism) : null = tous. */
const payDate =
  ref<string | null>(null);

const subFolder =
  ref<number | null>(null);

const filtered =
  computed(() => folder.value !== null || tagIds.value.length > 0);

const billsSelected =
  computed(() => folder.value?.label === BILLS_LABEL);

/* Dates de paiement des factures, de la plus récente à la plus ancienne. */
const payDates =
  computed(() =>
    [...new Set(
      (documents.value ?? [])
        .filter(document => document.folder === BILLS_LABEL && document.dtaDate)
        .map(document => document.dtaDate as string)
    )].sort().reverse()
  );

const payDateItems =
  computed(() => payDates.value.map(date => ({ value: date, label: formatDate(date) })));

const subFolderItems =
  computed(() => {
    const label =
      folder.value?.label;

    const folders =
      label === VARIOUS_LABEL
        ? variousFolders.value
        : label === TOURISM_LABEL
          ? tourismFolders.value
          : [];

    return folders.map(item => ({ value: item.id, label: item.label }));
  });

/* Date proposée : la prochaine à venir, sinon la dernière (comme HomeTools). */
function defaultPayDate(): string | null {
  const today =
    new Date().toLocaleDateString("sv-SE");

  return payDates.value.findLast(date => date >= today) ?? payDates.value[0] ?? null;
}

watch(folder, () => {
  subFolder.value = null;

  if (billsSelected.value) {
    tagIds.value = [];
    payDate.value = defaultPayDate();
  } else {
    payDate.value = null;
  }
});

/* Libellé du tag touché, montré un instant. */
const tagHint =
  ref("");

let hintTimer = 0;

function showTagHint(
  label: string
) {
  tagHint.value = label;

  window.clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => {
    tagHint.value = "";
  }, TAG_HINT_MS);
}

const tagOptions =
  computed(() => documentTags.value);

function toggleFolder(
  item: ArchiveFolder
) {
  folder.value =
    folder.value?.source === item.source ? null : item;
}

function toggleTag(
  id: number,
  label: string
) {
  showTagHint(label);

  tagIds.value =
    tagIds.value.includes(id)
      ? tagIds.value.filter(tag => tag !== id)
      : [...tagIds.value, id];
}

/* Au moins un des tags choisis ; Bills sans tag choisi : sans le tag caché. */
function tagsMatch(
  document: ArchiveItem,
  chosen: number[],
  bills: boolean
): boolean {
  if (chosen.length) {
    return chosen.some(tag => document.tagIDs.includes(tag));
  }

  return !bills || !document.tagIDs.includes(BILLS_HIDDEN_TAG_ID);
}

/* folder du document : libellé du dossier (groupe de son fichier d'année). */
function inFolder(
  document: ArchiveItem,
  item: ArchiveFolder
): boolean {
  return document.folder === item.label;
}

const opened =
  ref<ArchiveItem | null>(null);

let visible = false;

/* AAAA-MM-JJ → JJ.MM.AAAA */
function formatDate(
  day: string
): string {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})/.exec(day);

  return match
    ? `${match[3]}.${match[2]}.${match[1]}`
    : day;
}

/* Texte cherché d'un document, calculé une fois par lecture. */
const entries =
  computed<Entry[]>(() =>
    (documents.value ?? []).map(document => {
      const party =
        RESERVED_PARTY_IDS.includes(document.partyID)
          ? ""
          : partyName(document.partyID) ?? "";

      const amount =
        document.refAmount === null
          ? ""
          : `${document.refAmount.toFixed(2)} ${formatAmount(document.refAmount)}`;

      return {
        document,
        party,
        search: searchKey(
          [party, document.info1, document.info2, document.folder, document.documentDate, formatDate(document.documentDate), amount]
            .join(" ")
        ),
      };
    })
  );

const matches =
  computed<Entry[]>(() => {
    const words =
      searchKey(query.value).split(" ").filter(Boolean);

    const chosenFolder =
      folder.value;

    const chosenTags =
      tagIds.value;

    const bills =
      billsSelected.value;

    const chosenDate =
      bills ? payDate.value : null;

    const chosenSubFolder =
      subFolder.value;

    return entries.value.filter(entry =>
      (chosenFolder === null || inFolder(entry.document, chosenFolder)) &&
      (chosenSubFolder === null || entry.document.partyID === chosenSubFolder) &&
      (chosenDate === null || entry.document.dtaDate === chosenDate) &&
      tagsMatch(entry.document, chosenTags, bills) &&
      words.every(word => entry.search.includes(word))
    );
  });

const shown =
  computed(() => matches.value.slice(0, MAX_SHOWN));

function tagsOf(
  document: ArchiveItem
): DocumentTag[] {
  return document.tagIDs
    .map(id => documentTags.value.find(tag => tag.id === id))
    .filter((tag): tag is DocumentTag => tag !== undefined);
}

function titleOf(
  entry: Entry
): string {
  return entry.party || entry.document.info1 || entry.document.folder || "Document";
}

/*
  Ligne de la liste : titre et texte. Sous-dossier choisi
  (Various, Tourism) : sa partie n'est pas répétée, la
  description sert de titre.
*/
function rowOf(
  entry: Entry
): { title: string; text: string } {
  const texts =
    [entry.document.info1, entry.document.info2].filter(Boolean);

  if (subFolder.value !== null) {
    return {
      title: texts[0] ?? "Document",
      text: texts.slice(1).join(" · "),
    };
  }

  return {
    title: titleOf(entry),
    text: texts.join(" · "),
  };
}

/* Date, dossier, type si ce n'est pas un PDF, taille d'un gros fichier. */
function metaOf(
  document: ArchiveItem
): string {
  const parts =
    [formatDate(document.documentDate), document.folder];

  if (fileKind(document.physicalName) !== "pdf") {
    parts.push(fileExtension(document.physicalName).toUpperCase() || "File");
  }

  if (document.size !== null && document.size >= LARGE_FILE_BYTES) {
    parts.push(formatSize(document.size));
  }

  return parts.filter(Boolean).join(" · ");
}

function open(
  document: ArchiveItem
) {
  if (
    document.size !== null &&
    document.size >= LARGE_FILE_BYTES &&
    !window.confirm(`This file is ${formatSize(document.size)}. Open it?`)
  ) {
    return;
  }

  opened.value = document;
}

const openedTitle =
  computed(() => {
    const entry =
      entries.value.find(item => item.document === opened.value);

    return entry ? titleOf(entry) : "Document";
  });

function onVisibility() {
  if (visible && document.visibilityState === "visible") {
    void showDocuments();
  }
}

function enter() {
  visible = true;
  void showDocuments();
}

onMounted(() => {
  document.addEventListener("visibilitychange", onVisibility);
});

/* Premier affichage compris (module gardé par KeepAlive, App.vue). */
onActivated(enter);

onDeactivated(() => {
  visible = false;
});

onUnmounted(() => {
  visible = false;
  document.removeEventListener("visibilitychange", onVisibility);
});

/* Reconnexion pendant que le module est à l'écran. */
watch(environment, (current, previous) => {
  if (visible && current && !previous) {
    void showDocuments();
  }
});
</script>

<template>
  <main class="documents">
    <div class="search">
      <input
        v-model="query"
        type="search"
        placeholder="Search: merchant, text, folder, year, amount"
        aria-label="Search documents"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="search"
      >

      <div
        v-if="archiveFolders.length"
        class="chips"
        role="group"
        aria-label="Folder"
      >
        <button
          type="button"
          class="chip"
          :class="{ active: folder === null }"
          @click="folder = null"
        >
          All
        </button>

        <button
          v-for="item in archiveFolders"
          :key="item.source"
          type="button"
          class="chip"
          :class="{ active: folder?.source === item.source }"
          @click="toggleFolder(item)"
        >
          {{ item.label }}
        </button>
      </div>

      <ChipStrip
        v-if="billsSelected && payDateItems.length"
        v-model="payDate"
        :items="payDateItems"
        aria-label="Pay date"
      />

      <ChipStrip
        v-if="subFolderItems.length"
        v-model="subFolder"
        :items="subFolderItems"
        aria-label="Type"
      />

      <div
        v-if="tagOptions.length"
        class="tags"
        role="group"
        aria-label="Tag"
      >
        <button
          v-for="tag in tagOptions"
          :key="tag.id"
          type="button"
          class="tag-filter"
          :class="{ active: tagIds.includes(tag.id) }"
          :aria-pressed="tagIds.includes(tag.id)"
          :aria-label="tag.tagName"
          @click="toggleTag(tag.id, tag.tagName)"
        >
          <span
            class="filter-square"
            :style="{ background: tag.color || 'var(--text-muted)' }"
          />
        </button>

        <span
          class="tag-hint"
          aria-live="polite"
        >
          {{ tagHint }}
        </span>
      </div>
    </div>

    <div class="results">
      <p
        v-if="documentsError && documents"
        class="note error"
        role="status"
      >
        Not refreshed: {{ documentsError }}
      </p>

      <p
        v-if="!documents && documentsLoading"
        class="state"
      >
        Loading documents…
      </p>

      <p
        v-else-if="!documents && documentsMissing"
        class="state"
      >
        The documents are not published yet.
      </p>

      <p
        v-else-if="!documents"
        class="state"
      >
        {{ documentsError || "The documents are not available on this iPhone yet." }}
      </p>

      <p
        v-else-if="!matches.length"
        class="state"
      >
        {{ query.trim() || filtered ? "No document matches this search." : "No documents yet." }}
      </p>

      <template v-else>
        <p class="count">
          <template v-if="query.trim() || filtered">
            {{ matches.length === 1 ? "1 document" : `${matches.length.toLocaleString("de-CH")} documents` }}
          </template>

          <template v-else>
            Most recent documents
          </template>

          <template v-if="matches.length > MAX_SHOWN">
            · first {{ MAX_SHOWN }} shown
          </template>
        </p>

        <ul class="list">
          <li
            v-for="entry in shown"
            :key="entry.document.tocid"
          >
            <button
              type="button"
              class="row"
              @click="open(entry.document)"
            >
              <span class="row-main">
                <span class="row-title">{{ rowOf(entry).title }}</span>

                <span
                  v-if="entry.document.refAmount !== null"
                  class="row-amount"
                >
                  {{ formatAmount(entry.document.refAmount) }}
                </span>
              </span>

              <span
                v-if="rowOf(entry).text"
                class="row-text"
              >
                {{ rowOf(entry).text }}
              </span>

              <span class="row-meta">
                <span>{{ metaOf(entry.document) }}</span>

                <span
                  v-for="tag in tagsOf(entry.document)"
                  :key="tag.id"
                  class="tag"
                >
                  <span
                    class="tag-square"
                    :style="{ background: tag.color || 'var(--text-muted)' }"
                  />
                  {{ tag.tagName }}
                </span>
              </span>
            </button>
          </li>
        </ul>
      </template>
    </div>

    <DocumentViewer
      v-if="opened"
      :document="opened"
      :title="openedTitle"
      @close="opened = null"
    />
  </main>
</template>

<style scoped>
.documents {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;
}

.search {
  flex: none;

  padding: 10px var(--gutter);

  border-bottom: 1px solid var(--border);

  background: var(--bg);
}

.search input {
  width: 100%;
}

.chips,
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 6px;

  margin-top: 8px;
}

.chip {
  min-height: 32px;
  padding: 0 12px;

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

/* Filtre des tags : carré seul, entouré quand il est choisi. */
.tag-filter {
  display: inline-flex;
  align-items: center;
  justify-content: center;

  width: 30px;
  height: 30px;
  padding: 0;

  border: 2px solid transparent;
  border-radius: 8px;

  background: transparent;

  cursor: pointer;
}

.tag-filter.active {
  border-color: var(--primary);
}

.filter-square {
  width: 18px;
  height: 18px;

  border-radius: 4px;
}

.tag-hint {
  align-self: center;

  margin-left: 4px;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.results {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;
  gap: 10px;

  overflow-y: auto;
  overscroll-behavior: contain;

  padding: 12px var(--gutter) calc(var(--gutter) + var(--safe-bottom));
}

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

.count {
  flex: none;

  margin: 0;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

/* flex: none : la liste garde sa hauteur et c'est la zone des résultats qui défile. */
.list {
  flex: none;

  margin: 0;
  padding: 0;

  border: 1px solid var(--border);
  border-radius: 14px;

  background: var(--surface);

  list-style: none;

  overflow: hidden;
}

.list li + li {
  border-top: 1px solid var(--border);
}

.row {
  display: flex;
  flex-direction: column;
  gap: 2px;

  width: 100%;
  padding: 10px 14px;

  border: none;

  background: transparent;
  color: var(--text);

  font: inherit;
  text-align: left;

  cursor: pointer;
}

.row:active {
  background: var(--primary-soft);
}

.row-main {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

.row-title {
  min-width: 0;

  font-weight: 600;
  overflow-wrap: anywhere;
}

.row-amount {
  flex: none;

  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.row-text {
  color: var(--text);
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.row-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/* Petit carré de la couleur du tag (filtre et lignes). */
.tag-square {
  flex: none;

  width: 10px;
  height: 10px;

  border-radius: 2px;
}
</style>
