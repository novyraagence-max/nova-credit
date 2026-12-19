"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  JOURS_CYCLE,
  aujourdhui,
  bornesCycle,
  cyclesParJour,
  jourOuvreOuSuivant,
  partBenefice,
  type Iso,
  type PretResume,
} from "@/lib/calculs";
import { chargerDebutCycles, chargerParametres, chargerPrets, chargerVersements, parId, type Versement } from "@/lib/donnees";
import { d, f } from "@/lib/format";
import { Chargement, Chiffre, Erreur, Progression, Vide } from "@/components/Ui";

type Donnees = {
  debut: Iso | null;
  regle: boolean;
  taux: number;
  prets: PretResume[];
  versements: Versement[];
  dimes: { date: Iso; montant: number }[];
};

type Cycle = {
  numero: number;
  debut: Iso;
  fin: Iso;
  decaisse: number;
  nbPrets: number;
  encaisse: number;
  benefice: number;
  dime: number;
  dimeDonnee: number;
};

export default function Bilan() {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState("");
  const jour = aujourdhui();

  const charger = useCallback(async () => {
    try {
      const [{ debut, regle }, params, prets] = await Promise.all([
        chargerDebutCycles(),
        chargerParametres(),
        chargerPrets(["en_cours", "termine"]),
      ]);
      const depart = debut ? jourOuvreOuSuivant(debut) : null;
      const [versements, dimes] = depart
        ? await Promise.all([
            chargerVersements(depart, jour),
            supabase.from("dimes_versees").select("date, montant").gte("date", depart).order("date"),
          ])
        : [[], { data: [] }];
      setDonnees({ debut: depart, regle, taux: params.taux_dime, prets, versements, dimes: dimes.data ?? [] });
    } catch (e) {
      setErreur((e as Error).message);
    }
  }, [jour]);

  useEffect(() => {
    charger();
  }, [charger]);

  const vue = useMemo(() => {
    if (!donnees?.debut || donnees.debut > jour) return null;
    const { debut, prets, versements, dimes, taux } = donnees;
    const carte = cyclesParJour(debut, jour);
    const actuel = carte.get(jour)!;
    const cycles: Cycle[] = Array.from({ length: actuel.cycle + 1 }, (_, k) => ({
      numero: k + 1,
      ...bornesCycle(debut, k),
      decaisse: 0,
      nbPrets: 0,
      encaisse: 0,
      benefice: 0,
      dime: 0,
      dimeDonnee: 0,
    }));
    const parPret = parId(prets);
    for (const p of prets) {
      const c = p.date_decaissement ? carte.get(p.date_decaissement) : undefined;
      if (!c) continue;
      cycles[c.cycle].decaisse += p.montant;
      cycles[c.cycle].nbPrets++;
    }
    for (const v of versements) {
      const c = carte.get(v.date);
      const p = parPret.get(v.pret_id);
      if (!c || !p) continue;
      cycles[c.cycle].encaisse += v.montant;
      cycles[c.cycle].benefice += partBenefice(v.montant, p);
    }
    for (const x of dimes) {
      const c = carte.get(x.date);
      if (c) cycles[c.cycle].dimeDonnee += x.montant;
    }
    for (const c of cycles) c.dime = (c.benefice * taux) / 100;
    return { actuel, cycles, enCours: cycles[actuel.cycle] };
  }, [donnees, jour]);

  if (erreur) return <Erreur message={erreur} />;
  if (!donnees) return <Chargement />;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="titre-page">Bilan et dîme</h1>
        <p className="text-[14px] text-gris">
          Un cycle compte {JOURS_CYCLE} jours ouvrables, du lundi au samedi. Les dimanches ne comptent pas.
        </p>
      </header>

      {!vue ? (
        <Vide>
          {donnees.debut
            ? `Le premier cycle commence le ${d(donnees.debut)}.`
            : "Le bilan commencera avec votre premier décaissement. Vous pouvez aussi choisir la date de départ plus bas."}
        </Vide>
      ) : (
        <>
          <section className="carte space-y-3 p-4 md:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-titre text-lg font-semibold text-foret">
                Cycle {vue.enCours.numero} · jour {vue.actuel.jour} sur {JOURS_CYCLE}
              </h2>
              <p className="text-[14px] text-gris">
                du {d(vue.enCours.debut)} au {d(vue.enCours.fin)}
              </p>
            </div>
            <Progression valeur={vue.actuel.jour / JOURS_CYCLE} />
          </section>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Chiffre accent titre="Bénéfice du cycle" valeur={f(vue.enCours.benefice)} note="les 30 % encaissés" />
            <Chiffre
              titre={`Dîme (${donnees.taux} % du bénéfice)`}
              valeur={f(vue.enCours.dime)}
              note={vue.enCours.dimeDonnee ? `${f(vue.enCours.dimeDonnee)} déjà donnés` : undefined}
            />
            <Chiffre titre="Encaissé" valeur={f(vue.enCours.encaisse)} note={`dont ${f(vue.enCours.encaisse - vue.enCours.benefice)} de capital`} />
            <Chiffre
              titre="Capital décaissé"
              valeur={f(vue.enCours.decaisse)}
              note={`${vue.enCours.nbPrets} prêt${vue.enCours.nbPrets > 1 ? "s" : ""}`}
            />
          </div>

          <section className="carte p-4 md:p-5">
            <h2 className="titre-section">Tous les cycles</h2>
            <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
              <table className="w-full min-w-[640px] text-[14px]">
                <thead>
                  <tr className="border-b border-bord text-left text-[13px] text-gris">
                    <th className="py-2 pr-3 font-medium">Cycle</th>
                    <th className="py-2 pr-3 text-right font-medium">Décaissé</th>
                    <th className="py-2 pr-3 text-right font-medium">Encaissé</th>
                    <th className="py-2 pr-3 text-right font-medium">Bénéfice</th>
                    <th className="py-2 pr-3 text-right font-medium">Dîme</th>
                    <th className="py-2 text-right font-medium">Dîme donnée</th>
                  </tr>
                </thead>
                <tbody className="chiffres">
                  {[...vue.cycles].reverse().map((c) => (
                    <tr key={c.numero} className="border-b border-bord last:border-0">
                      <td className="py-2.5 pr-3">
                        <span className="font-medium text-encre">Cycle {c.numero}</span>
                        <span className="block text-[12px] text-gris">
                          {d(c.debut)} → {d(c.fin)}
                          {c.numero === vue.enCours.numero ? " · en cours" : ""}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right">{f(c.decaisse)}</td>
                      <td className="py-2.5 pr-3 text-right">{f(c.encaisse)}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-foret">{f(c.benefice)}</td>
                      <td className="py-2.5 pr-3 text-right">{f(c.dime)}</td>
                      <td className="py-2.5 text-right">{f(c.dimeDonnee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[13px] text-gris">
              Bénéfice = la part d&apos;intérêt de chaque versement encaissé. La dîme se calcule sur le bénéfice seulement, jamais sur le capital.
              La dîme donnée se note depuis l&apos;accueil.
            </p>
          </section>
        </>
      )}

      <ReglageDebut debut={donnees.debut} regle={donnees.regle} onChange={charger} />
    </div>
  );
}

function ReglageDebut({ debut, regle, onChange }: { debut: Iso | null; regle: boolean; onChange: () => void }) {
  const [valeur, setValeur] = useState(debut ?? "");
  const [message, setMessage] = useState("");

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const r = await supabase
      .from("parametres")
      .update({ debut_cycles: valeur || null, updated_at: new Date().toISOString() })
      .eq("id", 1);
    setMessage(r.error ? r.error.message : "Date enregistrée.");
    if (!r.error) onChange();
  }

  return (
    <form onSubmit={enregistrer} className="carte flex flex-wrap items-end gap-3 p-4 md:p-5">
      <div className="min-w-48 flex-1">
        <label className="etiquette" htmlFor="debut-cycles">
          Premier jour du premier cycle
        </label>
        <input id="debut-cycles" className="champ" type="date" value={valeur} onChange={(e) => setValeur(e.target.value)} />
        <p className="mt-1 text-[13px] text-gris">
          {regle ? "Date choisie par vous." : "Par défaut : la date du premier décaissement."} Les cycles suivants s&apos;enchaînent tous les{" "}
          {JOURS_CYCLE} jours ouvrables.
        </p>
      </div>
      <button className="btn-secondaire">Enregistrer</button>
      {message && <p className="w-full text-[13px] text-vert">{message}</p>}
    </form>
  );
}
