-- Cycles de 30 jours ouvrables (lundi au samedi) pour le bilan des bénéfices et de la dîme.
-- debut_cycles : 1er jour du 1er cycle. Vide = date du premier décaissement.
alter table public.parametres add column debut_cycles date;
grant select (debut_cycles) on public.parametres to authenticated;
grant update (debut_cycles) on public.parametres to authenticated;
