alter table public.parametres add column taux_dime numeric not null default 10;
grant select (taux_dime) on public.parametres to authenticated;
grant update (taux_dime) on public.parametres to authenticated;

create table public.dimes_versees (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  montant int not null check (montant > 0),
  note text,
  created_at timestamptz not null default now()
);
alter table public.dimes_versees enable row level security;
create policy "proprietaire" on public.dimes_versees for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());

-- Bénéfice encaissé par jour : part d'intérêt de chaque versement (intérêt / total dû)
create or replace function public.benefices_par_jour(debut date, fin date)
returns table (jour date, encaisse int, benefice numeric)
language sql stable security invoker set search_path = public as $$
  select v.date, sum(v.montant)::int,
         sum(v.montant::numeric * (p.total_du - p.montant) / p.total_du)
  from public.versements v join public.prets p on p.id = v.pret_id
  where v.date between debut and fin
  group by v.date order by v.date;
$$;
grant execute on function public.benefices_par_jour(date, date) to authenticated;
