// Calculs Nova Crédit. Les dates sont des chaînes "AAAA-MM-JJ" (jour local, sans heure).
// Jours ouvrés : du lundi au samedi. Le dimanche ne compte jamais.

export type Iso = string;

const JOUR = 86_400_000;

export function versDate(iso: Iso): Date {
  const [a, m, j] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j));
}

export function versIso(d: Date): Iso {
  return d.toISOString().slice(0, 10);
}

export function aujourdhui(): Iso {
  const d = new Date();
  return versIso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
}

export function ajouterJours(iso: Iso, n: number): Iso {
  return versIso(new Date(versDate(iso).getTime() + n * JOUR));
}

export function estDimanche(iso: Iso): boolean {
  return versDate(iso).getUTCDay() === 0;
}

/** Jour ouvré suivant (le lendemain, ou le lundi si le lendemain est un dimanche). */
export function jourOuvreSuivant(iso: Iso): Iso {
  let d = ajouterJours(iso, 1);
  while (estDimanche(d)) d = ajouterJours(d, 1);
  return d;
}

/** Le même jour s'il est ouvré, sinon le suivant. */
export function jourOuvreOuSuivant(iso: Iso): Iso {
  return estDimanche(iso) ? jourOuvreSuivant(iso) : iso;
}

/** Date du n-ième jour ouvré en comptant `debut` comme jour 1. */
export function nIemeJourOuvre(debut: Iso, n: number): Iso {
  let d = jourOuvreOuSuivant(debut);
  for (let i = 1; i < n; i++) d = jourOuvreSuivant(d);
  return d;
}

/** Nombre de jours ouvrés de a à b inclus (0 si b < a). */
export function joursOuvresEntre(a: Iso, b: Iso): number {
  if (b < a) return 0;
  let n = 0;
  for (let d = a; d <= b; d = ajouterJours(d, 1)) if (!estDimanche(d)) n++;
  return n;
}

export function lundiDe(iso: Iso): Iso {
  const jour = versDate(iso).getUTCDay(); // 0 = dimanche
  const recul = jour === 0 ? 6 : jour - 1;
  return ajouterJours(iso, -recul);
}

export function joursDeLaSemaine(lundi: Iso): Iso[] {
  return [0, 1, 2, 3, 4, 5].map((i) => ajouterJours(lundi, i));
}

// ---------- Prêts ----------

export type Parametres = {
  taux_interet: number;
  taux_caution: number;
  taux_dime: number;
  jours_alerte: number;
};

export type LigneBareme = { montant: number; versement_jour: number };

export function conditionsPret(montant: number, versementJour: number, p: Parametres) {
  const total = Math.round(montant * (1 + p.taux_interet / 100));
  const caution = Math.round((montant * p.taux_caution) / 100);
  const nbJours = versementJour > 0 ? Math.ceil(total / versementJour) : 0;
  const dernier = total - versementJour * (nbJours - 1);
  return { total, caution, nbJours, dernierVersement: dernier, interet: total - montant };
}

export function versementDuBareme(montant: number, bareme: LigneBareme[]): number | null {
  const ligne = bareme.find((b) => b.montant === montant);
  return ligne ? ligne.versement_jour : null;
}

/** Dates d'un prêt à partir du jour du décaissement. */
export function datesPret(dateDecaissement: Iso, total: number, versementJour: number) {
  const debut = jourOuvreSuivant(dateDecaissement);
  const nb = Math.ceil(total / versementJour);
  return { date_debut: debut, date_fin_prevue: nIemeJourOuvre(debut, nb) };
}

export type PretResume = {
  id: string;
  client_id: string;
  statut: "prevu" | "en_cours" | "termine" | "annule";
  montant: number;
  taux_interet: number;
  total_du: number;
  versement_jour: number;
  caution: number;
  caution_payee: boolean;
  caution_rendue: boolean;
  caution_rendue_le: Iso | null;
  date_prevue: Iso | null;
  date_decaissement: Iso | null;
  date_debut: Iso | null;
  date_fin_prevue: Iso | null;
  deja_verse: number;
  date_soldee: Iso | null;
  notes: string | null;
  created_at: string;
  verse: number;
  dernier_versement: Iso | null;
};

export type EtatPret = {
  paye: number;
  reste: number;
  progression: number; // 0..1
  attendu: number; // ce qui aurait dû être payé jusqu'à hier
  retard: number; // montant en retard
  joursRetard: number; // en nombre de versements
  finEstimee: Iso | null;
  joursRestants: number; // versements restants
  solde: boolean;
};

/**
 * État d'un prêt à la date `jour`.
 * `payeAujourdhui` : vrai si le versement du jour est déjà noté (sinon on compte encore aujourd'hui comme jour à payer).
 */
export function etatPret(p: PretResume, jour: Iso, payeAujourdhui: boolean): EtatPret {
  const paye = p.deja_verse + p.verse;
  const reste = Math.max(0, p.total_du - paye);
  const solde = reste === 0;
  let attendu = 0;
  if (p.date_debut) {
    const hier = ajouterJours(jour, -1);
    attendu = Math.min(p.total_du, p.versement_jour * joursOuvresEntre(p.date_debut, hier));
  }
  const retard = Math.max(0, attendu - paye);
  const joursRestants = Math.ceil(reste / p.versement_jour);
  let finEstimee: Iso | null = null;
  if (solde) finEstimee = p.date_soldee ?? p.dernier_versement ?? null;
  else if (p.date_debut) {
    let depart = p.date_debut > jour ? p.date_debut : jour;
    if (depart === jour && (payeAujourdhui || estDimanche(jour))) depart = jourOuvreSuivant(jour);
    finEstimee = nIemeJourOuvre(depart, joursRestants);
  }
  return {
    paye,
    reste,
    progression: p.total_du ? Math.min(1, paye / p.total_du) : 0,
    attendu,
    retard,
    joursRetard: Math.ceil(retard / p.versement_jour),
    finEstimee,
    joursRestants,
    solde,
  };
}

/** Part de bénéfice (intérêt) contenue dans un versement. */
export function partBenefice(montantVerse: number, p: { montant: number; total_du: number }) {
  return p.total_du ? (montantVerse * (p.total_du - p.montant)) / p.total_du : 0;
}

// ---------- Cycles de 30 jours ouvrables ----------

export const JOURS_CYCLE = 30;

/** Bornes du cycle numéro `k` (0 = premier) qui commence au jour ouvré `debut`. */
export function bornesCycle(debut: Iso, k: number): { debut: Iso; fin: Iso } {
  const premier = nIemeJourOuvre(debut, k * JOURS_CYCLE + 1);
  return { debut: premier, fin: nIemeJourOuvre(premier, JOURS_CYCLE) };
}

/** Pour chaque jour de `debut` à `fin`, le numéro du cycle (un dimanche suit le samedi qui le précède). */
export function cyclesParJour(debut: Iso, fin: Iso): Map<Iso, { cycle: number; jour: number }> {
  const carte = new Map<Iso, { cycle: number; jour: number }>();
  let n = 0;
  for (let d = debut; d <= fin; d = ajouterJours(d, 1)) {
    if (!estDimanche(d)) n++;
    if (n === 0) continue;
    carte.set(d, { cycle: Math.floor((n - 1) / JOURS_CYCLE), jour: ((n - 1) % JOURS_CYCLE) + 1 });
  }
  return carte;
}
