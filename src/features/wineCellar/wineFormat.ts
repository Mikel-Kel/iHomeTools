import type { Wine } from "@/features/wineCellar/contracts/wineCellar";

/* =========================
   Affichage commun de la cave
========================= */

const CURRENT_YEAR =
  new Date().getFullYear();

/*
  Date du contrat, complète ou partielle (dégustations
  importées) : AAAA-MM-JJ → JJ.MM.AAAA, AAAA-MM → MM.AAAA,
  autre forme gardée telle quelle ; null → "".
*/
export function formatWineDate(
  value: string | null
): string {
  if (!value) {
    return "";
  }

  const day =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (day) {
    return `${day[3]}.${day[2]}.${day[1]}`;
  }

  const month =
    /^(\d{4})-(\d{2})$/.exec(value);

  return month
    ? `${month[2]}.${month[1]}`
    : value;
}

/* En stock, à boire avant une année déjà passée (comme HomeTools). */
export function isPastDrinkBefore(
  wine: Wine
): boolean {
  return (
    wine.quantity > 0 &&
    wine.drinkBefore !== null &&
    wine.drinkBefore < CURRENT_YEAR
  );
}
