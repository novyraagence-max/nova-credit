"use client";

import { f } from "@/lib/format";

export function Chargement({ texte = "Chargement…" }: { texte?: string }) {
  return <p className="py-10 text-center text-gris">{texte}</p>;
}

export function Erreur({ message }: { message: string }) {
  return <p className="rounded-xl bg-probleme-fond p-3 text-[14px] text-probleme">{message}</p>;
}

export function Chiffre({ titre, valeur, note, accent = false }: { titre: string; valeur: string; note?: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${accent ? "bg-foret text-white" : "carte"}`}>
      <p className={`text-[13px] font-medium ${accent ? "text-[#A7F3D0]" : "text-gris"}`}>{titre}</p>
      <p className={`chiffres mt-1 font-titre text-[26px] leading-tight font-semibold ${accent ? "text-white" : "text-foret"}`}>{valeur}</p>
      {note && <p className={`mt-0.5 text-[13px] ${accent ? "text-[#D1FAE5]" : "text-gris"}`}>{note}</p>}
    </div>
  );
}

export function Progression({ valeur }: { valeur: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-fond" role="progressbar" aria-valuenow={Math.round(valeur * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-emeraude" style={{ width: `${Math.round(valeur * 100)}%` }} />
    </div>
  );
}

export function Vide({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-bord p-6 text-center text-[15px] text-gris">{children}</p>;
}

export function Montant({ n }: { n: number }) {
  return <span className="chiffres whitespace-nowrap">{f(n)}</span>;
}

export function SelectZone({ zones, valeur, onChange }: { zones: string[]; valeur: string; onChange: (z: string) => void }) {
  if (zones.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-[14px] text-gris">
      Zone
      <select className="champ w-auto min-w-32" value={valeur} onChange={(e) => onChange(e.target.value)}>
        <option value="">Toutes</option>
        {zones.map((z) => (
          <option key={z} value={z}>{z}</option>
        ))}
      </select>
    </label>
  );
}
