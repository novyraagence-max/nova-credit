"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { conditionsPret, type LigneBareme, type Parametres } from "@/lib/calculs";
import { chargerBareme, chargerParametres } from "@/lib/donnees";
import { f, lireMontant } from "@/lib/format";
import { Chargement, Erreur } from "@/components/Ui";
import { Alertes } from "@/components/Alertes";
import { choisirTheme, lireTheme, type Theme } from "@/lib/theme";
import { IcCloche, IcPlus, IcSortie } from "@/components/Icones";

export default function Reglages() {
  const [params, setParams] = useState<Parametres | null>(null);
  const [bareme, setBareme] = useState<LigneBareme[]>([]);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    Promise.all([chargerParametres(), chargerBareme()])
      .then(([p, b]) => {
        setParams(p);
        setBareme(b);
      })
      .catch((e) => setErreur(e.message));
  }, []);

  if (erreur) return <Erreur message={erreur} />;
  if (!params) return <Chargement />;

  async function enregistrerParams(e: React.FormEvent) {
    e.preventDefault();
    if (!params) return;
    const r = await supabase.from("parametres").update({ ...params, updated_at: new Date().toISOString() }).eq("id", 1);
    setMessage(r.error ? r.error.message : "Réglages enregistrés. Ils s'appliquent aux nouveaux prêts.");
  }

  async function enregistrerLigne(ancien: number | null, l: LigneBareme) {
    if (ancien !== null && ancien !== l.montant) await supabase.from("bareme").delete().eq("montant", ancien);
    const r = await supabase.from("bareme").upsert(l);
    if (r.error) setMessage(r.error.message);
    setBareme(await chargerBareme());
  }

  async function supprimerLigne(montant: number) {
    await supabase.from("bareme").delete().eq("montant", montant);
    setBareme(await chargerBareme());
  }

  const nombre = (k: keyof Parametres, label: string, suffixe: string) => (
    <div>
      <label className="etiquette" htmlFor={k}>{label}</label>
      <div className="flex items-center gap-2">
        <input
          id={k}
          className="champ chiffres"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={params[k]}
          onChange={(e) => setParams({ ...params, [k]: Number(e.target.value) })}
        />
        <span className="text-gris">{suffixe}</span>
      </div>
    </div>
  );

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="titre-page">Réglages</h1>

      <form onSubmit={enregistrerParams} className="carte flex flex-col gap-4 p-4 md:p-6">
        <h2 className="titre-section">Règles des prêts</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {nombre("taux_interet", "Intérêt", "%")}
          {nombre("taux_caution", "Caution", "% du montant")}
          {nombre("taux_dime", "Dîme", "% des bénéfices")}
          {nombre("jours_alerte", "Alerter quand la fin est dans", "jours")}
        </div>
        {message && <p className="rounded-xl bg-menthe-pale p-3 text-[14px] text-vert">{message}</p>}
        <button className="btn-principal self-start">Enregistrer</button>
      </form>

      <section className="carte flex flex-col gap-4 p-4 md:p-6">
        <div>
          <h2 className="titre-section">Barème des versements</h2>
          <p className="text-[14px] text-gris">Versement par jour selon le montant prêté. Le nombre de jours est calculé (sans les dimanches).</p>
        </div>
        <ul className="flex flex-col gap-2">
          {bareme.map((l) => (
            <LigneBaremeEdit key={l.montant} ligne={l} params={params} onSave={(n) => enregistrerLigne(l.montant, n)} onDelete={() => supprimerLigne(l.montant)} />
          ))}
          <LigneBaremeEdit params={params} onSave={(n) => enregistrerLigne(null, n)} />
        </ul>
      </section>

      <Affichage />

      <Alertes />

      <section className="carte flex flex-col gap-3 p-4 md:p-6">
        <h2 className="titre-section">Compte</h2>
        <button className="btn-secondaire self-start" onClick={() => supabase.auth.signOut()}>
          <IcSortie /> Se déconnecter
        </button>
      </section>
    </div>
  );
}

function LigneBaremeEdit({ ligne, params, onSave, onDelete }: { ligne?: LigneBareme; params: Parametres; onSave: (l: LigneBareme) => void; onDelete?: () => void }) {
  const [m, setM] = useState(ligne ? String(ligne.montant) : "");
  const [v, setV] = useState(ligne ? String(ligne.versement_jour) : "");
  const montant = lireMontant(m) ?? 0;
  const versement = lireMontant(v) ?? 0;
  const calc = montant && versement ? conditionsPret(montant, versement, params) : null;
  const change = !ligne || montant !== ligne.montant || versement !== ligne.versement_jour;

  return (
    <li className="grid grid-cols-2 items-end gap-2 rounded-xl border border-bord p-3 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
      <div>
        <label className="etiquette">Montant</label>
        <input className="champ chiffres" inputMode="numeric" placeholder={ligne ? "" : "Ex. 200000"} value={m} onChange={(e) => setM(e.target.value)} aria-label="Montant prêté" />
      </div>
      <div>
        <label className="etiquette">Par jour</label>
        <input className="champ chiffres" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} aria-label="Versement par jour" />
      </div>
      <p className="col-span-2 text-[13px] text-gris sm:col-span-1 sm:pb-3">
        {calc ? (
          <>
            Rend {f(calc.total)} en <strong className="text-encre">{calc.nbJours} jours</strong>
            {calc.dernierVersement !== versement ? ` (dernier : ${f(calc.dernierVersement)})` : ""}
          </>
        ) : (
          "Nouvelle ligne"
        )}
      </p>
      <div className="col-span-2 flex gap-2 sm:col-span-1">
        {change && (
          <button className="btn-principal" disabled={!calc} onClick={() => calc && onSave({ montant, versement_jour: versement })}>
            {ligne ? "OK" : <><IcPlus /> Ajouter</>}
          </button>
        )}
        {onDelete && (
          <button className="btn-danger" onClick={() => confirm(`Retirer ${f(ligne!.montant)} du barème ?`) && onDelete()}>
            Retirer
          </button>
        )}
      </div>
    </li>
  );
}

function Affichage() {
  const [theme, setTheme] = useState<Theme>("auto");
  useEffect(() => setTheme(lireTheme()), []);

  const choix: { v: Theme; label: string }[] = [
    { v: "auto", label: "Automatique" },
    { v: "clair", label: "Clair" },
    { v: "sombre", label: "Sombre" },
  ];

  return (
    <section className="carte flex flex-col gap-3 p-4 md:p-6">
      <h2 className="titre-section">Affichage</h2>
      <p className="text-[14px] text-gris">Automatique suit le réglage clair ou sombre de votre téléphone.</p>
      <div className="inline-flex self-start rounded-xl border border-bord bg-fond p-1" role="radiogroup" aria-label="Thème">
        {choix.map(({ v, label }) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={theme === v}
            onClick={() => {
              setTheme(v);
              choisirTheme(v);
            }}
            className={`min-h-10 rounded-lg px-4 text-[14px] font-medium ${theme === v ? "bg-foret text-white" : "text-gris"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
