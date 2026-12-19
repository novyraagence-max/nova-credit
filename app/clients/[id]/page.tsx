"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { aujourdhui, etatPret, type PretResume } from "@/lib/calculs";
import { chargerPrets, chargerVersementsPret, type Client, type Versement } from "@/lib/donnees";
import { d, dLong, f } from "@/lib/format";
import { compresserPhoto } from "@/lib/photo";
import { FormPret } from "@/components/FormPret";
import { Chargement, Erreur, Progression, Vide } from "@/components/Ui";
import { IcCamera, IcGauche, IcPlus } from "@/components/Icones";

type Decharge = { id: string; pret_id: string | null; chemin: string; legende: string | null; created_at: string; url?: string };

const STATUT: Record<PretResume["statut"], [string, string]> = {
  prevu: ["Prévu", "badge-neutre"],
  en_cours: ["En cours", "badge-ok"],
  termine: ["Terminé", "badge-ok"],
  annule: ["Annulé", "badge-neutre"],
};

export default function FicheClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [client, setClient] = useState<Client | null>(null);
  const [prets, setPrets] = useState<PretResume[]>([]);
  const [decharges, setDecharges] = useState<Decharge[]>([]);
  const [nouveauPret, setNouveauPret] = useState(false);
  const [edition, setEdition] = useState(false);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    try {
      const [c, p, dc] = await Promise.all([
        supabase.from("clients").select("*").eq("id", id).single(),
        chargerPrets(),
        supabase.from("decharges").select("*").eq("client_id", id).order("created_at", { ascending: false }),
      ]);
      if (c.error) throw new Error("Client introuvable.");
      setClient(c.data as Client);
      setPrets(p.filter((x) => x.client_id === id && x.statut !== "annule").sort((a, b) => (a.created_at > b.created_at ? -1 : 1)));
      const liste = (dc.data ?? []) as Decharge[];
      if (liste.length) {
        const s = await supabase.storage.from("decharges").createSignedUrls(liste.map((x) => x.chemin), 3600);
        const urls = new Map((s.data ?? []).map((u) => [u.path, u.signedUrl]));
        liste.forEach((x) => (x.url = urls.get(x.chemin) ?? undefined));
      }
      setDecharges(liste);
    } catch (e) {
      setErreur((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    charger();
  }, [charger]);

  if (erreur) return <Erreur message={erreur} />;
  if (!client) return <Chargement />;

  async function supprimerClient() {
    if (!client) return;
    if (!confirm(`Supprimer définitivement ${client.nom}, ses prêts, ses versements et ses décharges ?`)) return;
    const chemins = decharges.map((x) => x.chemin);
    if (chemins.length) await supabase.storage.from("decharges").remove(chemins);
    await supabase.from("clients").delete().eq("id", client.id);
    router.replace("/clients");
  }

  return (
    <div className="flex flex-col gap-6">
      <Link href="/clients" className="inline-flex items-center gap-1 self-start text-[14px] font-medium text-vert">
        <IcGauche className="size-4" /> Clients
      </Link>

      {edition ? (
        <EditionClient client={client} onFini={() => { setEdition(false); charger(); }} />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="titre-page">{client.nom}</h1>
            <p className="text-[15px] text-gris">
              Zone {client.zone}
              {client.telephone && (
                <>
                  {" · "}
                  <a className="font-medium text-vert" href={`tel:${client.telephone}`}>{client.telephone}</a>
                </>
              )}
              {client.adresse ? ` · ${client.adresse}` : ""}
            </p>
            {client.notes && <p className="mt-1 text-[14px] text-gris">{client.notes}</p>}
          </div>
          <div className="flex gap-2">
            <button className="btn-secondaire" onClick={() => setEdition(true)}>Modifier</button>
            <button className="btn-principal" onClick={() => setNouveauPret(true)}>
              <IcPlus /> Nouveau prêt
            </button>
          </div>
        </div>
      )}

      {nouveauPret && (
        <section className="carte p-4 md:p-6">
          <h2 className="titre-section mb-4">Nouveau prêt pour {client.nom}</h2>
          <FormPret clientFixe={client} onFini={() => { setNouveauPret(false); charger(); }} onAnnuler={() => setNouveauPret(false)} />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="titre-section">Prêts</h2>
        {prets.length === 0 ? <Vide>Aucun prêt pour ce client.</Vide> : prets.map((p) => <CartePret key={p.id} p={p} onChange={charger} />)}
      </section>

      <Decharges client={client} prets={prets} decharges={decharges} onChange={charger} />

      <div className="border-t border-bord pt-6">
        <button className="btn-danger" onClick={supprimerClient}>Supprimer ce client</button>
      </div>
    </div>
  );
}

function CartePret({ p, onChange }: { p: PretResume; onChange: () => void }) {
  const [versements, setVersements] = useState<Versement[] | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const jour = aujourdhui();
  const e = p.statut === "en_cours" || p.statut === "termine" ? etatPret(p, jour, false) : null;

  async function maj(champs: Record<string, unknown>) {
    await supabase.from("prets").update(champs).eq("id", p.id);
    onChange();
  }

  async function basculer() {
    if (!ouvert && !versements) setVersements(await chargerVersementsPret(p.id));
    setOuvert(!ouvert);
  }

  const [libelle, classe] = STATUT[p.statut];

  return (
    <article className="carte flex flex-col gap-4 p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="chiffres font-titre text-2xl font-semibold text-foret">{f(p.montant)}</p>
          <p className="text-[14px] text-gris">
            Rendra {f(p.total_du)} · {f(p.versement_jour)} par jour
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className={classe}>{libelle}</span>
          {e && e.retard > 0 && <span className={e.joursRetard >= 3 ? "badge-probleme" : "badge-retard"}>Retard {f(e.retard)} · {e.joursRetard} j</span>}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[14px] sm:grid-cols-4">
        <div>
          <dt className="text-[13px] text-gris">{p.statut === "prevu" ? "Décaissement prévu" : "Décaissé le"}</dt>
          <dd className="font-medium">{d(p.statut === "prevu" ? p.date_prevue : p.date_decaissement)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-gris">Premier versement</dt>
          <dd className="font-medium">{d(p.date_debut)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-gris">Fin prévue</dt>
          <dd className="font-medium">{d(p.date_fin_prevue)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-gris">{p.statut === "termine" ? "Fini le" : "Fin estimée"}</dt>
          <dd className={`font-medium ${e && p.date_fin_prevue && e.finEstimee && e.finEstimee > p.date_fin_prevue ? "text-retard" : ""}`}>{d(e?.finEstimee ?? null)}</dd>
        </div>
      </dl>

      {e && (
        <div className="flex flex-col gap-1.5">
          <Progression valeur={e.progression} />
          <p className="text-[14px] text-gris">
            Payé <span className="chiffres font-medium text-encre">{f(e.paye)}</span> · reste <span className="chiffres font-medium text-encre">{f(e.reste)}</span>
            {!e.solde && ` · ${e.joursRestants} versement${e.joursRestants > 1 ? "s" : ""}`}
            {p.deja_verse > 0 && ` · dont ${f(p.deja_verse)} repris des fiches papier`}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-xl bg-fond p-3">
        <p className="text-[14px] font-medium">Caution : {f(p.caution)}</p>
        <label className="flex min-h-10 items-center gap-3 text-[15px]">
          <input type="checkbox" className="size-5 accent-[#0B3D2E]" checked={p.caution_payee} onChange={(ev) => maj({ caution_payee: ev.target.checked })} />
          Payée par le client
        </label>
        <label className="flex min-h-10 items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="size-5 accent-[#0B3D2E]"
            checked={p.caution_rendue}
            disabled={!p.caution_payee}
            onChange={(ev) => maj({ caution_rendue: ev.target.checked, caution_rendue_le: ev.target.checked ? jour : null })}
          />
          Rendue au client {p.caution_rendue && p.caution_rendue_le ? `le ${d(p.caution_rendue_le)}` : ""}
        </label>
        {p.statut === "termine" && p.caution_payee && !p.caution_rendue && <p className="text-[13px] font-medium text-retard">Le prêt est fini : la caution est à rendre.</p>}
      </div>

      {(p.statut === "en_cours" || p.statut === "termine") && (
        <div>
          <button className="text-[14px] font-medium text-vert" onClick={basculer} aria-expanded={ouvert}>
            {ouvert ? "Masquer les versements" : "Voir les versements"}
          </button>
          {ouvert && versements && (
            <ul className="mt-2 max-h-72 divide-y divide-bord overflow-y-auto rounded-xl border border-bord">
              {versements.length === 0 && <li className="p-3 text-[14px] text-gris">Aucun versement noté.</li>}
              {versements.map((v) => (
                <li key={v.id} className="flex justify-between px-3 py-2 text-[14px]">
                  <span className="first-letter:uppercase">{dLong(v.date)}</span>
                  <span className="chiffres font-medium">{f(v.montant)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex justify-end">
        <button
          className="text-[13px] text-probleme hover:underline"
          onClick={async () => {
            if (!confirm("Supprimer ce prêt et tous ses versements ? (en cas d'erreur de saisie)")) return;
            await supabase.from("prets").delete().eq("id", p.id);
            onChange();
          }}
        >
          Supprimer ce prêt
        </button>
      </div>
    </article>
  );
}

function Decharges({ client, prets, decharges, onChange }: { client: Client; prets: PretResume[]; decharges: Decharge[]; onChange: () => void }) {
  const entree = useRef<HTMLInputElement>(null);
  const [legende, setLegende] = useState("");
  const [pretId, setPretId] = useState(prets[0]?.id ?? "");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    if (!pretId && prets[0]) setPretId(prets[0].id);
  }, [prets, pretId]);

  async function envoyer(fichiers: FileList | null) {
    if (!fichiers?.length) return;
    setEnvoi(true);
    setErreur("");
    try {
      for (const fichier of Array.from(fichiers)) {
        const blob = await compresserPhoto(fichier);
        const chemin = `${client.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const up = await supabase.storage.from("decharges").upload(chemin, blob, { contentType: "image/jpeg" });
        if (up.error) throw new Error(up.error.message);
        const ins = await supabase.from("decharges").insert({ client_id: client.id, pret_id: pretId || null, chemin, legende: legende.trim() || null });
        if (ins.error) throw new Error(ins.error.message);
      }
      setLegende("");
      onChange();
    } catch (e) {
      setErreur((e as Error).message);
    }
    setEnvoi(false);
    if (entree.current) entree.current.value = "";
  }

  async function supprimer(x: Decharge) {
    if (!confirm("Supprimer cette photo de décharge ?")) return;
    await supabase.storage.from("decharges").remove([x.chemin]);
    await supabase.from("decharges").delete().eq("id", x.id);
    onChange();
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="titre-section">Décharges</h2>
      <div className="carte flex flex-col gap-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="etiquette" htmlFor="leg">Légende (facultatif)</label>
            <input id="leg" className="champ" placeholder="Ex. décharge du décaissement" value={legende} onChange={(e) => setLegende(e.target.value)} />
          </div>
          {prets.length > 0 && (
            <div>
              <label className="etiquette" htmlFor="lp">Prêt concerné</label>
              <select id="lp" className="champ" value={pretId} onChange={(e) => setPretId(e.target.value)}>
                {prets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {f(p.montant)} · {d(p.date_decaissement ?? p.date_prevue)}
                  </option>
                ))}
                <option value="">Aucun</option>
              </select>
            </div>
          )}
        </div>
        <input ref={entree} type="file" accept="image/*" capture="environment" multiple className="sr-only" id="photo" onChange={(e) => envoyer(e.target.files)} />
        <label htmlFor="photo" className={`btn-principal cursor-pointer self-start ${envoi ? "pointer-events-none opacity-50" : ""}`}>
          <IcCamera /> {envoi ? "Envoi de la photo…" : "Prendre une photo de la décharge"}
        </label>
        {erreur && <Erreur message={erreur} />}
      </div>

      {decharges.length === 0 ? (
        <Vide>Aucune décharge enregistrée.</Vide>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {decharges.map((x) => {
            const pret = prets.find((p) => p.id === x.pret_id);
            return (
              <li key={x.id} className="carte overflow-hidden">
                <a href={x.url} target="_blank" rel="noreferrer" className="block aspect-[3/4] bg-fond">
                  {x.url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={x.url} alt={x.legende ?? `Décharge de ${client.nom}`} className="size-full object-cover" loading="lazy" />
                  )}
                </a>
                <div className="flex items-start justify-between gap-2 p-2.5">
                  <p className="text-[13px] leading-snug">
                    {x.legende && <span className="block font-medium">{x.legende}</span>}
                    <span className="text-gris">
                      {d(x.created_at.slice(0, 10))}
                      {pret ? ` · prêt ${f(pret.montant)}` : ""}
                    </span>
                  </p>
                  <button className="shrink-0 text-[13px] text-probleme" onClick={() => supprimer(x)} aria-label="Supprimer la photo">
                    Suppr.
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function EditionClient({ client, onFini }: { client: Client; onFini: () => void }) {
  const [v, setV] = useState({ nom: client.nom, telephone: client.telephone ?? "", zone: client.zone, adresse: client.adresse ?? "", notes: client.notes ?? "" });
  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    await supabase
      .from("clients")
      .update({ nom: v.nom.trim(), telephone: v.telephone.trim() || null, zone: v.zone.trim() || "Mixte", adresse: v.adresse.trim() || null, notes: v.notes.trim() || null })
      .eq("id", client.id);
    onFini();
  }
  const champ = (k: keyof typeof v, label: string, type = "text") => (
    <div>
      <label className="etiquette" htmlFor={`e-${k}`}>{label}</label>
      <input id={`e-${k}`} type={type} className="champ" value={v[k]} required={k === "nom"} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </div>
  );
  return (
    <form onSubmit={enregistrer} className="carte grid gap-3 p-4 sm:grid-cols-2">
      {champ("nom", "Nom et prénoms")}
      {champ("telephone", "Téléphone", "tel")}
      {champ("zone", "Zone")}
      {champ("adresse", "Adresse / repère")}
      <div className="sm:col-span-2">{champ("notes", "Notes")}</div>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-principal">Enregistrer</button>
        <button type="button" className="btn-secondaire" onClick={onFini}>Annuler</button>
      </div>
    </form>
  );
}
