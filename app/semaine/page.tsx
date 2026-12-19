"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ajouterJours, aujourdhui, joursDeLaSemaine, lundiDe, partBenefice, type Parametres, type PretResume } from "@/lib/calculs";
import { chargerClients, chargerParametres, chargerPrets, chargerVersements, noterVersement, parId, verseAvant, zonesDe, type Client, type Versement } from "@/lib/donnees";
import { d, f, lireMontant, nomJour } from "@/lib/format";
import { telechargerFichesPdf } from "@/lib/pdf";
import { Chargement, Erreur, SelectZone, Vide } from "@/components/Ui";
import { IcDroite, IcGauche, IcPdf } from "@/components/Icones";

type Donnees = {
  params: Parametres;
  clients: Map<string, Client>;
  prets: PretResume[];
  versements: Versement[];
  avant: Map<string, number>;
};

export default function Semaine() {
  const [lundi, setLundi] = useState(lundiDe(aujourdhui()));
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [zone, setZone] = useState("");
  const [vue, setVue] = useState<"versement" | "reste">("versement");
  const [erreur, setErreur] = useState("");
  const jours = useMemo(() => joursDeLaSemaine(lundi), [lundi]);
  const samedi = jours[5];

  const charger = useCallback(async () => {
    try {
      const [params, clients, prets, versements, avant] = await Promise.all([
        chargerParametres(),
        chargerClients(),
        chargerPrets(["en_cours", "termine"]),
        chargerVersements(lundi, samedi),
        verseAvant(lundi),
      ]);
      const dansLaSemaine = prets.filter(
        (p) =>
          p.date_debut &&
          p.date_debut <= samedi &&
          (p.statut === "en_cours" || (p.date_soldee !== null && p.date_soldee >= lundi) || versements.some((v) => v.pret_id === p.id)),
      );
      setDonnees({ params, clients: parId(clients), prets: dansLaSemaine, versements, avant });
    } catch (e) {
      setErreur((e as Error).message);
    }
  }, [lundi, samedi]);

  useEffect(() => {
    setDonnees(null);
    charger();
  }, [charger]);

  const fiche = useMemo(() => {
    if (!donnees) return null;
    const { clients, prets, versements, avant, params } = donnees;
    const parCle = new Map(versements.map((v) => [`${v.pret_id}|${v.date}`, v.montant]));
    const lignes = prets
      .map((p) => ({ p, c: clients.get(p.client_id)! }))
      .filter(({ c }) => c && (!zone || c.zone === zone))
      .sort((a, b) => ((a.p.date_decaissement ?? "") < (b.p.date_decaissement ?? "") ? -1 : 1))
      .map(({ p, c }) => {
        let paye = p.deja_verse + (avant.get(p.id) ?? 0);
        let fini = paye >= p.total_du;
        const vers: (number | null)[] = [];
        const restes: (number | null | "Fin" | "—")[] = [];
        for (const j of jours) {
          if (!p.date_debut || j < p.date_debut) {
            vers.push(null);
            restes.push(null);
            continue;
          }
          const m = parCle.get(`${p.id}|${j}`) ?? 0;
          vers.push(m);
          if (fini) {
            restes.push("—");
            continue;
          }
          paye += m;
          const r = Math.max(0, p.total_du - paye);
          if (r === 0) {
            fini = true;
            restes.push("Fin");
          } else restes.push(r);
        }
        return { p, c, vers, restes };
      });
    const totauxVersements = jours.map((_, i) => lignes.reduce((s, l) => s + (l.vers[i] ?? 0), 0));
    const totauxRestes = jours.map((_, i) => lignes.reduce((s, l) => s + (typeof l.restes[i] === "number" ? (l.restes[i] as number) : 0), 0));
    const totalSemaine = totauxVersements.reduce((a, b) => a + b, 0);
    const beneficeSemaine = lignes.reduce((s, l) => s + l.vers.reduce<number>((t, v) => t + partBenefice(v ?? 0, l.p), 0), 0);
    return {
      lignes,
      totauxVersements,
      totauxRestes,
      totalSemaine,
      beneficeSemaine,
      dimeSemaine: (beneficeSemaine * params.taux_dime) / 100,
    };
  }, [donnees, zone, jours]);

  async function modifier(p: PretResume, jour: string, montant: number | null) {
    try {
      await noterVersement(p.id, jour, montant);
      await charger();
    } catch (e) {
      setErreur((e as Error).message);
    }
  }

  function pdf() {
    if (!fiche || !donnees) return;
    telechargerFichesPdf({
      lundi,
      jours,
      zone: zone || "Toutes",
      noms: fiche.lignes.map((l) => l.c.nom),
      versements: fiche.lignes.map((l) => l.vers),
      restes: fiche.lignes.map((l) => l.restes),
      totauxVersements: fiche.totauxVersements,
      totauxRestes: fiche.totauxRestes,
      totalSemaine: fiche.totalSemaine,
      beneficeSemaine: fiche.beneficeSemaine,
      dimeSemaine: fiche.dimeSemaine,
      tauxDime: donnees.params.taux_dime,
    });
  }

  if (erreur) return <Erreur message={erreur} />;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titre-page">Fiches de la semaine</h1>
          <div className="mt-2 flex items-center gap-1">
            <button className="btn-secondaire px-2" aria-label="Semaine précédente" onClick={() => setLundi(ajouterJours(lundi, -7))}>
              <IcGauche />
            </button>
            <span className="chiffres px-2 font-medium">Semaine du {d(lundi)}</span>
            <button className="btn-secondaire px-2" aria-label="Semaine suivante" onClick={() => setLundi(ajouterJours(lundi, 7))}>
              <IcDroite />
            </button>
            {lundi !== lundiDe(aujourdhui()) && (
              <button className="ml-1 text-[14px] font-medium text-vert underline" onClick={() => setLundi(lundiDe(aujourdhui()))}>
                Cette semaine
              </button>
            )}
          </div>
        </div>
        <button className="btn-principal" onClick={pdf} disabled={!fiche || fiche.lignes.length === 0}>
          <IcPdf /> Télécharger en PDF
        </button>
      </div>

      {!donnees || !fiche ? (
        <Chargement />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="carte p-3">
              <p className="text-[13px] text-gris">Encaissé</p>
              <p className="chiffres font-titre text-xl font-semibold text-titre">{f(fiche.totalSemaine)}</p>
            </div>
            <div className="carte p-3">
              <p className="text-[13px] text-gris">Bénéfice</p>
              <p className="chiffres font-titre text-xl font-semibold text-titre">{f(fiche.beneficeSemaine)}</p>
            </div>
            <div className="carte p-3">
              <p className="text-[13px] text-gris">Dîme ({donnees.params.taux_dime} %)</p>
              <p className="chiffres font-titre text-xl font-semibold text-titre">{f(fiche.dimeSemaine)}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-bord bg-surface p-1" role="tablist">
              {(["versement", "reste"] as const).map((v) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={vue === v}
                  className={`min-h-10 rounded-lg px-4 text-[15px] font-medium ${vue === v ? "bg-foret text-white" : "text-gris"}`}
                  onClick={() => setVue(v)}
                >
                  Fiche de {v}
                </button>
              ))}
            </div>
            <SelectZone zones={zonesDe([...donnees.clients.values()])} valeur={zone} onChange={setZone} />
          </div>

          {fiche.lignes.length === 0 ? (
            <Vide>Aucun prêt en cours cette semaine.</Vide>
          ) : (
            <div className="carte overflow-x-auto">
              <table className="chiffres w-full min-w-[760px] border-collapse text-[14px]">
                <thead>
                  <tr className="bg-foret text-white">
                    <th className="w-10 px-2 py-2.5 text-center font-medium">N°</th>
                    <th className="sticky left-0 bg-foret px-3 py-2.5 text-left font-medium">Noms et prénoms</th>
                    {jours.map((j) => (
                      <th key={j} className={`px-2 py-2.5 text-right font-medium ${j === aujourdhui() ? "bg-foret-2" : ""}`}>
                        {nomJour(j)}
                        <span className="block text-[12px] font-normal text-[#A7F3D0]">{d(j).slice(0, 5)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fiche.lignes.map((l, i) => (
                    <tr key={l.p.id} className="border-t border-bord">
                      <td className="px-2 py-1 text-center text-gris">{i + 1}</td>
                      <td className="sticky left-0 bg-surface px-3 py-1">
                        <Link href={`/clients/${l.c.id}`} className="font-medium hover:text-vert">
                          {l.c.nom}
                        </Link>
                      </td>
                      {jours.map((j, k) =>
                        vue === "versement" ? (
                          <td key={j} className="px-1 py-1 text-right">
                            {l.vers[k] === null ? (
                              <span className="block px-2 text-bord">·</span>
                            ) : (
                              <CelluleVersement valeur={l.vers[k] ?? 0} label={`${l.c.nom}, ${nomJour(j)}`} onChange={(m) => modifier(l.p, j, m)} />
                            )}
                          </td>
                        ) : (
                          <td key={j} className={`px-3 py-2 text-right ${l.restes[k] === "Fin" ? "font-semibold text-vert" : ""}`}>
                            {l.restes[k] === null ? <span className="text-bord">·</span> : typeof l.restes[k] === "number" ? f(l.restes[k] as number, false) : l.restes[k]}
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-foret bg-menthe-pale font-semibold text-titre">
                    <td />
                    <td className="sticky left-0 bg-menthe-pale px-3 py-2.5">TOTAL</td>
                    {(vue === "versement" ? fiche.totauxVersements : fiche.totauxRestes).map((t, k) => (
                      <td key={k} className="px-3 py-2.5 text-right">
                        {f(t, false)}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {vue === "versement" && fiche.lignes.length > 0 && (
            <p className="text-[13px] text-gris">Touchez une case pour corriger un versement. Une case vide = pas payé ce jour-là.</p>
          )}
        </>
      )}
    </div>
  );
}

function CelluleVersement({ valeur, label, onChange }: { valeur: number; label: string; onChange: (m: number | null) => void }) {
  const [texte, setTexte] = useState(valeur ? f(valeur, false) : "");
  useEffect(() => setTexte(valeur ? f(valeur, false) : ""), [valeur]);
  return (
    <input
      className="h-9 w-full min-w-20 rounded-lg border border-transparent bg-transparent px-2 text-right outline-none hover:border-bord focus:border-vert focus:bg-surface"
      inputMode="numeric"
      aria-label={label}
      placeholder="—"
      value={texte}
      onChange={(e) => setTexte(e.target.value)}
      onBlur={() => {
        const m = lireMontant(texte);
        if ((m ?? 0) !== valeur) onChange(m);
        else setTexte(valeur ? f(valeur, false) : "");
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}
