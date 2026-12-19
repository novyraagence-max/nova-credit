"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { aujourdhui, etatPret, type PretResume } from "@/lib/calculs";
import { chargerClients, chargerPrets, zonesDe, type Client } from "@/lib/donnees";
import { d, f } from "@/lib/format";
import { Chargement, Erreur, Progression, SelectZone, Vide } from "@/components/Ui";
import { IcPlus, IcRecherche } from "@/components/Icones";

type Filtre = "tous" | "en_cours" | "retard" | "termine";

export default function Clients() {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [prets, setPrets] = useState<PretResume[]>([]);
  const [recherche, setRecherche] = useState("");
  const [zone, setZone] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [ajout, setAjout] = useState(false);
  const [erreur, setErreur] = useState("");
  const jour = aujourdhui();

  async function charger() {
    try {
      const [c, p] = await Promise.all([chargerClients(), chargerPrets()]);
      setClients(c);
      setPrets(p);
    } catch (e) {
      setErreur((e as Error).message);
    }
  }
  useEffect(() => {
    charger();
  }, []);

  const lignes = useMemo(() => {
    if (!clients) return [];
    const q = recherche.trim().toLowerCase();
    return clients
      .map((c) => {
        const sesPrets = prets.filter((p) => p.client_id === c.id && p.statut !== "annule");
        const actuel = sesPrets.find((p) => p.statut === "en_cours") ?? sesPrets.find((p) => p.statut === "prevu") ?? sesPrets.at(-1);
        const etat = actuel && actuel.statut === "en_cours" ? etatPret(actuel, jour, false) : null;
        return { c, actuel, etat, nb: sesPrets.length };
      })
      .filter(({ c, actuel, etat }) => {
        if (zone && c.zone !== zone) return false;
        if (q && !c.nom.toLowerCase().includes(q) && !(c.telephone ?? "").includes(q)) return false;
        if (filtre === "en_cours") return actuel?.statut === "en_cours";
        if (filtre === "retard") return !!etat && etat.retard > 0;
        if (filtre === "termine") return actuel?.statut === "termine";
        return true;
      });
  }, [clients, prets, recherche, zone, filtre, jour]);

  if (erreur) return <Erreur message={erreur} />;
  if (!clients) return <Chargement />;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titre-page">Clients</h1>
          <p className="text-[14px] text-gris">{clients.length} client{clients.length > 1 ? "s" : ""}</p>
        </div>
        <button className="btn-principal" onClick={() => setAjout(!ajout)}>
          <IcPlus /> Nouveau client
        </button>
      </div>

      {ajout && <NouveauClient zones={zonesDe(clients)} onFini={() => { setAjout(false); charger(); }} />}

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Chercher</span>
          <IcRecherche className="pointer-events-none absolute top-3 left-3 size-5 text-gris" />
          <input className="champ pl-10" placeholder="Nom ou téléphone" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        </label>
        <SelectZone zones={zonesDe(clients)} valeur={zone} onChange={setZone} />
      </div>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["tous", "Tous"],
            ["en_cours", "En cours"],
            ["retard", "En retard"],
            ["termine", "Terminés"],
          ] as [Filtre, string][]
        ).map(([v, t]) => (
          <button
            key={v}
            className={`min-h-10 rounded-full border px-4 text-[14px] font-medium ${filtre === v ? "border-foret bg-foret text-white" : "border-bord bg-surface text-gris"}`}
            onClick={() => setFiltre(v)}
            aria-pressed={filtre === v}
          >
            {t}
          </button>
        ))}
      </div>

      {lignes.length === 0 ? (
        <Vide>Aucun client ne correspond.</Vide>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lignes.map(({ c, actuel, etat }) => (
            <li key={c.id}>
              <Link href={`/clients/${c.id}`} className="carte flex h-full flex-col gap-2 p-4 hover:border-vert">
                <div className="flex items-start justify-between gap-2">
                  <span>
                    <span className="font-titre text-lg font-semibold text-titre">{c.nom}</span>
                    <span className="block text-[13px] text-gris">
                      {c.zone}
                      {c.telephone ? ` · ${c.telephone}` : ""}
                    </span>
                  </span>
                  {actuel?.statut === "prevu" && <span className="badge-neutre">Prévu</span>}
                  {actuel?.statut === "termine" && <span className="badge-ok">Terminé</span>}
                  {etat && (etat.retard > 0 ? <span className={etat.joursRetard >= 3 ? "badge-probleme" : "badge-retard"}>Retard {f(etat.retard)}</span> : <span className="badge-ok">À jour</span>)}
                </div>
                {actuel && etat && (
                  <>
                    <Progression valeur={etat.progression} />
                    <p className="text-[13px] text-gris">
                      Reste <span className="chiffres font-medium text-encre">{f(etat.reste)}</span> sur {f(actuel.total_du)} · fin {d(etat.finEstimee)}
                    </p>
                  </>
                )}
                {actuel?.statut === "termine" && actuel.caution_payee && !actuel.caution_rendue && <p className="text-[13px] font-medium text-retard">Caution {f(actuel.caution)} à rendre</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NouveauClient({ zones, onFini }: { zones: string[]; onFini: () => void }) {
  const [v, setV] = useState({ nom: "", telephone: "", zone: "Mixte", adresse: "" });
  const [erreur, setErreur] = useState("");
  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const r = await supabase.from("clients").insert({
      nom: v.nom.trim(),
      telephone: v.telephone.trim() || null,
      zone: v.zone.trim() || "Mixte",
      adresse: v.adresse.trim() || null,
    });
    if (r.error) setErreur(r.error.message);
    else onFini();
  }
  return (
    <form onSubmit={enregistrer} className="carte grid gap-3 p-4 sm:grid-cols-2">
      <div>
        <label className="etiquette" htmlFor="n-nom">Nom et prénoms</label>
        <input id="n-nom" className="champ" required value={v.nom} onChange={(e) => setV({ ...v, nom: e.target.value })} />
      </div>
      <div>
        <label className="etiquette" htmlFor="n-tel">Téléphone</label>
        <input id="n-tel" className="champ" type="tel" value={v.telephone} onChange={(e) => setV({ ...v, telephone: e.target.value })} />
      </div>
      <div>
        <label className="etiquette" htmlFor="n-zone">Zone</label>
        <input id="n-zone" className="champ" list="n-zones" value={v.zone} onChange={(e) => setV({ ...v, zone: e.target.value })} />
        <datalist id="n-zones">
          {zones.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      </div>
      <div>
        <label className="etiquette" htmlFor="n-adr">Adresse / repère</label>
        <input id="n-adr" className="champ" value={v.adresse} onChange={(e) => setV({ ...v, adresse: e.target.value })} />
      </div>
      {erreur && <p className="text-probleme sm:col-span-2">{erreur}</p>}
      <div className="sm:col-span-2">
        <button className="btn-principal">Enregistrer le client</button>
      </div>
    </form>
  );
}
