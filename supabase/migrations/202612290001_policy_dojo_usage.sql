begin;

-- A separate, adjustable daily budget for paid Policy Dojo turns.
create table if not exists public.econ_policy_dojo_settings (
  singleton boolean primary key default true check (singleton),
  daily_limit integer not null check (daily_limit >= 0)
);
insert into public.econ_policy_dojo_settings (singleton, daily_limit)
values (true, 60)
on conflict (singleton) do nothing;

create table if not exists public.econ_policy_dojo_usage (
  usage_day date primary key,
  calls integer not null check (calls >= 1)
);

alter table public.econ_policy_dojo_settings enable row level security;
alter table public.econ_policy_dojo_usage enable row level security;
revoke all on public.econ_policy_dojo_settings, public.econ_policy_dojo_usage from public, anon, authenticated;
grant select on public.econ_policy_dojo_settings to service_role;
grant select, insert, update on public.econ_policy_dojo_usage to service_role;

create or replace function public.econ_reserve_policy_dojo_call()
returns boolean
language sql
set search_path = ''
as $$
  with settings as (
    select daily_limit from public.econ_policy_dojo_settings where singleton
  ), reservation as (
    insert into public.econ_policy_dojo_usage as usage (usage_day, calls)
    select (statement_timestamp() at time zone 'Asia/Shanghai')::date, 1
    from settings where daily_limit > 0
    on conflict (usage_day) do update
      set calls = usage.calls + 1
      where usage.calls < (select daily_limit from settings)
    returning usage_day
  )
  select exists (select 1 from reservation);
$$;

revoke all on function public.econ_reserve_policy_dojo_call() from public, anon, authenticated;
grant execute on function public.econ_reserve_policy_dojo_call() to service_role;

commit;
