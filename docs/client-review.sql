-- Run once in a dedicated Supabase project's SQL editor.
begin;
create table public.brief_reviews (
  id uuid primary key,
  owner_hash text not null,
  client_hash text not null,
  version integer not null check (version >= 0),
  record jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.brief_reviews enable row level security;
revoke all on public.brief_reviews from public, anon, authenticated;
grant select, insert, update on public.brief_reviews to service_role;
commit;
