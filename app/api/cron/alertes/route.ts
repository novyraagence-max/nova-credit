import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { aujourdhui, joursOuvresEntre, nIemeJourOuvre } from "@/lib/calculs";
import { dCourt } from "@/lib/format";

export const dynamic = "force-dynamic";

type Donnees = {
  jours_alerte: number;
  abonnements: webpush.PushSubscription[];
  prets: { id: string; nom: string; total_du: number; deja_verse: number; versement_jour: number; date_debut: string | null; date_fin_prevue: string | null; verse: number }[];
};

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Non autorisé", { status: 401 });
  }
  const cle = process.env.NOVA_CLE_CRON;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!cle || !pub || !priv) return new Response("Configuration incomplète", { status: 500 });

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!, { auth: { persistSession: false } });
  const r = await supabase.rpc("donnees_alertes", { cle });
  if (r.error) return new Response(r.error.message, { status: 500 });
  const donnees = r.data as Donnees;

  // Heure d'Afrique de l'Ouest/Centrale : le cron tourne à 7 h UTC, la date UTC suffit
  const jour = aujourdhui();
  const alertes = donnees.prets
    .map((p) => {
      const reste = Math.max(0, p.total_du - p.deja_verse - p.verse);
      const joursRestants = Math.ceil(reste / p.versement_jour);
      const depart = p.date_debut && p.date_debut > jour ? p.date_debut : jour;
      const fin = reste > 0 ? nIemeJourOuvre(depart, joursRestants) : null;
      return { nom: p.nom, reste, fin, joursRestants };
    })
    .filter((a) => a.fin && joursOuvresEntre(jour, a.fin) <= donnees.jours_alerte)
    .sort((a, b) => (a.fin! < b.fin! ? -1 : 1));

  if (alertes.length === 0 || donnees.abonnements.length === 0) {
    return Response.json({ envoye: 0, alertes: alertes.length });
  }

  const aujourdHui = alertes.filter((a) => a.fin === jour);
  const titre =
    aujourdHui.length > 0
      ? `${aujourdHui.length} prêt${aujourdHui.length > 1 ? "s finissent" : " finit"} aujourd'hui`
      : `${alertes.length} prêt${alertes.length > 1 ? "s finissent" : " finit"} bientôt`;
  const corps = alertes
    .slice(0, 6)
    .map((a) => `${a.nom} : ${a.fin === jour ? "dernier versement aujourd'hui" : `fin ${dCourt(a.fin)}`}`)
    .join("\n")
    .concat(alertes.length > 6 ? `\n+ ${alertes.length - 6} autre(s)` : "");

  webpush.setVapidDetails("mailto:alertes@nova-credit.app", pub, priv);
  let envoye = 0;
  for (const abo of donnees.abonnements) {
    try {
      await webpush.sendNotification(abo, JSON.stringify({ title: titre, body: corps, url: "/" }));
      envoye++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await supabase.rpc("retirer_abonnement", { cle, point: abo.endpoint });
    }
  }
  return Response.json({ envoye, alertes: alertes.length });
}
