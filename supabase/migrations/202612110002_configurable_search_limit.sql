begin;

-- One setting for RWE Genie and IA Buddy. Zero pauses paid searches.
create table if not exists public.econ_rwe_settings (
  singleton boolean primary key default true check (singleton),
  daily_limit integer not null check (daily_limit >= 0)
);

insert into public.econ_rwe_settings (singleton, daily_limit)
values (true, 30)
on conflict (singleton) do nothing;

alter table public.econ_rwe_settings enable row level security;
revoke all on public.econ_rwe_settings from public, anon, authenticated;
grant select on public.econ_rwe_settings to service_role;

-- Keep existing daily counts while allowing future counts above ten.
alter table public.econ_rwe_usage
  drop constraint if exists econ_rwe_usage_searches_check;
alter table public.econ_rwe_usage
  add constraint econ_rwe_usage_searches_check check (searches >= 1);

create or replace function public.econ_reserve_rwe_search()
returns boolean
language sql
set search_path = ''
as $$
  with settings as (
    select daily_limit from public.econ_rwe_settings where singleton
  ), reservation as (
    insert into public.econ_rwe_usage as usage (usage_day, searches)
    select (statement_timestamp() at time zone 'Asia/Shanghai')::date, 1
    from settings where daily_limit > 0
    on conflict (usage_day) do update
      set searches = usage.searches + 1
      where usage.searches < (select daily_limit from settings)
    returning usage_day
  )
  select exists (select 1 from reservation);
$$;

revoke all on function public.econ_reserve_rwe_search() from public, anon, authenticated;
grant execute on function public.econ_reserve_rwe_search() to service_role;

commit;
