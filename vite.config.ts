import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "url";
import pkg from "./package.json";

export default defineConfig(({ mode }) => ({
  base: mode === "production" ? "/iHomeTools/" : "/",

  plugins: [vue()],

  /* pdf.js (environ 560 Ko) n'est chargé qu'à l'ouverture d'un PDF (PdfPages.vue). */
  build: {
    chunkSizeWarningLimit: 700,
  },

  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },

  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
}));
