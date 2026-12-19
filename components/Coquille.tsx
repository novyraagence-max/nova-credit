"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { suivreTelephone } from "@/lib/theme";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { Logo } from "./Logo";
import { IcAccueil, IcBilan, IcClients, IcDecaisser, IcJour, IcReglages, IcSemaine } from "./Icones";

const LIENS = [
  { href: "/", label: "Accueil", court: "Accueil", Ic: IcAccueil },
  { href: "/jour", label: "Versements du jour", court: "Jour", Ic: IcJour },
  { href: "/semaine", label: "Fiches de la semaine", court: "Semaine", Ic: IcSemaine },
  { href: "/clients", label: "Clients", court: "Clients", Ic: IcClients },
  { href: "/decaissements", label: "Décaissements", court: "Décaisser", Ic: IcDecaisser },
  { href: "/bilan", label: "Bilan et dîme", court: "Bilan", Ic: IcBilan },
  { href: "/parametres", label: "Réglages", court: "Réglages", Ic: IcReglages },
];

function actif(chemin: string, href: string) {
  return href === "/" ? chemin === "/" : chemin.startsWith(href);
}

export function Coquille({ children }: { children: React.ReactNode }) {
  const chemin = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [proprio, setProprio] = useState<boolean | undefined>(undefined);
  const pageConnexion = chemin === "/connexion";

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const arreterTheme = suivreTelephone();
    return () => {
      data.subscription.unsubscribe();
      arreterTheme();
    };
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    if (!session) {
      setProprio(undefined);
      if (!pageConnexion) router.replace("/connexion");
      return;
    }
    supabase
      .from("proprietaire")
      .select("user_id")
      .maybeSingle()
      .then(({ data }) => setProprio(!!data));
    if (pageConnexion) router.replace("/");
  }, [session, pageConnexion, router]);

  if (pageConnexion) return <>{children}</>;

  if (session === undefined || (session && proprio === undefined) || !session) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Logo taille={48} />
      </div>
    );
  }

  if (!proprio) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center p-6">
        <div className="carte p-6 text-center">
          <Logo taille={44} />
          <p className="mt-4 text-gris">Ce compte n&apos;a pas accès à Nova Crédit.</p>
          <button className="btn-secondaire mt-4" onClick={() => supabase.auth.signOut()}>
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh md:flex">
      {/* Menu latéral (ordinateur) */}
      <aside className="hidden w-64 shrink-0 flex-col gap-1 border-r border-bord bg-surface p-4 md:flex md:sticky md:top-0 md:h-dvh">
        <Link href="/" className="mb-6 px-2 pt-2">
          <Logo taille={40} />
        </Link>
        {LIENS.map(({ href, label, Ic }) => (
          <Link
            key={href}
            href={href}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium ${
              actif(chemin, href) ? "bg-foret text-white" : "text-gris hover:bg-fond"
            }`}
          >
            <Ic className="size-5" />
            {label}
          </Link>
        ))}
      </aside>

      {/* En-tête (téléphone) */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-bord bg-surface/95 px-4 py-2.5 backdrop-blur md:hidden">
        <Link href="/">
          <Logo taille={34} />
        </Link>
        <Link
          href="/parametres"
          aria-label="Réglages"
          className={`grid size-11 place-items-center rounded-xl ${actif(chemin, "/parametres") ? "bg-foret text-white" : "text-gris"}`}
        >
          <IcReglages />
        </Link>
      </header>

      <main className="min-w-0 flex-1 px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Barre du bas (téléphone) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-bord bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Navigation"
      >
        {LIENS.slice(0, 5).map(({ href, court, Ic }) => (
          <Link
            key={href}
            href={href}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              actif(chemin, href) ? "text-titre" : "text-gris/80"
            }`}
          >
            <span className={`grid h-7 w-12 place-items-center rounded-full ${actif(chemin, href) ? "bg-menthe-pale" : ""}`}>
              <Ic className="size-5" />
            </span>
            {court}
          </Link>
        ))}
      </nav>
    </div>
  );
}
