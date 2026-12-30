begin;

-- Store only generated fictional case content. No student identity or debate turns.
create table if not exists public.econ_policy_dojo_cases (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  case_data jsonb not null check (jsonb_typeof(case_data) = 'object')
);
create index if not exists econ_policy_dojo_cases_created_at_idx
  on public.econ_policy_dojo_cases (created_at desc);

alter table public.econ_policy_dojo_cases enable row level security;
revoke all on public.econ_policy_dojo_cases from public, anon, authenticated;
grant select, insert on public.econ_policy_dojo_cases to service_role;

commit;
