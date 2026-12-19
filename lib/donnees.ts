import { supabase } from "./supabase";
import type { Iso, LigneBareme, Parametres, PretResume } from "./calculs";

export type Client = {
  id: string;
  nom: string;
  telephone: string | null;
  zone: string;
  adresse: string | null;
  notes: string | null;
  created_at: string;
};

export type Versement = { id: string; pret_id: string; date: Iso; montant: number };

export const PARAMS_DEFAUT: Parametres = { taux_interet: 30, taux_caution: 10, taux_dime: 10, jours_alerte: 3 };

function verifier<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export async function chargerParametres(): Promise<Parametres> {
  const r = await supabase.from("parametres").select("taux_interet, taux_caution, taux_dime, jours_alerte").eq("id", 1).maybeSingle();
  const p = verifier(r);
  return p
    ? {
        taux_interet: Number(p.taux_interet),
        taux_caution: Number(p.taux_caution),
        taux_dime: Number(p.taux_dime),
        jours_alerte: Number(p.jours_alerte),
      }
    : PARAMS_DEFAUT;
}

export async function chargerBareme(): Promise<LigneBareme[]> {
  return verifier(await supabase.from("bareme").select("montant, versement_jour").order("montant"));
}

export async function chargerClients(): Promise<Client[]> {
  const tous: Client[] = [];
  for (let de = 0; ; de += 1000) {
    const lot = verifier(await supabase.from("clients").select("*").order("nom").range(de, de + 999));
    tous.push(...(lot as Client[]));
    if (lot.length < 1000) break;
  }
  return tous;
}

export async function chargerPrets(statuts?: PretResume["statut"][]): Promise<PretResume[]> {
  const tous: PretResume[] = [];
  for (let de = 0; ; de += 1000) {
    let q = supabase.from("prets_resume").select("*").order("created_at").range(de, de + 999);
    if (statuts) q = q.in("statut", statuts);
    const lot = verifier(await q) as PretResume[];
    tous.push(...lot);
    if (lot.length < 1000) break;
  }
  return tous;
}

export async function chargerVersements(debut: Iso, fin: Iso, pretIds?: string[]): Promise<Versement[]> {
  const tous: Versement[] = [];
  for (let de = 0; ; de += 1000) {
    let q = supabase.from("versements").select("id, pret_id, date, montant").gte("date", debut).lte("date", fin).order("date").range(de, de + 999);
    if (pretIds) q = q.in("pret_id", pretIds);
    const lot = verifier(await q) as Versement[];
    tous.push(...lot);
    if (lot.length < 1000) break;
  }
  return tous;
}

export async function chargerVersementsPret(pretId: string): Promise<Versement[]> {
  return verifier(await supabase.from("versements").select("id, pret_id, date, montant").eq("pret_id", pretId).order("date")) as Versement[];
}

export async function verseAvant(jour: Iso): Promise<Map<string, number>> {
  const lignes = verifier(await supabase.rpc("verse_avant", { jour })) as { pret_id: string; total: number }[];
  return new Map(lignes.map((l) => [l.pret_id, l.total]));
}

/** Note (ou efface si montant = null/0) le versement d'un prêt pour un jour, puis met à jour son statut. */
export async function noterVersement(pretId: string, date: Iso, montant: number | null) {
  if (!montant) {
    verifier(await supabase.from("versements").delete().eq("pret_id", pretId).eq("date", date));
  } else {
    verifier(await supabase.from("versements").upsert({ pret_id: pretId, date, montant }, { onConflict: "pret_id,date" }));
  }
  await actualiserStatut(pretId);
}

export async function actualiserStatut(pretId: string) {
  const p = verifier(await supabase.from("prets_resume").select("*").eq("id", pretId).single()) as PretResume;
  if (p.statut !== "en_cours" && p.statut !== "termine") return;
  const solde = p.deja_verse + p.verse >= p.total_du;
  if (solde && p.statut !== "termine") {
    verifier(await supabase.from("prets").update({ statut: "termine", date_soldee: p.dernier_versement }).eq("id", pretId));
  } else if (!solde && p.statut === "termine") {
    verifier(await supabase.from("prets").update({ statut: "en_cours", date_soldee: null }).eq("id", pretId));
  } else if (solde && p.date_soldee !== p.dernier_versement) {
    verifier(await supabase.from("prets").update({ date_soldee: p.dernier_versement }).eq("id", pretId));
  }
}

export function parId<T extends { id: string }>(liste: T[]): Map<string, T> {
  return new Map(liste.map((x) => [x.id, x]));
}

export function zonesDe(clients: Client[]): string[] {
  return [...new Set(clients.map((c) => c.zone || "Mixte"))].sort((a, b) => a.localeCompare(b, "fr"));
}

/** Premier jour du premier cycle de 30 jours ouvrables : le réglage, sinon la date du premier décaissement. */
export async function chargerDebutCycles(): Promise<{ debut: Iso | null; regle: boolean }> {
  const r = verifier(await supabase.from("parametres").select("debut_cycles").eq("id", 1).maybeSingle()) as { debut_cycles: Iso | null } | null;
  if (r?.debut_cycles) return { debut: r.debut_cycles, regle: true };
  const p = verifier(
    await supabase.from("prets").select("date_decaissement").not("date_decaissement", "is", null).neq("statut", "annule").order("date_decaissement").limit(1),
  ) as { date_decaissement: Iso }[];
  return { debut: p[0]?.date_decaissement ?? null, regle: false };
}
