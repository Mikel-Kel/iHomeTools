<script setup lang="ts">
/* =========================
   Bouton de fermeture des panneaux du bas (DetailSheet,
   ExpenseSheet) : icône « back » de HomeTools (64 px,
   montrée à 32 px pour l'écran Retina), zone touchable de
   44 px, nom « Close » pour VoiceOver.
========================= */

import backIcon from "@/assets/icons/back.png";

const emit = defineEmits<{
  close: [];
}>();
</script>

<template>
  <button
    type="button"
    class="sheet-close"
    aria-label="Close"
    @click="emit('close')"
  >
    <img
      :src="backIcon"
      width="32"
      height="32"
      alt=""
      draggable="false"
    >
  </button>
</template>

<style scoped>
.sheet-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  width: 44px;
  height: 44px;
  padding: 0;

  border: none;
  background: none;

  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.sheet-close:active {
  opacity: 0.6;
}

.sheet-close img {
  display: block;
  user-select: none;
}
</style>
