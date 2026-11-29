/* =========================
   Intertitres de listes datées (Expenses, détail de Follow-up)

   Par jour : Today, Yesterday, Last week (2 à 7 jours, un seul
   intertitre : la ligne montre alors son jour), puis un
   intertitre par jour (« Mon 17.11 »). Par mois : nom du mois
   (« November »), suivi de l'année si elle n'est pas celle du
   jour. Les éléments gardent l'ordre reçu ; un intertitre
   suit le précédent quand la clé change.
========================= */

export interface DatedGroup<T> {
  key: string;
  title: string;

  /* Intertitre de plusieurs jours : jour à montrer sur chaque ligne. */
  dated: boolean;

  items: T[];
}

const WEEKDAYS =
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const MONTHS =
  [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

const LAST_WEEK_DAYS = 7;

/* Jour local, AAAA-MM-JJ. */
export function dayText(
  date: Date
): string {
  const pad =
    (part: number) => String(part).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/* AAAA-MM-JJ → « Mon 24.11 » ; texte reçu tel quel s'il n'est pas une date. */
export function weekdayDate(
  day: string
): string {
  const date =
    new Date(`${day}T12:00:00`);

  return Number.isNaN(date.getTime())
    ? day
    : `${WEEKDAYS[date.getDay()]} ${day.slice(8, 10)}.${day.slice(5, 7)}`;
}

/* Jours écoulés du jour donné à aujourd'hui ; null si illisible. */
function daysAgo(
  day: string,
  today: string
): number | null {
  const date =
    new Date(`${day}T12:00:00`).getTime();

  const now =
    new Date(`${today}T12:00:00`).getTime();

  return Number.isNaN(date) || Number.isNaN(now)
    ? null
    : Math.round((now - date) / 86_400_000);
}

function dayHeading(
  day: string,
  today: string
): Omit<DatedGroup<never>, "items"> {
  const ago =
    daysAgo(day, today);

  if (ago === 0) {
    return { key: "today", title: "Today", dated: false };
  }

  if (ago === 1) {
    return { key: "yesterday", title: "Yesterday", dated: false };
  }

  if (ago !== null && ago > 1 && ago <= LAST_WEEK_DAYS) {
    return { key: "last-week", title: "Last week", dated: true };
  }

  return { key: day, title: weekdayDate(day), dated: false };
}

/* AAAA-MM → « November », « November 2025 » hors de l'année du jour. */
function monthHeading(
  month: string,
  today: string
): Omit<DatedGroup<never>, "items"> {
  const name =
    MONTHS[Number(month.slice(5, 7)) - 1];

  if (!name) {
    return { key: month, title: month, dated: true };
  }

  return {
    key: month,
    title: month.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`,
    dated: true,
  };
}

function grouped<T>(
  items: T[],
  heading: (item: T) => Omit<DatedGroup<T>, "items">
): DatedGroup<T>[] {
  const groups: DatedGroup<T>[] = [];

  for (const item of items) {
    const head =
      heading(item);

    const last =
      groups[groups.length - 1];

    if (last && last.key === head.key) {
      last.items.push(item);
    } else {
      groups.push({ ...head, items: [item] });
    }
  }

  return groups;
}

export function groupByDay<T>(
  items: T[],
  dayOf: (item: T) => string,
  today: string
): DatedGroup<T>[] {
  return grouped(items, item => dayHeading(dayOf(item), today));
}

/*
  Le mois d'un élément peut différer de celui de sa date
  (mois de référence d'une allocation) : les éléments sont
  rangés par mois, le plus récent d'abord, sans changer leur
  ordre dans un même mois (tri stable), pour un seul
  intertitre par mois.
*/
export function groupByMonth<T>(
  items: T[],
  monthOf: (item: T) => string,
  today: string
): DatedGroup<T>[] {
  const byMonth =
    [...items].sort((a, b) => monthOf(b).localeCompare(monthOf(a)));

  return grouped(byMonth, item => monthHeading(monthOf(item), today));
}
