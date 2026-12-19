"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { JOURS_CYCLE, aujourdhui, bornesCycle, cyclesParJour, etatPret, jourOuvreOuSuivant, joursOuvresEntre, lundiDe, type Parametres, type PretResume } from "@/lib/calculs";
import { chargerClients, chargerDebutCycles, chargerParametres, chargerPrets, chargerVersements, parId, type Client, type Versement } from "@/lib/donnees";
import { d, dCourt, dLong, f, lireMontant } from "@/lib/format";
import { Chargement, Chiffre, Erreur, Vide } from "@/components/Ui";
import { IcCloche, IcJour } from "@/components/Icones";
import { Alertes } from "@/components/Alertes";

type Donnees = {
  params: Parametres;
  clients: Map<string, Client>;
  prets: PretResume[];
  semaine: Versement[];
  beneficeMois: number;
  cycle: { numero: number; jour: number } | null;
  beneficeTotal: number;
  dimesVersees: number;
  prevus: number;
};

export default function Accueil() {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState("");
  const jour = aujourdhui();
  const lundi = lundiDe(jour);

  const charger = useCallback(async () => {
    try {
      const { debut } = await chargerDebutCycles();
      const depart = debut ? jourOuvreOuSuivant(debut) : null;
      const pos = depart && depart <= jour ? cyclesParJour(depart, jour).get(jour)! : null;
      const debutCycle = depart && pos ? bornesCycle(depart, pos.cycle).debut : jour;
      const [params, clients, prets, semaine, bm, bt, dimes] = await Promise.all([
        chargerParametres(),
        chargerClients(),
        chargerPrets(["en_cours", "termine", "prevu"]),
        chargerVersements(lundi, jour),
        supabase.rpc("benefices_par_jour", { debut: debutCycle, fin: jour }),
        supabase.rpc("benefices_par_jour", { debut: "2000-01-01", fin: jour }),
        supabase.from("dimes_versees").select("montant"),
      ]);
      const somme = (r: { data: { benefice: number }[] | null }) => (r.data ?? []).reduce((s, l) => s + Number(l.benefice), 0);
      setDonnees({
        params,
        clients: parId(clients),
        prets: prets.filter((p) => p.statut !== "prevu"),
        semaine,
        beneficeMois: pos ? somme(bm) : 0,
        cycle: pos ? { numero: pos.cycle + 1, jour: pos.jour } : null,
        beneficeTotal: somme(bt),
        dimesVersees: (dimes.data ?? []).reduce((s, l) => s + l.montant, 0),
        prevus: prets.filter((p) => p.statut === "prevu").length,
      });
    } catch (e) {
      setErreur((e as Error).message);
    }
  }, [lundi, jour]);

  useEffect(() => {
    charger();
  }, [charger]);

  const vue = useMemo(() => {
    if (!donnees) return null;
    const { prets, semaine, params } = donnees;
    const payesAujourdhui = new Set(semaine.filter((v) => v.date === jour && v.montant > 0).map((v) => v.pret_id));
    const enCours = prets.filter((p) => p.statut === "en_cours").map((p) => ({ p, e: etatPret(p, jour, payesAujourdhui.has(p.id)) }));
    const finsProches = enCours
      .filter(({ e }) => e.finEstimee && !e.solde && joursOuvresEntre(jour, e.finEstimee) <= params.jours_alerte)
      .sort((a, b) => (a.e.finEstimee! < b.e.finEstimee! ? -1 : 1));
    const retards = enCours.filter(({ e }) => e.retard > 0).sort((a, b) => b.e.retard - a.e.retard);
    const cautions = prets.filter((p) => p.statut === "termine" && p.caution_payee && !p.caution_rendue);
    return {
      enCours,
      finsProches,
      retards,
      cautions,
      reste: enCours.reduce((s, x) => s + x.e.reste, 0),
      capital: enCours.reduce((s, x) => s + x.p.montant, 0),
      encaisseJour: semaine.filter((v) => v.date === jour).reduce((s, v) => s + v.montant, 0),
      encaisseSemaine: semaine.reduce((s, v) => s + v.montant, 0),
      payesAujourdhui: payesAujourdhui.size,
    };
  }, [donnees, jour]);

  async function rendreCaution(id: string) {
    await supabase.from("prets").update({ caution_rendue: true, caution_rendue_le: jour }).eq("id", id);
    charger();
  }

  if (erreur) return <Erreur message={erreur} />;
  if (!donnees || !vue) return <Chargement />;

  const nom = (p: PretResume) => donnees.clients.get(p.client_id)?.nom ?? "—";
  const dimeDue = (donnees.beneficeTotal * donnees.params.taux_dime) / 100;
  const dimeReste = Math.max(0, dimeDue - donnees.dimesVersees);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[14px] text-gris first-letter:uppercase">{dLong(jour, true)}</p>
          <h1 className="titre-page">Tableau de bord</h1>
        </div>
        <Link href="/jour" className="btn-principal">
          <IcJour className="size-5" /> Noter les versements du jour
        </Link>
      </div>

      <Alertes banniere />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Chiffre accent titre="Reste à encaisser" valeur={f(vue.reste)} note={`${vue.enCours.length} prêt${vue.enCours.length > 1 ? "s" : ""} en cours`} />
        <Chiffre titre="Encaissé aujourd'hui" valeur={f(vue.encaisseJour)} note={`${vue.payesAujourdhui} versement${vue.payesAujourdhui > 1 ? "s" : ""}`} />
        <Chiffre titre="Encaissé cette semaine" valeur={f(vue.encaisseSemaine)} note={`depuis le ${d(lundi)}`} />
        <Chiffre titre="Capital dehors" valeur={f(vue.capital)} note="montants prêtés en cours" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="carte p-4 md:p-5">
          <h2 className="titre-section flex items-center gap-2">
            <IcCloche className="size-5 text-emeraude" /> Fins proches
          </h2>
          <p className="mb-3 text-[13px] text-gris">Prêts qui finissent dans les {donnees.params.jours_alerte} prochains jours de travail</p>
          {vue.finsProches.length === 0 ? (
            <Vide>Aucun prêt ne finit bientôt.</Vide>
          ) : (
            <ul className="divide-y divide-bord">
              {vue.finsProches.map(({ p, e }) => (
                <li key={p.id}>
                  <Link href={`/clients/${p.client_id}`} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="font-medium">{nom(p)}</span>
                      <span className="block text-[13px] text-gris">Reste {f(e.reste)} · {e.joursRestants} versement{e.joursRestants > 1 ? "s" : ""}</span>
                    </span>
                    <span className={e.finEstimee === jour ? "badge-retard" : "badge-ok"}>{e.finEstimee === jour ? "Aujourd'hui" : dCourt(e.finEstimee)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="carte p-4 md:p-5">
          <h2 className="titre-section">En retard</h2>
          <p className="mb-3 text-[13px] text-gris">Versements manqués jusqu&apos;à hier</p>
          {vue.retards.length === 0 ? (
            <Vide>Tout le monde est à jour.</Vide>
          ) : (
            <ul className="divide-y divide-bord">
              {vue.retards.map(({ p, e }) => (
                <li key={p.id}>
                  <Link href={`/clients/${p.client_id}`} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="font-medium">{nom(p)}</span>
                      <span className="block text-[13px] text-gris">Fin prévue {d(p.date_fin_prevue)} · estimée {d(e.finEstimee)}</span>
                    </span>
                    <span className={e.joursRetard >= 3 ? "badge-probleme" : "badge-retard"}>
                      {f(e.retard)} · {e.joursRetard} j
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="carte p-4 md:p-5">
          <h2 className="titre-section">Cautions à rendre</h2>
          <p className="mb-3 text-[13px] text-gris">Clients qui ont fini de payer</p>
          {vue.cautions.length === 0 ? (
            <Vide>Aucune caution à rendre.</Vide>
          ) : (
            <ul className="divide-y divide-bord">
              {vue.cautions.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/clients/${p.client_id}`}>
                    <span className="font-medium">{nom(p)}</span>
                    <span className="block text-[13px] text-gris">Caution {f(p.caution)} · fini le {d(p.date_soldee)}</span>
                  </Link>
                  <button className="btn-secondaire shrink-0" onClick={() => rendreCaution(p.id)}>
                    Caution rendue
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <BlocDime
          mois={donnees.cycle ? `cycle ${donnees.cycle.numero} (jour ${donnees.cycle.jour}/${JOURS_CYCLE})` : "cycle en cours"}
          beneficeMois={donnees.beneficeMois}
          beneficeTotal={donnees.beneficeTotal}
          taux={donnees.params.taux_dime}
          dimeDue={dimeDue}
          dimeVersee={donnees.dimesVersees}
          dimeReste={dimeReste}
          onNote={charger}
        />
      </div>

      {donnees.prevus > 0 && (
        <Link href="/decaissements" className="carte flex items-center justify-between p-4 hover:border-vert">
          <span>
            <span className="font-medium">{donnees.prevus} décaissement{donnees.prevus > 1 ? "s" : ""} prévu{donnees.prevus > 1 ? "s" : ""}</span>
            <span className="block text-[13px] text-gris">Voir la liste et valider ceux qui sont faits</span>
          </span>
          <span className="text-vert">Ouvrir</span>
        </Link>
      )}
    </div>
  );
}

function BlocDime(props: {
  mois: string;
  beneficeMois: number;
  beneficeTotal: number;
  taux: number;
  dimeDue: number;
  dimeVersee: number;
  dimeReste: number;
  onNote: () => void;
}) {
  const [montant, setMontant] = useState("");
  const [envoi, setEnvoi] = useState(false);

  async function noter(e: React.FormEvent) {
    e.preventDefault();
    const m = lireMontant(montant);
    if (!m) return;
    setEnvoi(true);
    await supabase.from("dimes_versees").insert({ date: aujourdhui(), montant: m });
    setMontant("");
    setEnvoi(false);
    props.onNote();
  }

  return (
    <section className="carte p-4 md:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="titre-section">Bénéfices et dîme</h2>
        <Link href="/bilan" className="text-[14px] font-medium text-vert hover:underline">
          Bilan par cycle
        </Link>
      </div>
      <p className="mb-3 text-[13px] text-gris">
        Bénéfice = la part d&apos;intérêt de chaque versement. Dîme = {props.taux} % des bénéfices seulement, jamais du capital.
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[15px]">
        <div>
          <dt className="text-[13px] text-gris">Bénéfice · {props.mois}</dt>
          <dd className="chiffres font-titre text-xl font-semibold text-titre">{f(props.beneficeMois)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-gris">Dîme du cycle</dt>
          <dd className="chiffres font-titre text-xl font-semibold text-titre">{f((props.beneficeMois * props.taux) / 100)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-gris">Bénéfice depuis le début</dt>
          <dd className="chiffres">{f(props.beneficeTotal)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-gris">Dîme déjà donnée</dt>
          <dd className="chiffres">
            {f(props.dimeVersee)} sur {f(props.dimeDue)}
          </dd>
        </div>
      </dl>
      <form onSubmit={noter} className="mt-4 flex flex-wrap items-end gap-2 border-t border-bord pt-4">
        <div className="min-w-40 flex-1">
          <label className="etiquette" htmlFor="dime">
            Reste à donner : <span className="chiffres font-semibold text-titre">{f(props.dimeReste)}</span>
          </label>
          <input id="dime" className="champ chiffres" inputMode="numeric" placeholder="Montant donné" value={montant} onChange={(e) => setMontant(e.target.value)} />
        </div>
        <button className="btn-secondaire" disabled={envoi || !lireMontant(montant)}>
          Noter la dîme donnée
        </button>
      </form>
    </section>
  );
}
