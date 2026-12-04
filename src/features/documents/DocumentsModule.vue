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

import { environment } from "@/core/services/environment/environmentState";

import { formatAmount } from "@/core/utils/amountFormat";

import { searchKey } from "@/core/utils/searchText";

import DocumentViewer from "@/features/documents/components/DocumentViewer.vue";

import type {
  ArchiveDocument,
  DocumentTag,
} from "@/features/documents/contracts/documents";

import {
  fileExtension,
  fileKind,
  formatSize,
  LARGE_FILE_BYTES,
} from "@/features/documents/services/documentFile";

import {
  documentsError,
  documentsIndex,
  documentsLoading,
  documentsMissing,
  showDocuments,
} from "@/features/documents/services/documentsData";

/* =========================
   Module Documents (lecture seule)

   Recherche dans un seul champ, sans casse ni accents : tous
   les mots doivent se trouver dans la partie, la
   description, l'information complémentaire, le dossier, la
   date (année comprise) ou le montant (contrat documents
   § 4). Ordre du fichier (plus récent d'abord) ; sans
   recherche, les plus récents. Au plus 100 lignes montrées.
   Toucher un document : visualiseur (DocumentViewer.vue),
   après confirmation au-delà de 20 Mo.

   Index lu quand le module est à l'écran (showDocuments) :
   ouverture, retour depuis l'accueil, retour au premier
   plan, reconnexion.
========================= */

const MAX_SHOWN = 100;

interface Entry {
  document: ArchiveDocument;
  party: string;
  search: string;
}

const query =
  ref("");

const opened =
  ref<ArchiveDocument | null>(null);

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

/* Texte cherché d'un document, calculé une fois par index. */
const entries =
  computed<Entry[]>(() => {
    const index =
      documentsIndex.value;

    if (!index) {
      return [];
    }

    return index.documents.map(document => {
      const party =
        document.partyId === null
          ? ""
          : index.parties.get(document.partyId) ?? "";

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
    });
  });

const matches =
  computed<Entry[]>(() => {
    const words =
      searchKey(query.value).split(" ").filter(Boolean);

    return words.length
      ? entries.value.filter(entry => words.every(word => entry.search.includes(word)))
      : entries.value;
  });

const shown =
  computed(() => matches.value.slice(0, MAX_SHOWN));

function tagsOf(
  document: ArchiveDocument
): DocumentTag[] {
  const tags =
    documentsIndex.value?.tags;

  return tags
    ? document.tagIds
        .map(id => tags.get(id))
        .filter((tag): tag is DocumentTag => tag !== undefined)
    : [];
}

function titleOf(
  entry: Entry
): string {
  return entry.party || entry.document.info1 || entry.document.folder || "Document";
}

/* Date, dossier, type si ce n'est pas un PDF, taille d'un gros fichier. */
function metaOf(
  document: ArchiveDocument
): string {
  const parts =
    [formatDate(document.documentDate), document.folder];

  if (fileKind(document.key) !== "pdf") {
    parts.push(fileExtension(document.key).toUpperCase() || "File");
  }

  if (document.size !== null && document.size >= LARGE_FILE_BYTES) {
    parts.push(formatSize(document.size));
  }

  return parts.filter(Boolean).join(" · ");
}

function open(
  document: ArchiveDocument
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
    </div>

    <div class="results">
      <p
        v-if="documentsError && documentsIndex"
        class="note error"
        role="status"
      >
        Not refreshed: {{ documentsError }}
      </p>

      <p
        v-if="!documentsIndex && documentsLoading"
        class="state"
      >
        Loading documents…
      </p>

      <p
        v-else-if="!documentsIndex && documentsMissing"
        class="state"
      >
        The documents are not published yet.
      </p>

      <p
        v-else-if="!documentsIndex"
        class="state"
      >
        {{ documentsError || "The documents are not available on this iPhone yet." }}
      </p>

      <p
        v-else-if="!matches.length"
        class="state"
      >
        {{ query.trim() ? "No document matches this search." : "No documents yet." }}
      </p>

      <template v-else>
        <p class="count">
          <template v-if="query.trim()">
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
                <span class="row-title">{{ titleOf(entry) }}</span>

                <span
                  v-if="entry.document.refAmount !== null"
                  class="row-amount"
                >
                  {{ formatAmount(entry.document.refAmount) }}
                </span>
              </span>

              <span
                v-if="entry.document.info1 || entry.document.info2"
                class="row-text"
              >
                {{ [entry.document.info1, entry.document.info2].filter(Boolean).join(" · ") }}
              </span>

              <span class="row-meta">
                <span>{{ metaOf(entry.document) }}</span>

                <span
                  v-for="tag in tagsOf(entry.document)"
                  :key="tag.tagId"
                  class="tag"
                >
                  <span
                    class="tag-dot"
                    :style="{ background: tag.color || 'var(--text-muted)' }"
                  />
                  {{ tag.label }}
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

.tag-dot {
  width: 8px;
  height: 8px;

  border-radius: 50%;
}
</style>
