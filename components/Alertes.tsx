"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Erreur } from "./Ui";
import { IcCloche } from "./Icones";

function base64VersUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export function Alertes({ banniere = false }: { banniere?: boolean }) {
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

  if (banniere) {
    if (etat !== "inactif") return null;
    return (
      <section className="carte flex flex-wrap items-center justify-between gap-3 border-menthe bg-menthe-pale/40 p-4">
        <p className="flex items-center gap-2 text-[15px]">
          <IcCloche className="size-5 shrink-0 text-vert" />
          <span>
            <span className="font-medium text-encre">Recevoir les alertes sur ce téléphone</span>
            <span className="block text-[13px] text-gris">Chaque matin : les prêts qui finissent bientôt.</span>
          </span>
        </p>
        <button className="btn-principal" onClick={activer}>Activer</button>
        {message && <Erreur message={message} />}
      </section>
    );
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
