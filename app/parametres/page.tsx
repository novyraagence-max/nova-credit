"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { conditionsPret, type LigneBareme, type Parametres } from "@/lib/calculs";
import { chargerBareme, chargerParametres } from "@/lib/donnees";
import { f, lireMontant } from "@/lib/format";
import { Chargement, Erreur } from "@/components/Ui";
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

      <Notifications />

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

function base64VersUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

function Notifications() {
  const [etat, setEtat] = useState<"inconnu" | "actif" | "inactif" | "bloque" | "non_supporte">("inconnu");
  const [message, setMessage] = useState("");

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setEtat("non_supporte");
      if (Notification.permission === "denied") return setEtat("bloque");
      const reg = await navigator.serviceWorker.ready;
      setEtat((await reg.pushManager.getSubscription()) ? "actif" : "inactif");
    })();
  }, []);

  async function activer() {
    setMessage("");
    try {
      const cle = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!cle) throw new Error("Clé de notification manquante.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setEtat("bloque");
      const reg = await navigator.serviceWorker.ready;
      const abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64VersUint8(cle) });
      const json = abo.toJSON();
      const r = await supabase.from("abonnements_push").upsert({ endpoint: json.endpoint, abonnement: json });
      if (r.error) throw new Error(r.error.message);
      await reg.showNotification("Nova Crédit", { body: "Les alertes de fin de prêt sont activées sur cet appareil.", icon: "/icone-192.png" });
      setEtat("actif");
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  async function desactiver() {
    const reg = await navigator.serviceWorker.ready;
    const abo = await reg.pushManager.getSubscription();
    if (abo) {
      await supabase.from("abonnements_push").delete().eq("endpoint", abo.endpoint);
      await abo.unsubscribe();
    }
    setEtat("inactif");
  }

  return (
    <section className="carte flex flex-col gap-3 p-4 md:p-6">
      <h2 className="titre-section flex items-center gap-2">
        <IcCloche className="size-5 text-emeraude" /> Alertes sur ce téléphone
      </h2>
      <p className="text-[14px] text-gris">
        Chaque matin (lundi à samedi, vers 7 h), une notification liste les prêts qui finissent bientôt et ceux qui finissent aujourd&apos;hui.
      </p>
      {etat === "actif" && (
        <>
          <p className="badge-ok self-start">Alertes activées sur cet appareil</p>
          <button className="btn-secondaire self-start" onClick={desactiver}>Désactiver</button>
        </>
      )}
      {etat === "inactif" && (
        <button className="btn-principal self-start" onClick={activer}>
          <IcCloche /> Activer les alertes
        </button>
      )}
      {etat === "bloque" && <p className="text-[14px] text-retard">Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis revenez ici.</p>}
      {etat === "non_supporte" && (
        <p className="text-[14px] text-retard">
          Ce navigateur ne gère pas les alertes. Sur iPhone : ouvrez le site dans Safari, touchez Partager puis « Sur l&apos;écran d&apos;accueil », et ouvrez Nova Crédit depuis l&apos;icône.
        </p>
      )}
      {message && <Erreur message={message} />}
    </section>
  );
}
