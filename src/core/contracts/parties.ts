import {
  asArray,
  asBoolean,
  asNumber,
  asObject,
  asString,
  type JsonObject,
} from "@/core/contracts/read";

/* =========================
   Export settings/parties.json

   Contrat : ../Backend/docs/parties-contract.md, § 2 ; lu tel
   quel par l'iPhone (contrat mobile, § 5 ; contrat
   documents 2, § 5.2). Partagé par les modules : commerçant
   d'Expenses, partie d'un document de Documents. Seuls les
   champs utiles sont gardés : id, label, typeId, generic,
   aliases, usage.allocations (tri : les plus utilisées
   d'abord, puis par libellé).

   Toutes les parties sont gardées, dossiers d'archives
   compris (types -1 Various et -2 Tourism : partie des
   documents de ces dossiers). Le choix du commerçant
   (Expenses) écarte lui-même les réservées et les dossiers.

   La copie gardée sur l'iPhone a la même forme, réduite à
   ces champs : le même lecteur sert aux deux.
========================= */

export const PARTIES_FOLDER = "settings";

export const PARTIES_FILE = "parties.json";

/* Parties réservées : -1 (N/A) et 0 (To assign). */
export const RESERVED_PARTY_IDS = [-1, 0];

/* Types des dossiers d'archives : -1 (Various) et -2 (Tourism). */
export const ARCHIVE_FOLDER_TYPE_IDS = [-1, -2];

export interface Party {
  id: number;
  label: string;
  typeId: number;
  generic: boolean;
  aliases: string[];

  /* Nombre d'allocations qui l'utilisent. */
  allocations: number;
}

/* Parties, les plus utilisées d'abord ; fichier illisible : liste vide. */
export function readParties(
  raw: unknown
): Party[] {
  return asArray(asObject(raw)?.parties)
    .map(asObject)
    .filter((party): party is JsonObject => party !== null)
    .map(party => ({
      id: asNumber(party.id, Number.NaN),
      label: asString(party.label).trim(),
      typeId: asNumber(party.typeId),
      generic: asBoolean(party.generic),
      aliases: asArray(party.aliases)
        .filter((alias): alias is string => typeof alias === "string" && alias.trim() !== ""),
      allocations: asNumber(asObject(party.usage)?.allocations),
    }))
    .filter(party => Number.isInteger(party.id) && party.label !== "")
    .sort((a, b) => b.allocations - a.allocations || a.label.localeCompare(b.label));
}

/* Copie réduite gardée sur l'iPhone, relue par readParties. */
export function partiesCache(
  parties: Party[]
): { parties: JsonObject[] } {
  return {
    parties: parties.map(party => ({
      id: party.id,
      label: party.label,
      typeId: party.typeId,
      generic: party.generic,
      aliases: party.aliases,
      usage: { allocations: party.allocations },
    })),
  };
}
