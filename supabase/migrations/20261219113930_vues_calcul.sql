create or replace view public.prets_resume with (security_invoker = true) as
select p.*,
  coalesce((select sum(v.montant) from public.versements v where v.pret_id = p.id), 0)::int as verse,
  (select max(v.date) from public.versements v where v.pret_id = p.id and v.montant > 0) as dernier_versement
from public.prets p;

grant select on public.prets_resume to authenticated;

create or replace function public.verse_avant(jour date)
returns table (pret_id uuid, total int)
language sql stable security invoker set search_path = public as $$
  select v.pret_id, sum(v.montant)::int from public.versements v where v.date < jour group by v.pret_id;
$$;
grant execute on function public.verse_avant(date) to authenticated;
