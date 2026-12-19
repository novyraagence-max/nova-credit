export function Icone({ taille = 40, inverse = false }: { taille?: number; inverse?: boolean }) {
  return (
    <svg viewBox="0 0 160 160" width={taille} height={taille} aria-hidden="true">
      <rect width="160" height="160" rx="40" fill={inverse ? "#FFFFFF" : "#0B3D2E"} />
      <path
        d="M50 118V78a30 30 0 0 1 60 0v40"
        fill="none"
        stroke={inverse ? "#0B3D2E" : "#FFFFFF"}
        strokeWidth="20"
        strokeLinecap="round"
      />
      <path d="M124 20Q127 33 140 36Q127 39 124 52Q121 39 108 36Q121 33 124 20Z" fill={inverse ? "#10B981" : "#6EE7B7"} />
    </svg>
  );
}

export function Logo({ taille = 40, inverse = false }: { taille?: number; inverse?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="Nova Crédit">
      <Icone taille={taille} inverse={inverse} />
      <span className="flex flex-col leading-none">
        <span className={`font-titre font-semibold ${inverse ? "text-white" : "text-titre"}`} style={{ fontSize: taille * 0.55 }}>
          nova
        </span>
        <span className={`font-titre font-light ${inverse ? "text-[#A7F3D0]" : "text-vert"}`} style={{ fontSize: taille * 0.3 }}>
          crédit
        </span>
      </span>
    </span>
  );
}
