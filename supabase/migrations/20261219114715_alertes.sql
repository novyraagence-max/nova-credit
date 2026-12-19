-- Données des alertes du matin, lues par la tâche planifiée de Vercel (protégées par la clé cle_cron)
create or replace function public.donnees_alertes(cle text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p record;
begin
  select * into p from public.parametres where id = 1;
  if cle is null or cle <> p.cle_cron then raise exception 'cle invalide'; end if;
  return jsonb_build_object(
    'jours_alerte', p.jours_alerte,
    'abonnements', coalesce((select jsonb_agg(abonnement) from public.abonnements_push), '[]'::jsonb),
    'prets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pr.id, 'nom', c.nom, 'total_du', pr.total_du, 'deja_verse', pr.deja_verse,
        'versement_jour', pr.versement_jour, 'date_debut', pr.date_debut, 'date_fin_prevue', pr.date_fin_prevue,
        'verse', coalesce((select sum(v.montant) from public.versements v where v.pret_id = pr.id), 0)))
      from public.prets pr join public.clients c on c.id = pr.client_id
      where pr.statut = 'en_cours'), '[]'::jsonb)
  );
end; $$;

create or replace function public.retirer_abonnement(cle text, point text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if cle is null or cle <> (select cle_cron from public.parametres where id = 1) then raise exception 'cle invalide'; end if;
  delete from public.abonnements_push where endpoint = point;
end; $$;

revoke all on function public.donnees_alertes(text) from public;
revoke all on function public.retirer_abonnement(text, text) from public;
grant execute on function public.donnees_alertes(text) to anon, authenticated;
grant execute on function public.retirer_abonnement(text, text) to anon, authenticated;
