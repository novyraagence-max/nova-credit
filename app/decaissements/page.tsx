"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { aujourdhui, datesPret, type PretResume } from "@/lib/calculs";
import { chargerClients, chargerPrets, parId, type Client } from "@/lib/donnees";
import { d, dLong, f } from "@/lib/format";
import { FormPret } from "@/components/FormPret";
import { Chargement, Erreur, Vide } from "@/components/Ui";
import { IcPlus } from "@/components/Icones";

export default function Decaissements() {
  const [clients, setClients] = useState<Map<string, Client> | null>(null);
  const [prevus, setPrevus] = useState<PretResume[]>([]);
  const [recents, setRecents] = useState<PretResume[]>([]);
  const [formulaire, setFormulaire] = useState(false);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([chargerClients(), chargerPrets(["prevu", "en_cours"])]);
      setClients(parId(c));
      setPrevus(p.filter((x) => x.statut === "prevu").sort((a, b) => ((a.date_prevue ?? "") < (b.date_prevue ?? "") ? -1 : 1)));
      setRecents(
        p
          .filter((x) => x.statut === "en_cours")
          .sort((a, b) => ((a.date_decaissement ?? "") > (b.date_decaissement ?? "") ? -1 : 1))
          .slice(0, 8),
      );
    } catch (e) {
      setErreur((e as Error).message);
    }
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  if (erreur) return <Erreur message={erreur} />;
  if (!clients) return <Chargement />;

  const totalPrevu = prevus.reduce((s, p) => s + p.montant, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titre-page">Décaissements</h1>
          <p className="text-[14px] text-gris">
            {prevus.length} prévu{prevus.length > 1 ? "s" : ""} · {f(totalPrevu)} à sortir
          </p>
        </div>
        {!formulaire && (
          <button className="btn-principal" onClick={() => setFormulaire(true)}>
            <IcPlus /> Nouveau décaissement
          </button>
        )}
      </div>

      {formulaire && (
        <section className="carte p-4 md:p-6">
          <h2 className="titre-section mb-4">Nouveau décaissement</h2>
          <FormPret
            onFini={() => {
              setFormulaire(false);
              charger();
            }}
            onAnnuler={() => setFormulaire(false)}
          />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="titre-section">À décaisser</h2>
        {prevus.length === 0 ? (
          <Vide>Aucun décaissement prévu. Ajoutez les personnes que vous prévoyez de décaisser.</Vide>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {prevus.map((p) => (
              <CartePrevu key={p.id} p={p} c={clients.get(p.client_id)} onChange={charger} />
            ))}
          </ul>
        )}
      </section>

      {recents.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="titre-section">Derniers décaissés</h2>
          <ul className="carte divide-y divide-bord">
            {recents.map((p) => (
              <li key={p.id}>
                <Link href={`/clients/${p.client_id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <span>
                    <span className="font-medium">{clients.get(p.client_id)?.nom}</span>
                    <span className="block text-[13px] text-gris">
                      Décaissé le {d(p.date_decaissement)} · 1er versement {d(p.date_debut)} · fin prévue {d(p.date_fin_prevue)}
                    </span>
                  </span>
                  <span className="chiffres font-medium text-foret">{f(p.montant)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CartePrevu({ p, c, onChange }: { p: PretResume; c: Client | undefined; onChange: () => void }) {
  const [confirmer, setConfirmer] = useState(false);
  const [date, setDate] = useState(aujourdhui());
  const [envoi, setEnvoi] = useState(false);
  const dates = datesPret(date, p.total_du, p.versement_jour);
  const enRetard = p.date_prevue && p.date_prevue < aujourdhui();

  async function maj(champs: Record<string, unknown>) {
    setEnvoi(true);
    await supabase.from("prets").update(champs).eq("id", p.id);
    setEnvoi(false);
    onChange();
  }

  return (
    <li className="carte flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/clients/${p.client_id}`} className="font-titre text-lg font-semibold text-foret hover:underline">
            {c?.nom ?? "—"}
          </Link>
          <p className="text-[13px] text-gris">
            {c?.zone} {c?.telephone ? `· ${c.telephone}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="chiffres font-titre text-xl font-semibold text-foret">{f(p.montant)}</p>
          <p className={`text-[13px] ${enRetard ? "text-retard" : "text-gris"}`}>prévu {dLong(p.date_prevue)}</p>
        </div>
      </div>
      <p className="text-[14px] text-gris">
        Rendra <span className="chiffres font-medium text-encre">{f(p.total_du)}</span> à {f(p.versement_jour)} par jour
      </p>
      <label className="flex min-h-11 items-center gap-3 text-[15px]">
        <input type="checkbox" className="size-5 accent-[#0B3D2E]" checked={p.caution_payee} disabled={envoi} onChange={(e) => maj({ caution_payee: e.target.checked })} />
        Caution de {f(p.caution)} payée
      </label>

      {confirmer ? (
        <div className="flex flex-col gap-3 rounded-xl bg-menthe-pale/50 p-3">
          <div>
            <label className="etiquette" htmlFor={`d-${p.id}`}>Date du décaissement</label>
            <input id={`d-${p.id}`} type="date" className="champ" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} />
          </div>
          <p className="text-[14px]">
            Premier versement le <strong>{d(dates.date_debut)}</strong>, fin prévue le <strong>{d(dates.date_fin_prevue)}</strong>.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-principal" disabled={envoi} onClick={() => maj({ statut: "en_cours", date_decaissement: date, ...dates })}>
              Confirmer le décaissement
            </button>
            <button className="btn-secondaire" onClick={() => setConfirmer(false)}>
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className="btn-principal flex-1" onClick={() => setConfirmer(true)}>
            Décaissé
          </button>
          <button
            className="btn-danger"
            disabled={envoi}
            onClick={() => {
              if (confirm(`Retirer ${c?.nom ?? "ce client"} de la liste des décaissements prévus ?`)) maj({ statut: "annule" });
            }}
          >
            Retirer
          </button>
        </div>
      )}
      {!p.caution_payee && confirmer && <p className="text-[13px] text-retard">Attention : la caution n&apos;est pas encore notée comme payée.</p>}
    </li>
  );
}
