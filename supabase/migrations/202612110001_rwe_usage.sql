-- Records one shared count per China calendar day. No student queries or account details.
create table if not exists public.econ_rwe_usage (
  usage_day date primary key,
  searches integer not null check (searches between 1 and 10)
);

alter table public.econ_rwe_usage enable row level security;
revoke all on public.econ_rwe_usage from public, anon, authenticated;
grant select, insert, update on public.econ_rwe_usage to service_role;

-- One atomic reservation before each DeepSeek call, including concurrent requests.
create or replace function public.econ_reserve_rwe_search()
returns boolean
language sql
set search_path = ''
as $$
  with reservation as (
    insert into public.econ_rwe_usage (usage_day, searches)
    values ((statement_timestamp() at time zone 'Asia/Shanghai')::date, 1)
    on conflict (usage_day) do update
      set searches = econ_rwe_usage.searches + 1
      where econ_rwe_usage.searches < 10
    returning usage_day
  )
  select exists (select 1 from reservation);
$$;

revoke all on function public.econ_reserve_rwe_search() from public, anon, authenticated;
grant execute on function public.econ_reserve_rwe_search() to service_role;
