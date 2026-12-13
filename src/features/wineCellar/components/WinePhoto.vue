<script setup lang="ts">
import {
  onMounted,
  onUnmounted,
  ref,
  watch,
} from "vue";

import { loadWinePhoto } from "@/features/wineCellar/services/winePhotos";

/* =========================
   Photo de l'étiquette d'un vin

   - size « thumb » : vignette de la liste, chargée seulement
     quand elle approche de l'écran (IntersectionObserver) ;
   - size « sheet » : fiche du vin, chargée tout de suite.
   Sans photo, ou image indisponible : cadre vide.
========================= */

const props =
  defineProps<{
    photoKey: string | null;
    size: "thumb" | "sheet";
  }>();

const url =
  ref<string | null>(null);

const near =
  ref(props.size === "sheet");

const frame =
  ref<HTMLElement | null>(null);

let observer: IntersectionObserver | null = null;

async function load() {
  const key =
    props.photoKey;

  url.value = null;

  if (!key || !near.value) {
    return;
  }

  const loaded =
    await loadWinePhoto(key);

  if (props.photoKey === key) {
    url.value = loaded;
  }
}

watch(() => props.photoKey, () => void load());

watch(near, () => void load());

onMounted(() => {
  if (near.value || !frame.value) {
    void load();
    return;
  }

  observer =
    new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          near.value = true;
          observer?.disconnect();
          observer = null;
        }
      },
      { rootMargin: "300px 0px" }
    );

  observer.observe(frame.value);
});

onUnmounted(() => {
  observer?.disconnect();
});
</script>

<template>
  <span
    ref="frame"
    class="wine-photo"
    :class="[`wine-photo-${size}`, { empty: !url }]"
  >
    <img
      v-if="url"
      :src="url"
      alt="Label"
      draggable="false"
    >
  </span>
</template>

<style scoped>
.wine-photo {
  display: block;
  overflow: hidden;

  border-radius: 8px;

  background: var(--surface-soft);
}

.wine-photo img {
  display: block;

  width: 100%;
  height: 100%;

  object-fit: cover;
}

.wine-photo-thumb {
  width: 44px;
  height: 58px;
}

.wine-photo-sheet {
  width: 100%;
  max-height: 60vh;

  background: transparent;
}

.wine-photo-sheet img {
  height: auto;
  max-height: 60vh;

  object-fit: contain;
}

.wine-photo-sheet.empty {
  display: none;
}
</style>
