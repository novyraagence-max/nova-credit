"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Logo } from "@/components/Logo";

export default function Connexion() {
  const [mode, setMode] = useState<"connexion" | "creation">("connexion");
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setMessage(null);
    if (mode === "connexion") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: mdp });
      if (error)
        setMessage({
          type: "erreur",
          texte: error.message.includes("confirmed")
            ? "Confirmez d'abord votre adresse e-mail (lien reçu par e-mail)."
            : "E-mail ou mot de passe incorrect.",
        });
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: mdp,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) setMessage({ type: "erreur", texte: error.message });
      else if (!data.session)
        setMessage({ type: "ok", texte: "Compte créé. Ouvrez le lien reçu par e-mail pour le confirmer, puis connectez-vous." });
    }
    setEnvoi(false);
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-fond p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo taille={56} />
        </div>
        <form onSubmit={valider} className="carte flex flex-col gap-4 p-6">
          <h1 className="titre-section">{mode === "connexion" ? "Connexion" : "Créer le compte"}</h1>
          {mode === "creation" && (
            <p className="text-[14px] text-gris">
              Le premier compte créé devient le seul compte autorisé à voir les données.
            </p>
          )}
          <div>
            <label className="etiquette" htmlFor="email">E-mail</label>
            <input id="email" className="champ" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="etiquette" htmlFor="mdp">Mot de passe</label>
            <input
              id="mdp"
              className="champ"
              type="password"
              autoComplete={mode === "connexion" ? "current-password" : "new-password"}
              minLength={8}
              required
              value={mdp}
              onChange={(e) => setMdp(e.target.value)}
            />
          </div>
          {message && (
            <p className={`rounded-xl p-3 text-[14px] ${message.type === "ok" ? "bg-menthe-pale text-vert" : "bg-probleme-fond text-probleme"}`}>
              {message.texte}
            </p>
          )}
          <button className="btn-principal" disabled={envoi}>
            {envoi ? "Patientez…" : mode === "connexion" ? "Se connecter" : "Créer le compte"}
          </button>
          <button
            type="button"
            className="text-[14px] font-medium text-vert underline-offset-2 hover:underline"
            onClick={() => {
              setMode(mode === "connexion" ? "creation" : "connexion");
              setMessage(null);
            }}
          >
            {mode === "connexion" ? "Première utilisation ? Créer le compte" : "J'ai déjà un compte"}
          </button>
        </form>
      </div>
    </div>
  );
}
