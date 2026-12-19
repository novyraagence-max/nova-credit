# Nova Crédit

Application personnelle de suivi des prêts : décaissements, versements du jour, fiches de la semaine (PDF), cautions, décharges en photo, bénéfices et dîme, alertes de fin de prêt.

- **Site** : Next.js, hébergé sur Vercel
- **Données et photos** : Supabase (projet `nova-credit`, région Paris)
- **Charte de marque** : `docs/BRANDING.md`
- **Structure de la base** : `supabase/migrations/`

## Règles de calcul

- À rembourser = montant × (1 + intérêt), intérêt 30 % par défaut
- Caution = 10 % du montant, payée à part avant le décaissement
- Versement par jour selon le barème (modifiable dans Réglages) ; nombre de versements = arrondi supérieur de (total ÷ versement), le dernier peut être plus petit
- Pas de versement le dimanche ; le premier versement est le jour ouvré qui suit le décaissement
- Bénéfice d'un versement = versement × intérêt ÷ total dû ; dîme = taux de dîme × bénéfice (jamais sur le capital)

## Variables d'environnement (Vercel)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NOVA_CLE_CRON`, `CRON_SECRET`.
