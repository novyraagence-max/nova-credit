-- Propriétaire unique : le premier compte créé devient propriétaire, les suivants n'ont accès à rien.
create table public.proprietaire (
  id int primary key default 1 check (id = 1),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.est_proprietaire() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.proprietaire where user_id = auth.uid());
$$;

create or replace function public.premier_compte_proprietaire() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.proprietaire (id, user_id) values (1, new.id) on conflict (id) do nothing;
  return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.premier_compte_proprietaire();

create table public.parametres (
  id int primary key default 1 check (id = 1),
  taux_interet numeric not null default 30,
  taux_caution numeric not null default 10,
  jours_alerte int not null default 3,
  cle_cron text not null default encode(gen_random_bytes(24), 'hex'),
  updated_at timestamptz not null default now()
);
insert into public.parametres (id) values (1);

create table public.bareme (
  montant int primary key check (montant > 0),
  versement_jour int not null check (versement_jour > 0)
);
insert into public.bareme (montant, versement_jour) values
  (30000, 2000), (50000, 2500), (75000, 3000), (100000, 3500), (150000, 5000);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  telephone text,
  zone text not null default 'Mixte',
  adresse text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.prets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  statut text not null default 'prevu' check (statut in ('prevu', 'en_cours', 'termine', 'annule')),
  montant int not null check (montant > 0),
  taux_interet numeric not null,
  total_du int not null,
  versement_jour int not null check (versement_jour > 0),
  caution int not null default 0,
  caution_payee boolean not null default false,
  caution_rendue boolean not null default false,
  caution_rendue_le date,
  date_prevue date,
  date_decaissement date,
  date_debut date,
  date_fin_prevue date,
  deja_verse int not null default 0,
  date_soldee date,
  notes text,
  created_at timestamptz not null default now()
);
create index on public.prets (client_id);
create index on public.prets (statut);

create table public.versements (
  id uuid primary key default gen_random_uuid(),
  pret_id uuid not null references public.prets(id) on delete cascade,
  date date not null,
  montant int not null check (montant >= 0),
  created_at timestamptz not null default now(),
  unique (pret_id, date)
);
create index on public.versements (date);

create table public.decharges (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  pret_id uuid references public.prets(id) on delete set null,
  chemin text not null,
  legende text,
  created_at timestamptz not null default now()
);
create index on public.decharges (client_id);

create table public.abonnements_push (
  endpoint text primary key,
  abonnement jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.proprietaire enable row level security;
alter table public.parametres enable row level security;
alter table public.bareme enable row level security;
alter table public.clients enable row level security;
alter table public.prets enable row level security;
alter table public.versements enable row level security;
alter table public.decharges enable row level security;
alter table public.abonnements_push enable row level security;

create policy "proprietaire lit" on public.proprietaire for select to authenticated using (user_id = auth.uid());
create policy "proprietaire" on public.bareme for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy "proprietaire" on public.clients for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy "proprietaire" on public.prets for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy "proprietaire" on public.versements for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy "proprietaire" on public.decharges for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy "proprietaire" on public.abonnements_push for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy "proprietaire" on public.parametres for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.parametres from anon, authenticated;
grant select (id, taux_interet, taux_caution, jours_alerte, updated_at) on public.parametres to authenticated;
grant update (taux_interet, taux_caution, jours_alerte, updated_at) on public.parametres to authenticated;

insert into storage.buckets (id, name, public) values ('decharges', 'decharges', false);
create policy "proprietaire lit decharges" on storage.objects for select to authenticated using (bucket_id = 'decharges' and public.est_proprietaire());
create policy "proprietaire ajoute decharges" on storage.objects for insert to authenticated with check (bucket_id = 'decharges' and public.est_proprietaire());
create policy "proprietaire supprime decharges" on storage.objects for delete to authenticated using (bucket_id = 'decharges' and public.est_proprietaire());
