-- Shared public search history; only the Edge Function service role can write or read directly.
create table if not exists public.econ_rwe_searches (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  query text not null check (char_length(query) between 8 and 400),
  course_level text not null check (course_level in ('SL', 'HL')),
  examples jsonb not null default '[]'::jsonb,
  limitations text not null default '',
  search_text text not null default ''
);
create index if not exists econ_rwe_searches_created_at_idx on public.econ_rwe_searches (created_at desc);
alter table public.econ_rwe_searches enable row level security;
revoke all on public.econ_rwe_searches from anon, authenticated;
grant select, insert on public.econ_rwe_searches to service_role;
