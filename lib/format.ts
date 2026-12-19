import { versDate, type Iso } from "./calculs";

/** 38000 → "38 000 F" */
export function f(n: number | null | undefined, unite = true): string {
  const v = Math.round(n ?? 0);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (v < 0 ? "-" : "") + s + (unite ? " F" : "");
}

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const JOURS_COURTS = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** "16/11/2026" */
export function d(iso: Iso | null | undefined): string {
  if (!iso) return "—";
  const [a, m, j] = iso.split("-");
  return `${j}/${m}/${a}`;
}

/** "lun 16/11" */
export function dCourt(iso: Iso | null | undefined): string {
  if (!iso) return "—";
  const x = versDate(iso);
  const [, m, j] = iso.split("-");
  return `${JOURS_COURTS[x.getUTCDay()]} ${j}/${m}`;
}

/** "lundi 16 novembre" */
export function dLong(iso: Iso | null | undefined, annee = false): string {
  if (!iso) return "—";
  const x = versDate(iso);
  return `${JOURS[x.getUTCDay()]} ${x.getUTCDate()} ${MOIS[x.getUTCMonth()]}${annee ? " " + x.getUTCFullYear() : ""}`;
}

export function nomJour(iso: Iso): string {
  const s = JOURS[versDate(iso).getUTCDay()];
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function moisAnnee(iso: Iso): string {
  const x = versDate(iso);
  const s = MOIS[x.getUTCMonth()];
  return `${s.charAt(0).toUpperCase() + s.slice(1)} ${x.getUTCFullYear()}`;
}

/** Lit un montant tapé ("2 500", "2500", "2.500") */
export function lireMontant(s: string): number | null {
  const t = s.replace(/[\s.,F]/gi, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}
