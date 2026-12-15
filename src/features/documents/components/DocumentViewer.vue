<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  ref,
} from "vue";

import SheetCloseButton from "@/core/components/SheetCloseButton.vue";

import type { ArchiveItem } from "@/features/documents/contracts/archive";

import {
  fetchDocumentFile,
  fileKind,
} from "@/features/documents/services/documentFile";

/* pdf.js chargé seulement à l'ouverture d'un PDF. */
const PdfPages =
  defineAsyncComponent(() => import("@/features/documents/components/PdfPages.vue"));

/* =========================
   Visualiseur d'un document

   Plein écran au-dessus de l'app : le fichier est lu par le
   proxy (documentFile.ts), puis affiché dans l'app (PDF dans
   toutes les pages par pdf.js, PdfPages.vue ; image) ; les
   autres types n'ont pas d'aperçu.
   « Share » : feuille de partage d'iOS avec le fichier
   (aperçu complet, enregistrer dans Fichiers, imprimer…),
   sinon lien de téléchargement. On ne quitte jamais l'app :
   une web app de l'écran d'accueil n'a pas de bouton retour.
   Fichier libéré à la fermeture.
========================= */

const props =
  defineProps<{
    document: ArchiveItem;
    title: string;
  }>();

const emit =
  defineEmits<{
    close: [];
  }>();

const file =
  ref<File | null>(null);

const url =
  ref("");

const error =
  ref("");

const shareError =
  ref("");

/* PDF illisible par pdf.js : Share ou Download reste possible. */
const pdfError =
  ref("");

const kind =
  computed(() => fileKind(props.document.physicalName));

let closed = false;

/* Partage de fichiers possible sur cet appareil. */
const canShare =
  computed(() =>
    file.value !== null &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file.value] })
  );

async function share() {
  if (!file.value) {
    return;
  }

  shareError.value = "";

  try {
    await navigator.share({ files: [file.value], title: props.title });

  } catch (err) {
    /* Feuille fermée sans choix : rien à dire. */
    if (!(err instanceof DOMException && err.name === "AbortError")) {
      shareError.value = "Sharing failed on this iPhone.";
    }
  }
}

onMounted(async () => {
  try {
    const loaded =
      await fetchDocumentFile(props.document);

    if (closed) {
      return;
    }

    file.value = loaded;
    url.value = URL.createObjectURL(loaded);

  } catch (err) {
    error.value =
      err instanceof Error
        ? err.message
        : String(err);
  }
});

onBeforeUnmount(() => {
  closed = true;

  if (url.value) {
    URL.revokeObjectURL(url.value);
  }
});
</script>

<template>
  <Teleport to="body">
    <section
      class="viewer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-viewer-title"
    >
      <header class="viewer-header">
        <h2 id="document-viewer-title">
          {{ title }}
        </h2>

        <button
          v-if="canShare"
          type="button"
          class="button"
          @click="share"
        >
          Share
        </button>

        <a
          v-else-if="url"
          class="button"
          :href="url"
          :download="file?.name"
        >
          Download
        </a>

        <SheetCloseButton
          class="close"
          @close="emit('close')"
        />
      </header>

      <p
        v-if="shareError"
        class="message"
        role="status"
      >
        {{ shareError }}
      </p>

      <div class="viewer-body">
        <p
          v-if="error"
          class="state error"
        >
          {{ error }}
        </p>

        <p
          v-else-if="!url"
          class="state"
        >
          Loading…
        </p>

        <p
          v-else-if="kind === 'pdf' && pdfError"
          class="state error"
        >
          This PDF cannot be shown here ({{ pdfError }}): use {{ canShare ? "Share" : "Download" }}.
        </p>

        <PdfPages
          v-else-if="kind === 'pdf' && file"
          :file="file"
          @failed="pdfError = $event"
        />

        <div
          v-else-if="kind === 'image'"
          class="image"
        >
          <img
            :src="url"
            :alt="title"
          >
        </div>

        <p
          v-else
          class="state"
        >
          No preview for this type of file: use {{ canShare ? "Share" : "Download" }}.
        </p>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
.viewer {
  position: fixed;
  inset: 0;
  z-index: 60;

  display: flex;
  flex-direction: column;

  background: var(--bg);
}

.viewer-header {
  flex: none;

  display: flex;
  align-items: center;
  gap: 0.75rem;

  padding: calc(var(--safe-top) + 10px) var(--gutter) 10px;

  border-bottom: 1px solid var(--border);

  background: var(--surface);
}

.viewer-header h2 {
  flex: 1;
  min-width: 0;

  margin: 0;

  font-size: var(--font-size-md);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.viewer-header a.button {
  display: inline-flex;
  align-items: center;

  text-decoration: none;
}

/* Zone touchable débordant sur la marge de droite. */
.close {
  margin-right: -6px;
}

.message {
  flex: none;

  margin: 0;
  padding: 8px var(--gutter);

  background: var(--surface-soft);
  color: var(--warning);
  font-size: var(--font-size-sm);
}

.viewer-body {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;

  padding-bottom: var(--safe-bottom);
}

.state {
  margin: 0;
  padding: 2rem var(--gutter);

  color: var(--text-soft);
  text-align: center;
}

.state.error {
  color: var(--negative);
}

.image {
  flex: 1;
  min-height: 0;

  overflow: auto;
  -webkit-overflow-scrolling: touch;
}

.image img {
  display: block;

  max-width: 100%;
  margin: 0 auto;
}
</style>
