import { formatAmount } from "@/core/utils/amountFormat";

/* =========================
   Affichage du portefeuille

   Francs entiers pour les valeurs en CHF, signe explicite
   pour les gains et pertes, poids en pour cent, dates
   JJ.MM.AAAA. Cours en retard : date du cours plus de
   7 jours avant la publication (le Mac ne fixe aucun seuil,
   contrat portfolio § 6.3 ; les jours sans cotation tiennent
   dans la marge).
========================= */

const LATE_PRICE_DAYS = 7;

export function formatChf(
  value: number
): string {
  return formatAmount(value, 0);
}

/* +1'234 / −567 ; 0 sans signe. */
export function formatSignedChf(
  value: number
): string {
  const text =
    formatAmount(Math.abs(value), 0);

  if (text === "0") {
    return text;
  }

  return value > 0 ? `+${text}` : `−${text}`;
}

/* Classe de couleur d'un gain ou d'une perte. */
export function signClass(
  value: number
): string {
  if (Math.round(value) === 0) {
    return "";
  }

  return value > 0 ? "gain" : "loss";
}

/* Poids publié (0 à 1) → « 12.3 % ». */
export function formatWeight(
  weight: number
): string {
  return `${formatAmount(weight * 100, 1)} %`;
}

/* Quantité sans zéros inutiles (jusqu'à 6 décimales). */
export function formatQuantity(
  value: number
): string {
  return value.toLocaleString("de-CH", { maximumFractionDigits: 6 });
}

/* Cours ou change : 2 à 6 décimales selon la valeur publiée. */
export function formatRate(
  value: number
): string {
  return value.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
}

/* AAAA-MM-JJ → JJ.MM.AAAA ; texte reçu tel quel sinon. */
export function formatDay(
  day: string | null
): string {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? "");

  return match
    ? `${match[3]}.${match[2]}.${match[1]}`
    : day ?? "";
}

/* Horodatage de publication (UTC) → JJ.MM.AAAA HH:MM, heure de l'iPhone. */
export function formatPublished(
  value: string
): string {
  const time =
    Date.parse(value);

  if (Number.isNaN(time)) {
    return value;
  }

  const date =
    new Date(time);

  const pad =
    (part: number) => String(part).padStart(2, "0");

  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/* Date du cours plus de 7 jours avant le jour de publication (UTC). */
export function isLate(
  day: string | null,
  generatedAt: string
): boolean {
  const date =
    Date.parse(`${day ?? ""}T00:00:00Z`);

  const published =
    Date.parse(`${generatedAt.slice(0, 10)}T00:00:00Z`);

  return (
    !Number.isNaN(date) &&
    !Number.isNaN(published) &&
    Math.round((published - date) / 86_400_000) > LATE_PRICE_DAYS
  );
}
