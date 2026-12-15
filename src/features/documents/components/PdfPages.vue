<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";

import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type RenderTask,
} from "pdfjs-dist/legacy/build/pdf.mjs";

import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

import { log } from "@/core/utils/logger";

/* =========================
   Pages d'un PDF (pdf.js)

   Safari sur iPhone ne montre que la première page d'un PDF
   dans un cadre : les pages sont dessinées par pdf.js
   (Mozilla, build « legacy » pour les anciens iOS), l'une
   sous l'autre. Composant chargé à la demande avec la
   bibliothèque (DocumentViewer.vue). Scripts du PDF jamais
   exécutés (pas de scripting ; pdf.js 6.2.108 au moins,
   faille GHSA-hq66-cqwq-w95j corrigée).

   Mémoire de Safari limitée : seule une page proche de
   l'écran est dessinée, les autres sont libérées. Toile
   plafonnée à 16 millions de pixels (limite d'iOS). Zoom par
   boutons, de 100 % à 300 %.
========================= */

GlobalWorkerOptions.workerSrc = workerUrl;

const props =
  defineProps<{
    file: Blob;
  }>();

const emit =
  defineEmits<{
    failed: [message: string];
  }>();

interface PageSize {
  number: number;
  width: number;
  height: number;
}

const ZOOMS = [1, 1.5, 2, 3];

const MAX_CANVAS_PIXELS = 16_000_000;

/* Marge entre les pages et sur les côtés. */
const PAGE_GAP = 8;

const pages =
  ref<PageSize[]>([]);

const zoomIndex =
  ref(0);

const zoom =
  computed(() => ZOOMS[zoomIndex.value]);

const scroller =
  ref<HTMLElement | null>(null);

const availableWidth =
  ref(0);

let loadingTask: PDFDocumentLoadingTask | null = null;
let pdf: PDFDocumentProxy | null = null;
let closed = false;
let observer: IntersectionObserver | null = null;
let resizeObserver: ResizeObserver | null = null;

const canvases = new Map<number, HTMLCanvasElement>();
const tasks = new Map<number, RenderTask>();
const visible = new Set<number>();

/* Un dessin plus récent (ou une libération) rend caduc le précédent. */
const generations = new Map<number, number>();

function nextGeneration(
  number: number
): number {
  const generation =
    (generations.get(number) ?? 0) + 1;

  generations.set(number, generation);

  return generation;
}

/* Largeur dessinée d'une page (px CSS). */
const pageWidth =
  computed(() =>
    Math.max(0, availableWidth.value - 2 * PAGE_GAP) * zoom.value
  );

function pageStyle(
  page: PageSize
) {
  return {
    width: `${pageWidth.value}px`,
    height: `${(pageWidth.value * page.height) / page.width}px`,
  };
}

function setCanvas(
  number: number,
  element: unknown
) {
  if (element instanceof HTMLCanvasElement) {
    canvases.set(number, element);
  } else {
    canvases.delete(number);
  }
}

function release(
  number: number
) {
  nextGeneration(number);

  tasks.get(number)?.cancel();
  tasks.delete(number);

  const canvas =
    canvases.get(number);

  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function render(
  number: number
) {
  const canvas =
    canvases.get(number);

  if (!pdf || !canvas || pageWidth.value <= 0) {
    return;
  }

  release(number);

  const generation =
    nextGeneration(number);

  try {
    const page =
      await pdf.getPage(number);

    if (closed || !visible.has(number) || generations.get(number) !== generation) {
      return;
    }

    const base =
      page.getViewport({ scale: 1 });

    let scale =
      (pageWidth.value / base.width) * (window.devicePixelRatio || 1);

    const pixels =
      base.width * base.height * scale * scale;

    if (pixels > MAX_CANVAS_PIXELS) {
      scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
    }

    const viewport =
      page.getViewport({ scale });

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    const task =
      page.render({ canvas, viewport });

    tasks.set(number, task);

    await task.promise;

    if (tasks.get(number) === task) {
      tasks.delete(number);
    }

  } catch (err) {
    /* Dessin annulé (page sortie de l'écran, zoom) : rien à dire. */
    if (!(err instanceof Error && err.name === "RenderingCancelledException")) {
      log.warn(`[Documents] PDF page ${number} not drawn`, err);
    }
  }
}

function observePages() {
  observer?.disconnect();

  if (!scroller.value) {
    return;
  }

  observer =
    new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          const number =
            Number((entry.target as HTMLElement).dataset.page);

          if (entry.isIntersecting) {
            visible.add(number);
            void render(number);
          } else {
            visible.delete(number);
            release(number);
          }
        }
      },
      {
        root: scroller.value,
        rootMargin: "100% 100%",
      }
    );

  scroller.value
    .querySelectorAll<HTMLElement>("[data-page]")
    .forEach(element => observer?.observe(element));
}

function redrawVisible() {
  for (const number of visible) {
    void render(number);
  }
}

/* Zoom : même endroit du document après le changement. */
watch(zoom, async (current, previous) => {
  const element =
    scroller.value;

  const ratio =
    current / previous;

  const top =
    element ? element.scrollTop * ratio : 0;

  const left =
    element ? (element.scrollLeft + element.clientWidth / 2) * ratio - element.clientWidth / 2 : 0;

  await nextTick();

  if (element) {
    element.scrollTop = top;
    element.scrollLeft = Math.max(0, left);
  }

  redrawVisible();
});

onMounted(async () => {
  if (scroller.value) {
    availableWidth.value = scroller.value.clientWidth;

    resizeObserver =
      new ResizeObserver(() => {
        const width =
          scroller.value?.clientWidth ?? 0;

        if (width !== availableWidth.value) {
          availableWidth.value = width;
          void nextTick(redrawVisible);
        }
      });

    resizeObserver.observe(scroller.value);
  }

  try {
    const data =
      new Uint8Array(await props.file.arrayBuffer());

    if (closed) {
      return;
    }

    loadingTask =
      getDocument({ data });

    const loaded =
      await loadingTask.promise;

    if (closed) {
      return;
    }

    pdf = loaded;

    const sizes: PageSize[] = [];

    for (let number = 1; number <= loaded.numPages; number += 1) {
      const viewport =
        (await loaded.getPage(number)).getViewport({ scale: 1 });

      sizes.push({ number, width: viewport.width, height: viewport.height });
    }

    if (closed) {
      return;
    }

    pages.value = sizes;

    await nextTick();
    observePages();

  } catch (err) {
    log.warn("[Documents] PDF not read", err);

    emit(
      "failed",
      err instanceof Error ? err.message : String(err)
    );
  }
});

onBeforeUnmount(() => {
  closed = true;

  observer?.disconnect();
  resizeObserver?.disconnect();

  for (const number of [...tasks.keys()]) {
    release(number);
  }

  /* Document et worker libérés, chargement en cours compris. */
  void loadingTask?.destroy();
  loadingTask = null;
  pdf = null;
});
</script>

<template>
  <div class="pdf-pages">
    <div
      ref="scroller"
      class="scroller"
    >
      <p
        v-if="!pages.length"
        class="state"
      >
        Loading…
      </p>

      <div
        v-for="page in pages"
        :key="page.number"
        class="page"
        :data-page="page.number"
        :style="pageStyle(page)"
      >
        <canvas :ref="element => setCanvas(page.number, element)" />
      </div>
    </div>

    <div
      v-if="pages.length"
      class="toolbar"
    >
      <span class="count">
        {{ pages.length }} {{ pages.length === 1 ? "page" : "pages" }}
      </span>

      <button
        type="button"
        class="zoom"
        aria-label="Zoom out"
        :disabled="zoomIndex === 0"
        @click="zoomIndex -= 1"
      >
        −
      </button>

      <span class="percent">{{ Math.round(zoom * 100) }} %</span>

      <button
        type="button"
        class="zoom"
        aria-label="Zoom in"
        :disabled="zoomIndex === ZOOMS.length - 1"
        @click="zoomIndex += 1"
      >
        +
      </button>
    </div>
  </div>
</template>

<style scoped>
.pdf-pages {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;
}

.scroller {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;

  padding: 8px;

  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;

  background: var(--surface-soft);
}

.state {
  align-self: stretch;

  margin: 0;
  padding: 2rem var(--gutter);

  color: var(--text-soft);
  text-align: center;
}

/* Une page au zoom 100 % tient dans la largeur : centrée. */
.page {
  flex: none;

  margin: 0 auto;

  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

.page canvas {
  display: block;

  width: 100%;
  height: 100%;
}

.toolbar {
  flex: none;

  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem;

  padding: 6px var(--gutter);

  border-top: 1px solid var(--border);

  background: var(--surface);
}

.count {
  flex: 1;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
}

.percent {
  min-width: 3.5rem;

  color: var(--text-soft);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.zoom {
  width: 40px;
  height: 36px;

  border: 1px solid var(--border);
  border-radius: 10px;

  background: var(--surface);
  color: var(--text);

  font-size: 1.2rem;
  font-weight: 600;

  cursor: pointer;
}

.zoom:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
