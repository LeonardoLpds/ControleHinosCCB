-- Issue #10: trigram search and normalized exact matching for Comum Congregação
-- names, used by the anonymous Tela 1 (Inicial) before sign-in.
--
-- Rollback (forward-only migration; no data is changed):
--   drop function if exists public.find_exact_congregation(text);
--   drop function if exists public.search_congregations(text);
--   drop index if exists public.congregations_normalized_name_trgm_idx;
--   drop index if exists public.congregations_name_trgm_idx;
--   drop function if exists public.normalize_congregation_name(text);
--   drop extension if exists unaccent;
--   drop extension if exists pg_trgm;

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Canonical form shared by search and exact matching: no accents, lowercase,
-- single spaces. Immutable so it can back the trigram expression index below.
create function public.normalize_congregation_name(input text)
returns text language sql immutable set search_path = ''
as $$
  select lower(trim(regexp_replace(extensions.unaccent(coalesce(input, '')), '\s+', ' ', 'g')))
$$;

create index congregations_name_trgm_idx
  on public.congregations using gin (name extensions.gin_trgm_ops);

-- The RPCs compare normalized names, so the similarity index must use the same
-- normalized expression to stay sargable.
create index congregations_normalized_name_trgm_idx
  on public.congregations using gin ((public.normalize_congregation_name(name)) extensions.gin_trgm_ops);

create function public.search_congregations(query_text text)
returns table(id uuid, name text, city text, score real)
language sql stable security definer set search_path = ''
as $$
  select
    c.id,
    c.name,
    c.city,
    extensions.similarity(public.normalize_congregation_name(c.name), public.normalize_congregation_name(query_text))::real as score
  from public.congregations c
  where length(trim(query_text)) >= 2
    and (
      extensions.similarity(public.normalize_congregation_name(c.name), public.normalize_congregation_name(query_text)) > 0.15
      or public.normalize_congregation_name(c.name) like '%' || public.normalize_congregation_name(query_text) || '%'
    )
  order by score desc, c.name asc
  limit 8
$$;

create function public.find_exact_congregation(query_text text)
returns uuid language sql stable security definer set search_path = ''
as $$
  select c.id
  from public.congregations c
  where public.normalize_congregation_name(c.name) = public.normalize_congregation_name(query_text)
  order by c.created_at
  limit 1
$$;

revoke all on function public.normalize_congregation_name(text) from public, anon, authenticated;
revoke all on function public.search_congregations(text), public.find_exact_congregation(text) from public, anon, authenticated;
grant execute on function public.search_congregations(text), public.find_exact_congregation(text) to anon, authenticated;
