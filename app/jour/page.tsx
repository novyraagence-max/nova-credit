"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { aujourdhui, ajouterJours, estDimanche, etatPret, type PretResume } from "@/lib/calculs";
import { chargerClients, chargerPrets, chargerVersements, noterVersement, parId, zonesDe, type Client } from "@/lib/donnees";
import { dLong, f, lireMontant } from "@/lib/format";
import { Chargement, Erreur, SelectZone, Vide } from "@/components/Ui";
import { IcCoche, IcGauche, IcDroite, IcRecherche } from "@/components/Icones";

export default function Jour() {
  const [jour, setJour] = useState(aujourdhui());
  const [clients, setClients] = useState<Map<string, Client> | null>(null);
  const [prets, setPrets] = useState<PretResume[]>([]);
  const [saisies, setSaisies] = useState<Record<string, number>>({});
  const [zone, setZone] = useState("");
  const [recherche, setRecherche] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try {
      const [c, p, v] = await Promise.all([chargerClients(), chargerPrets(["en_cours", "termine"]), chargerVersements(jour, jour)]);
      setClients(parId(c));
      const duJour = Object.fromEntries(v.map((x) => [x.pret_id, x.montant]));
      // Prêts concernés : en cours et commencés, ou soldés aujourd'hui même
      setPrets(p.filter((x) => x.date_debut && x.date_debut <= jour && (x.statut === "en_cours" || duJour[x.id] !== undefined)));
      setSaisies(duJour);
    } catch (e) {
      setErreur((e as Error).message);
    }
  }, [jour]);

  useEffect(() => {
    charger();
  }, [charger]);

  const lignes = useMemo(() => {
    if (!clients) return [];
    const q = recherche.trim().toLowerCase();
    return prets
      .map((p) => ({ p, c: clients.get(p.client_id)! }))
      .filter(({ c }) => c && (!zone || c.zone === zone) && (!q || c.nom.toLowerCase().includes(q)))
      .sort((a, b) => a.c.nom.localeCompare(b.c.nom, "fr"));
  }, [prets, clients, zone, recherche]);

  async function noter(p: PretResume, montant: number | null) {
    setEnCours(p.id);
    try {
      await noterVersement(p.id, jour, montant);
      setSaisies((s) => {
        const n = { ...s };
        if (montant) n[p.id] = montant;
        else delete n[p.id];
        return n;
      });
      const maj = await chargerPrets(["en_cours", "termine"]);
      setPrets((liste) => liste.map((x) => maj.find((m) => m.id === x.id) ?? x));
    } catch (e) {
      setErreur((e as Error).message);
    }
    setEnCours(null);
  }

  if (erreur) return <Erreur message={erreur} />;
  if (!clients) return <Chargement />;

  const total = lignes.reduce((s, { p }) => s + (saisies[p.id] ?? 0), 0);
  const nbPayes = lignes.filter(({ p }) => (saisies[p.id] ?? 0) > 0).length;
  const zones = zonesDe([...clients.values()]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titre-page">Versements du jour</h1>
          <div className="mt-2 flex items-center gap-1">
            <button className="btn-secondaire px-2" aria-label="Jour précédent" onClick={() => setJour(ajouterJours(jour, estDimanche(ajouterJours(jour, -1)) ? -2 : -1))}>
              <IcGauche />
            </button>
            <input type="date" className="champ w-auto" value={jour} onChange={(e) => e.target.value && setJour(e.target.value)} aria-label="Date" />
            <button className="btn-secondaire px-2" aria-label="Jour suivant" onClick={() => setJour(ajouterJours(jour, estDimanche(ajouterJours(jour, 1)) ? 2 : 1))}>
              <IcDroite />
            </button>
          </div>
          <p className="mt-1 text-[14px] text-gris first-letter:uppercase">{dLong(jour, true)}</p>
        </div>
        <div className="carte px-4 py-3 text-right">
          <p className="text-[13px] text-gris">Encaissé ce jour</p>
          <p className="chiffres font-titre text-2xl font-semibold text-foret">{f(total)}</p>
          <p className="text-[13px] text-gris">{nbPayes} sur {lignes.length} clients</p>
        </div>
      </div>

      {estDimanche(jour) && <p className="rounded-xl bg-retard-fond p-3 text-[14px] text-retard">C&apos;est un dimanche : normalement, pas de versement ce jour.</p>}

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Chercher un client</span>
          <IcRecherche className="pointer-events-none absolute top-3 left-3 size-5 text-gris" />
          <input className="champ pl-10" placeholder="Chercher un client" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        </label>
        <SelectZone zones={zones} valeur={zone} onChange={setZone} />
      </div>

      {lignes.length === 0 ? (
        <Vide>
          Aucun prêt en cours ce jour-là. <Link className="font-medium text-vert underline" href="/decaissements">Ajouter un décaissement</Link>
        </Vide>
      ) : (
        <ul className="flex flex-col gap-2">
          {lignes.map(({ p, c }) => (
            <LigneJour key={p.id} p={p} c={c} jour={jour} montant={saisies[p.id]} occupe={enCours === p.id} onNoter={(m) => noter(p, m)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function LigneJour({
  p,
  c,
  jour,
  montant,
  occupe,
  onNoter,
}: {
  p: PretResume;
  c: Client;
  jour: string;
  montant: number | undefined;
  occupe: boolean;
  onNoter: (m: number | null) => void;
}) {
  const e = etatPret(p, jour, montant !== undefined);
  const [texte, setTexte] = useState(montant ? String(montant) : "");
  useEffect(() => setTexte(montant ? String(montant) : ""), [montant]);
  const resteAvant = e.reste + (montant ?? 0);
  const habituel = Math.min(p.versement_jour, resteAvant);
  const paye = (montant ?? 0) > 0;

  return (
    <li className={`carte flex flex-wrap items-center gap-3 p-3 ${paye ? "border-menthe bg-menthe-pale/30" : ""}`}>
      <Link href={`/clients/${c.id}`} className="min-w-40 flex-1">
        <span className="font-medium">{c.nom}</span>
        <span className="block text-[13px] text-gris">
          {e.solde ? <span className="font-medium text-vert">Fin · prêt soldé</span> : <>Reste {f(e.reste)}</>}
          {e.retard > 0 && <span className="ml-2 text-retard">retard {f(e.retard)}</span>}
        </span>
      </Link>
      <div className="flex items-center gap-2">
        <button
          className={paye && montant === habituel ? "btn-principal" : "btn-secondaire"}
          disabled={occupe || habituel <= 0}
          onClick={() => onNoter(paye && montant === habituel ? null : habituel)}
          aria-pressed={paye && montant === habituel}
        >
          <IcCoche className="size-4" /> {f(habituel)}
        </button>
        <input
          className="champ chiffres w-28 text-right"
          inputMode="numeric"
          placeholder="Autre"
          aria-label={`Montant versé par ${c.nom}`}
          value={texte}
          disabled={occupe}
          onChange={(ev) => setTexte(ev.target.value)}
          onBlur={() => {
            const m = lireMontant(texte);
            if ((m ?? 0) !== (montant ?? 0)) onNoter(m);
          }}
          onKeyDown={(ev) => ev.key === "Enter" && (ev.target as HTMLInputElement).blur()}
        />
      </div>
    </li>
  );
}
