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

import { searchKey } from "@/core/utils/searchText";

import {
  WINE_COLORS,
  type Wine,
} from "@/features/wineCellar/contracts/wineCellar";

import WinePhoto from "@/features/wineCellar/components/WinePhoto.vue";
import WineSheet from "@/features/wineCellar/components/WineSheet.vue";

import {
  cellar,
  cellarError,
  cellarLoading,
  cellarMissing,
  refreshCellar,
} from "@/features/wineCellar/services/cellarData";

import { isWinePending } from "@/features/wineCellar/services/wineEvents";

import { isPastDrinkBefore } from "@/features/wineCellar/wineFormat";

/* =========================
   Module Wine cellar

   Mêmes règles que la page Wine cellar de HomeTools
   (WineCellarView.vue), réduites pour l'iPhone, jamais
   gardées :
   - stock : « In stock » (défaut), « History » (vins bus),
     « All » ; pastille « Favorites » ;
   - couleurs (plusieurs possibles, ordre du contrat) ;
   - recherche dans un seul champ, sans casse ni accents :
     tous les mots dans le nom, le producteur, la région, le
     pays ou le millésime ;
   - tri par nom, millésime ou « drink before » (valeurs
     absentes en dernier).
   Nombre de vins et de bouteilles de la sélection (comme
   HomeTools). Un vin en stock dont l'année « drink before »
   est passée est signalé, un vin dont un geste attend le Mac
   est marqué « Pending ». Toucher une ligne : fiche du vin
   (WineSheet.vue, gestes du cellier), qui suit les
   republications.

   Cave lue quand le module est à l'écran : ouverture, retour
   depuis l'accueil, retour au premier plan, reconnexion.
========================= */

type StockScope = "inStock" | "history" | "all";

type SortKey = "name" | "vintage" | "drinkBefore";

const stockOptions: { value: StockScope; label: string }[] = [
  { value: "inStock", label: "In stock" },
  { value: "history", label: "History" },
  { value: "all", label: "All" },
];

const sortOptions: { value: SortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "vintage", label: "Vintage" },
  { value: "drinkBefore", label: "Drink before" },
];

interface Entry {
  wine: Wine;
  search: string;
}

const stockScope =
  ref<StockScope>("inStock");

const favoritesOnly =
  ref(false);

const colors =
  ref<string[]>([]);

const query =
  ref("");

const sortKey =
  ref<SortKey>("name");

function toggleColor(
  color: string
) {
  colors.value =
    colors.value.includes(color)
      ? colors.value.filter(item => item !== color)
      : [...colors.value, color];
}

/* Texte cherché d'un vin, calculé une fois par lecture. */
const entries =
  computed<Entry[]>(() =>
    (cellar.value?.wines ?? []).map(wine => ({
      wine,
      search: searchKey(
        [wine.name, wine.winery, wine.region, wine.country, wine.vintage]
          .filter(value => value !== null)
          .join(" ")
      ),
    }))
  );

/* Vins du stock choisi (base des couleurs proposées). */
const scoped =
  computed(() =>
    entries.value.filter(({ wine }) =>
      (stockScope.value === "all" || (stockScope.value === "inStock") === (wine.quantity > 0)) &&
      (!favoritesOnly.value || wine.favorite)
    )
  );

/* Couleurs présentes, dans l'ordre du contrat, puis les autres. */
const colorOptions =
  computed(() => {
    const present =
      [...new Set(scoped.value.map(({ wine }) => wine.color).filter((color): color is string => color !== null))]
        .sort((a, b) => a.localeCompare(b));

    return [
      ...WINE_COLORS.filter(color => present.includes(color)),
      ...present.filter(color => !(WINE_COLORS as readonly string[]).includes(color)),
    ];
  });

/* Couleur qui n'est plus proposée : retirée du filtre. */
watch(colorOptions, options => {
  const kept =
    colors.value.filter(color => options.includes(color));

  if (kept.length !== colors.value.length) {
    colors.value = kept;
  }
});

/* Valeurs absentes en dernier. */
function compareNullable(
  a: number | null,
  b: number | null
): number {
  if (a === b) {
    return 0;
  }

  if (a === null) {
    return 1;
  }

  if (b === null) {
    return -1;
  }

  return a - b;
}

function compareName(
  a: Wine,
  b: Wine
): number {
  return a.name.localeCompare(b.name) || compareNullable(a.vintage, b.vintage);
}

const shown =
  computed<Wine[]>(() => {
    const words =
      searchKey(query.value).split(" ").filter(Boolean);

    const wines =
      scoped.value
        .filter(entry =>
          (!colors.value.length || (entry.wine.color !== null && colors.value.includes(entry.wine.color))) &&
          words.every(word => entry.search.includes(word))
        )
        .map(entry => entry.wine);

    switch (sortKey.value) {
      case "vintage":
        return wines.sort((a, b) => compareNullable(a.vintage, b.vintage) || compareName(a, b));

      case "drinkBefore":
        return wines.sort((a, b) => compareNullable(a.drinkBefore, b.drinkBefore) || compareName(a, b));

      default:
        return wines.sort(compareName);
    }
  });

const bottleCount =
  computed(() => shown.value.reduce((total, wine) => total + wine.quantity, 0));

const countText =
  computed(() => {
    const wines =
      shown.value.length === 1 ? "1 wine" : `${shown.value.length} wines`;

    const bottles =
      bottleCount.value === 1 ? "1 bottle" : `${bottleCount.value} bottles`;

    return `${wines} · ${bottles}`;
  });

/* Taille autre que la bouteille de 75 cl (facteur 1), sinon null. */
const bottleSizes =
  computed(() => new Map((cellar.value?.bottleSizes ?? []).map(size => [size.id, size])));

function sizeLabel(
  wine: Wine
): string | null {
  if (wine.bottleSizeId === null) {
    return null;
  }

  const size =
    bottleSizes.value.get(wine.bottleSizeId);

  return size?.factor === 1
    ? null
    : wine.bottleSize ?? size?.name ?? null;
}

function detailOf(
  wine: Wine
): string {
  return [wine.vintage, sizeLabel(wine), wine.color, wine.region]
    .filter(value => value !== null && value !== "")
    .join(" · ");
}

/*
  Identifiant du vin ouvert : la fiche suit les
  republications et se ferme si le vin disparaît.
*/
const openedId =
  ref<number | null>(null);

const opened =
  computed(() => cellar.value?.wines.find(wine => wine.id === openedId.value) ?? null);

let visible = false;

function onVisibility() {
  if (visible && document.visibilityState === "visible") {
    void refreshCellar();
  }
}

function enter() {
  visible = true;
  void refreshCellar();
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
    void refreshCellar();
  }
});
</script>

<template>
  <main class="cellar">
    <div class="filters">
      <input
        v-model="query"
        type="search"
        placeholder="Search: name, winery, region, vintage"
        aria-label="Search wines"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="search"
      >

      <div
        class="segmented"
        role="group"
        aria-label="Stock"
      >
        <button
          v-for="option in stockOptions"
          :key="option.value"
          type="button"
          :class="{ active: stockScope === option.value }"
          :aria-pressed="stockScope === option.value"
          @click="stockScope = option.value"
        >
          {{ option.label }}
        </button>
      </div>

      <div
        class="chips"
        role="group"
        aria-label="Filters"
      >
        <button
          type="button"
          class="chip"
          :class="{ active: favoritesOnly }"
          :aria-pressed="favoritesOnly"
          @click="favoritesOnly = !favoritesOnly"
        >
          ★ Favorites
        </button>

        <button
          v-for="color in colorOptions"
          :key="color"
          type="button"
          class="chip"
          :class="{ active: colors.includes(color) }"
          :aria-pressed="colors.includes(color)"
          @click="toggleColor(color)"
        >
          {{ color }}
        </button>
      </div>

      <div
        class="sort"
        role="group"
        aria-label="Sort"
      >
        <span class="sort-label">Sort</span>

        <button
          v-for="option in sortOptions"
          :key="option.value"
          type="button"
          class="sort-option"
          :class="{ active: sortKey === option.value }"
          :aria-pressed="sortKey === option.value"
          @click="sortKey = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <div class="results">
      <p
        v-if="cellarError && cellar"
        class="note error"
        role="status"
      >
        Not refreshed: {{ cellarError }}
      </p>

      <p
        v-if="!cellar && cellarLoading"
        class="state"
      >
        Loading the cellar…
      </p>

      <p
        v-else-if="!cellar && cellarMissing"
        class="state"
      >
        The cellar is not published yet.
      </p>

      <p
        v-else-if="!cellar"
        class="state"
      >
        {{ cellarError || "The cellar is not available on this iPhone yet." }}
      </p>

      <p
        v-else-if="!shown.length"
        class="state"
      >
        No wine matches these filters.
      </p>

      <template v-else>
        <p class="count">
          {{ countText }}
        </p>

        <ul class="list">
          <li
            v-for="wine in shown"
            :key="wine.id"
          >
            <button
              type="button"
              class="row"
              @click="openedId = wine.id"
            >
              <WinePhoto
                :photo-key="wine.photo"
                size="thumb"
              />

              <span class="row-body">
                <span class="row-main">
                  <span class="row-title">
                    <span
                      v-if="wine.favorite"
                      class="favorite"
                      aria-label="Favorite"
                    >★</span>
                    {{ wine.name }}
                  </span>

                  <span
                    class="row-quantity"
                    :class="{ consumed: wine.quantity === 0 }"
                  >
                    {{ wine.quantity }}
                  </span>
                </span>

                <span
                  v-if="detailOf(wine)"
                  class="row-text"
                >
                  {{ detailOf(wine) }}
                </span>

                <span class="row-meta">
                  <span
                    v-if="isWinePending(wine.id)"
                    class="pending"
                  >
                    Pending
                  </span>

                  <span v-if="wine.locationLabel">{{ wine.locationLabel }}</span>

                  <span
                    v-if="isPastDrinkBefore(wine)"
                    class="late"
                  >
                    Drink before {{ wine.drinkBefore }}
                  </span>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </template>
    </div>

    <WineSheet
      v-if="opened"
      :wine="opened"
      :size-label="sizeLabel(opened)"
      @close="openedId = null"
    />
  </main>
</template>

<style scoped>
.cellar {
  flex: 1;
  min-height: 0;

  display: flex;
  flex-direction: column;
}

.filters {
  flex: none;

  display: flex;
  flex-direction: column;
  gap: 8px;

  padding: 10px var(--gutter);

  border-bottom: 1px solid var(--border);

  background: var(--bg);
}

.filters input {
  width: 100%;
}

.segmented {
  display: flex;

  padding: 2px;

  border-radius: 10px;

  background: var(--surface-soft);
}

.segmented button {
  flex: 1;

  min-height: 32px;

  border: none;
  border-radius: 8px;

  background: transparent;
  color: var(--text-soft);

  font-size: var(--font-size-sm);
  font-weight: 600;

  cursor: pointer;
}

.segmented button.active {
  background: var(--surface);
  color: var(--text);

  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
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

.sort {
  display: flex;
  align-items: center;
  gap: 4px;

  font-size: var(--font-size-sm);
}

.sort-label {
  margin-right: 4px;

  color: var(--text-muted);
}

.sort-option {
  min-height: 28px;
  padding: 0 8px;

  border: none;
  border-radius: 6px;

  background: transparent;
  color: var(--text-soft);

  font-size: var(--font-size-sm);

  cursor: pointer;
}

.sort-option.active {
  background: var(--primary-soft);
  color: var(--primary);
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
}

.list li + li {
  border-top: 1px solid var(--border);
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;

  width: 100%;
  padding: 10px 14px;

  border: none;

  background: transparent;
  color: inherit;

  font: inherit;
  text-align: left;

  cursor: pointer;
}

.row-body {
  flex: 1;
  min-width: 0;

  display: flex;
  flex-direction: column;
  gap: 2px;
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

.favorite {
  margin-right: 3px;

  color: var(--warning);
}

.row-quantity {
  flex: none;

  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.consumed {
  color: var(--text-muted);
  font-weight: 400;
}

.row-text {
  color: var(--text-soft);
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.row-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;

  color: var(--text-muted);
  font-size: var(--font-size-xs);
}

.late {
  color: var(--negative);
  font-weight: 600;
}

.pending {
  color: var(--warning);
  font-weight: 600;
}
</style>
