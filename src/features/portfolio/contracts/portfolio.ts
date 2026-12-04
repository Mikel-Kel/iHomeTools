import {
  asArray,
  asNullableNumber,
  asNumber,
  asObject,
  asString,
  ContractError,
  type JsonObject,
} from "@/core/contracts/read";

/* =========================
   portfolio/portfolio.json (lecture seule)

   Contrat : ../Backend/docs/portfolio-contract.md, version
   1.2 (§ 5.1, § 6.3, § 12). Même fichier que la page
   Portfolio de HomeTools ; l'iPhone n'en lit que ce qu'il
   affiche et n'émet aucun événement PFL.

   Le Mac calcule tout : totaux, sous-totaux par type
   (securityTypes[].totals, 1.2 ; null pour un type sans
   position ouverte, absent d'un fichier plus ancien), poids
   (part de la valeur totale, liquidités comprises, 0 à 1) et
   parts par dépositaire. L'iPhone n'additionne rien.

   - Change : CHF pour 1 unité de devise ; pour le CHF, fx = 1,
     fxDate et fxSource à null.
   - priceSource, fxSource : market (dernière valeur de la
     série de cours) ou transaction (dernier prix ou change du
     journal), avec sa date ; aucun seuil de retard publié.

   Une version autre que 1, ou une ligne sans identifiant,
   rend le fichier invalide.
========================= */

export const PORTFOLIO_FOLDER = "portfolio";
export const PORTFOLIO_FILE = "portfolio.json";

const PORTFOLIO_VERSION = 1;

export type ValueSource = "market" | "transaction";

export interface PortfolioTotals {
  valueChf: number;
  securitiesChf: number;
  cashChf: number;
  priceEffectChf: number;
  fxEffectChf: number;
  unrealizedChf: number;
  realizedChf: number;
  incomeChf: number;
  feesChf: number;
}

/* Sous-total des positions ouvertes d'un type (1.2). */
export interface SecurityTypeTotals {
  positions: number;
  valueChf: number;
  weight: number;
  priceEffectChf: number;
  fxEffectChf: number;
  unrealizedChf: number;
}

export interface SecurityType {
  securityTypeId: number;
  label: string;
  sortOrder: number;

  /* null : aucune position ouverte, ou fichier antérieur à 1.2. */
  totals: SecurityTypeTotals | null;
}

export interface Security {
  securityId: number;
  label: string;
  securityTypeId: number | null;
  isin: string | null;
  currency: string;
}

/* Montants communs à une position et à sa part chez un dépositaire. */
export interface Holding {
  quantity: number;
  avgPrice: number;
  avgFx: number;
  unrealizedCcy: number;
  valueChf: number;
  weight: number;
  priceEffectChf: number;
  fxEffectChf: number;
  unrealizedChf: number;
  realizedChf: number;
  incomeChf: number;
}

export interface CustodianHolding extends Holding {
  partyId: number;
  partyName: string;
}

export interface Position extends Holding {
  securityId: number;
  price: number;
  priceDate: string;
  priceSource: ValueSource;
  fx: number;
  fxDate: string | null;
  fxSource: ValueSource | null;
  byCustodian: CustodianHolding[];
}

export interface ClosedPosition {
  securityId: number;
  realizedChf: number;
  incomeChf: number;
}

export interface CashLine {
  partyId: number;
  partyName: string;
  currency: string;
  amount: number;
  valueChf: number;
  weight: number;
}

export interface PortfolioWarning {
  code: string;
  partyId: number | null;
  securityId: number | null;
  currency: string | null;
  date: string | null;
  amount: number | null;
}

export interface Portfolio {
  generatedAt: string;
  totals: PortfolioTotals;
  securityTypes: SecurityType[];
  securities: Security[];
  positions: Position[];
  closedPositions: ClosedPosition[];
  cash: CashLine[];
  warnings: PortfolioWarning[];
}

function requiredId(
  row: JsonObject,
  field: string
): number {
  const id =
    asNullableNumber(row[field]);

  if (id === null) {
    throw new ContractError(PORTFOLIO_FILE, `missing ${field}`);
  }

  return id;
}

function asNullableString(
  value: unknown
): string | null {
  return asString(value) || null;
}

function readSource(
  value: unknown
): ValueSource | null {
  return value === "market" || value === "transaction"
    ? value
    : null;
}

function readTotals(
  value: unknown
): PortfolioTotals {
  const row =
    asObject(value) ?? {};

  return {
    valueChf: asNumber(row.valueChf),
    securitiesChf: asNumber(row.securitiesChf),
    cashChf: asNumber(row.cashChf),
    priceEffectChf: asNumber(row.priceEffectChf),
    fxEffectChf: asNumber(row.fxEffectChf),
    unrealizedChf: asNumber(row.unrealizedChf),
    realizedChf: asNumber(row.realizedChf),
    incomeChf: asNumber(row.incomeChf),
    feesChf: asNumber(row.feesChf),
  };
}

function readTypeTotals(
  value: unknown
): SecurityTypeTotals | null {
  const row =
    asObject(value);

  return row
    ? {
        positions: asNumber(row.positions),
        valueChf: asNumber(row.valueChf),
        weight: asNumber(row.weight),
        priceEffectChf: asNumber(row.priceEffectChf),
        fxEffectChf: asNumber(row.fxEffectChf),
        unrealizedChf: asNumber(row.unrealizedChf),
      }
    : null;
}

function readSecurityType(
  value: unknown
): SecurityType {
  const row =
    asObject(value) ?? {};

  return {
    securityTypeId: requiredId(row, "securityTypeId"),
    label: asString(row.label),
    sortOrder: asNumber(row.sortOrder),
    totals: readTypeTotals(row.totals),
  };
}

function readSecurity(
  value: unknown
): Security {
  const row =
    asObject(value) ?? {};

  return {
    securityId: requiredId(row, "securityId"),
    label: asString(row.label),
    securityTypeId: asNullableNumber(row.securityTypeId),
    isin: asNullableString(row.isin),
    currency: asString(row.currency),
  };
}

function readHolding(
  row: JsonObject
): Holding {
  return {
    quantity: asNumber(row.quantity),
    avgPrice: asNumber(row.avgPrice),
    avgFx: asNumber(row.avgFx),
    unrealizedCcy: asNumber(row.unrealizedCcy),
    valueChf: asNumber(row.valueChf),
    weight: asNumber(row.weight),
    priceEffectChf: asNumber(row.priceEffectChf),
    fxEffectChf: asNumber(row.fxEffectChf),
    unrealizedChf: asNumber(row.unrealizedChf),
    realizedChf: asNumber(row.realizedChf),
    incomeChf: asNumber(row.incomeChf),
  };
}

function readCustodianHolding(
  value: unknown
): CustodianHolding {
  const row =
    asObject(value) ?? {};

  return {
    ...readHolding(row),
    partyId: requiredId(row, "partyId"),
    partyName: asString(row.partyName),
  };
}

function readPosition(
  value: unknown
): Position {
  const row =
    asObject(value) ?? {};

  return {
    ...readHolding(row),
    securityId: requiredId(row, "securityId"),
    price: asNumber(row.price),
    priceDate: asString(row.priceDate),
    priceSource: readSource(row.priceSource) ?? "transaction",
    fx: asNumber(row.fx, 1),
    fxDate: asNullableString(row.fxDate),
    fxSource: readSource(row.fxSource),
    byCustodian: asArray(row.byCustodian).map(readCustodianHolding),
  };
}

function readClosedPosition(
  value: unknown
): ClosedPosition {
  const row =
    asObject(value) ?? {};

  return {
    securityId: requiredId(row, "securityId"),
    realizedChf: asNumber(row.realizedChf),
    incomeChf: asNumber(row.incomeChf),
  };
}

function readCash(
  value: unknown
): CashLine {
  const row =
    asObject(value) ?? {};

  return {
    partyId: requiredId(row, "partyId"),
    partyName: asString(row.partyName),
    currency: asString(row.currency),
    amount: asNumber(row.amount),
    valueChf: asNumber(row.valueChf),
    weight: asNumber(row.weight),
  };
}

function readWarning(
  value: unknown
): PortfolioWarning {
  const row =
    asObject(value) ?? {};

  return {
    code: asString(row.code),
    partyId: asNullableNumber(row.partyId),
    securityId: asNullableNumber(row.securityId),
    currency: asNullableString(row.currency),
    date: asNullableString(row.date),
    amount: asNullableNumber(row.amount),
  };
}

export function readPortfolio(
  raw: unknown
): Portfolio {
  const root =
    asObject(raw);

  if (!root || root.version !== PORTFOLIO_VERSION) {
    throw new ContractError(
      PORTFOLIO_FILE,
      `unsupported version (expected ${PORTFOLIO_VERSION})`
    );
  }

  return {
    generatedAt: asString(root.generatedAt),
    totals: readTotals(root.totals),
    securityTypes: asArray(root.securityTypes).map(readSecurityType),
    securities: asArray(root.securities).map(readSecurity),
    positions: asArray(root.positions).map(readPosition),
    closedPositions: asArray(root.closedPositions).map(readClosedPosition),
    cash: asArray(root.cash).map(readCash),
    warnings: asArray(root.warnings).map(readWarning),
  };
}
