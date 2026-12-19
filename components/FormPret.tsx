"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { aujourdhui, conditionsPret, datesPret, versementDuBareme, type LigneBareme, type Parametres } from "@/lib/calculs";
import { chargerBareme, chargerClients, chargerParametres, zonesDe, type Client } from "@/lib/donnees";
import { d, f, lireMontant } from "@/lib/format";
import { Erreur } from "./Ui";

/**
 * Formulaire d'un nouveau prêt.
 * mode "prevu"   : décaissement prévu (on validera « Décaissé » plus tard)
 * mode "maintenant" : décaissé aujourd'hui ou à une date passée (prêt déjà en cours, ex. repris des fiches papier)
 */
export function FormPret({ clientFixe, onFini, onAnnuler }: { clientFixe?: Client; onFini: () => void; onAnnuler?: () => void }) {
  const [params, setParams] = useState<Parametres | null>(null);
  const [bareme, setBareme] = useState<LigneBareme[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [mode, setMode] = useState<"prevu" | "maintenant">("prevu");
  const [clientId, setClientId] = useState(clientFixe?.id ?? "");
  const [nouveau, setNouveau] = useState({ nom: "", telephone: "", zone: "Mixte" });
  const [montantChoix, setMontantChoix] = useState("30000");
  const [montantAutre, setMontantAutre] = useState("");
  const [versementAutre, setVersementAutre] = useState("");
  const [date, setDate] = useState(aujourdhui());
  const [dejaVerse, setDejaVerse] = useState("");
  const [cautionPayee, setCautionPayee] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    Promise.all([chargerParametres(), chargerBareme(), clientFixe ? Promise.resolve([]) : chargerClients()])
      .then(([p, b, c]) => {
        setParams(p);
        setBareme(b);
        setClients(c);
        if (b.length) setMontantChoix(String(b[0].montant));
      })
      .catch((e) => setErreur(e.message));
  }, [clientFixe]);

  const montant = montantChoix === "autre" ? lireMontant(montantAutre) ?? 0 : Number(montantChoix);
  const versementJour = montantChoix === "autre" ? lireMontant(versementAutre) ?? versementDuBareme(montant, bareme) ?? 0 : versementDuBareme(montant, bareme) ?? 0;
  const calc = useMemo(() => (params && montant > 0 && versementJour > 0 ? conditionsPret(montant, versementJour, params) : null), [params, montant, versementJour]);
  const dates = calc ? datesPret(date, calc.total, versementJour) : null;

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (!params || !calc) return;
    setEnvoi(true);
    setErreur("");
    try {
      let cid = clientId;
      if (!cid) {
        if (!nouveau.nom.trim()) throw new Error("Indiquez le nom du client.");
        const r = await supabase
          .from("clients")
          .insert({ nom: nouveau.nom.trim(), telephone: nouveau.telephone.trim() || null, zone: nouveau.zone.trim() || "Mixte" })
          .select("id")
          .single();
        if (r.error) throw new Error(r.error.message);
        cid = r.data.id;
      }
      const base = {
        client_id: cid,
        montant,
        taux_interet: params.taux_interet,
        total_du: calc.total,
        versement_jour: versementJour,
        caution: calc.caution,
        caution_payee: cautionPayee,
      };
      const r =
        mode === "prevu"
          ? await supabase.from("prets").insert({ ...base, statut: "prevu", date_prevue: date })
          : await supabase.from("prets").insert({
              ...base,
              statut: "en_cours",
              date_decaissement: date,
              ...datesPret(date, calc.total, versementJour),
              deja_verse: Math.min(lireMontant(dejaVerse) ?? 0, calc.total),
            });
      if (r.error) throw new Error(r.error.message);
      onFini();
    } catch (e) {
      setErreur((e as Error).message);
    }
    setEnvoi(false);
  }

  if (!params) return erreur ? <Erreur message={erreur} /> : <p className="p-4 text-gris">Chargement…</p>;
  const zones = zonesDe(clients);

  return (
    <form onSubmit={enregistrer} className="flex flex-col gap-4">
      <div className="inline-flex self-start rounded-xl border border-bord bg-fond p-1" role="tablist">
        {(
          [
            ["prevu", "À décaisser (prévu)"],
            ["maintenant", "Déjà décaissé"],
          ] as const
        ).map(([v, t]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={mode === v}
            className={`min-h-10 rounded-lg px-3 text-[14px] font-medium ${mode === v ? "bg-foret text-white" : "text-gris"}`}
            onClick={() => setMode(v)}
          >
            {t}
          </button>
        ))}
      </div>

      {!clientFixe && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="etiquette" htmlFor="client">Client</label>
            <select id="client" className="champ" value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">+ Nouveau client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom} {c.zone ? `(${c.zone})` : ""}
                </option>
              ))}
            </select>
          </div>
          {!clientId && (
            <>
              <div>
                <label className="etiquette" htmlFor="nom">Nom et prénoms</label>
                <input id="nom" className="champ" required value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} />
              </div>
              <div>
                <label className="etiquette" htmlFor="tel">Téléphone</label>
                <input id="tel" className="champ" type="tel" inputMode="tel" value={nouveau.telephone} onChange={(e) => setNouveau({ ...nouveau, telephone: e.target.value })} />
              </div>
              <div>
                <label className="etiquette" htmlFor="zone">Zone</label>
                <input id="zone" className="champ" list="zones" value={nouveau.zone} onChange={(e) => setNouveau({ ...nouveau, zone: e.target.value })} />
                <datalist id="zones">
                  {zones.map((z) => (
                    <option key={z} value={z} />
                  ))}
                </datalist>
              </div>
            </>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="etiquette" htmlFor="montant">Montant prêté</label>
          <select id="montant" className="champ chiffres" value={montantChoix} onChange={(e) => setMontantChoix(e.target.value)}>
            {bareme.map((b) => (
              <option key={b.montant} value={b.montant}>
                {f(b.montant)} · {f(b.versement_jour)} par jour
              </option>
            ))}
            <option value="autre">Autre montant…</option>
          </select>
        </div>
        <div>
          <label className="etiquette" htmlFor="date">{mode === "prevu" ? "Date prévue du décaissement" : "Date du décaissement"}</label>
          <input id="date" type="date" className="champ" required value={date} max={mode === "maintenant" ? aujourdhui() : undefined} onChange={(e) => setDate(e.target.value)} />
        </div>
        {montantChoix === "autre" && (
          <>
            <div>
              <label className="etiquette" htmlFor="mautre">Montant</label>
              <input id="mautre" className="champ chiffres" inputMode="numeric" required value={montantAutre} onChange={(e) => setMontantAutre(e.target.value)} />
            </div>
            <div>
              <label className="etiquette" htmlFor="vautre">Versement par jour</label>
              <input id="vautre" className="champ chiffres" inputMode="numeric" required value={versementAutre} onChange={(e) => setVersementAutre(e.target.value)} />
            </div>
          </>
        )}
        {mode === "maintenant" && (
          <div>
            <label className="etiquette" htmlFor="deja">Déjà remboursé avant aujourd&apos;hui (si repris des fiches papier)</label>
            <input id="deja" className="champ chiffres" inputMode="numeric" placeholder="0" value={dejaVerse} onChange={(e) => setDejaVerse(e.target.value)} />
          </div>
        )}
      </div>

      <label className="flex min-h-11 items-center gap-3 text-[15px]">
        <input type="checkbox" className="size-5 accent-[#0B3D2E]" checked={cautionPayee} onChange={(e) => setCautionPayee(e.target.checked)} />
        Caution payée par le client{calc ? ` (${f(calc.caution)})` : ""}
      </label>

      {calc && dates && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-menthe-pale/50 p-4 text-[14px] sm:grid-cols-3">
          <p>
            <span className="block text-[13px] text-gris">À rembourser (+{params.taux_interet} %)</span>
            <span className="chiffres font-semibold text-foret">{f(calc.total)}</span>
          </p>
          <p>
            <span className="block text-[13px] text-gris">Caution ({params.taux_caution} %)</span>
            <span className="chiffres font-semibold text-foret">{f(calc.caution)}</span>
          </p>
          <p>
            <span className="block text-[13px] text-gris">Versements</span>
            <span className="chiffres font-semibold text-foret">
              {calc.nbJours} × {f(versementJour)}
              {calc.dernierVersement !== versementJour && <span className="block text-[12px] font-normal text-gris">dernier : {f(calc.dernierVersement)}</span>}
            </span>
          </p>
          <p>
            <span className="block text-[13px] text-gris">Premier versement</span>
            <span className="font-semibold text-foret">{d(dates.date_debut)}</span>
          </p>
          <p>
            <span className="block text-[13px] text-gris">Fin prévue</span>
            <span className="font-semibold text-foret">{d(dates.date_fin_prevue)}</span>
          </p>
          <p>
            <span className="block text-[13px] text-gris">Bénéfice</span>
            <span className="chiffres font-semibold text-foret">{f(calc.interet)}</span>
          </p>
        </div>
      )}

      {erreur && <Erreur message={erreur} />}
      <div className="flex flex-wrap gap-2">
        <button className="btn-principal" disabled={envoi || !calc}>
          {envoi ? "Enregistrement…" : mode === "prevu" ? "Ajouter à la liste des décaissements" : "Enregistrer le prêt"}
        </button>
        {onAnnuler && (
          <button type="button" className="btn-secondaire" onClick={onAnnuler}>
            Annuler
          </button>
        )}
      </div>
    </form>
  );
}
