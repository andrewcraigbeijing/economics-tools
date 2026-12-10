-- Records one shared count per China calendar day. No images or student data.
create table if not exists public.econ_diagram_usage (
  usage_day date primary key,
  reviews integer not null check (reviews between 1 and 10)
);

alter table public.econ_diagram_usage enable row level security;
revoke all on public.econ_diagram_usage from public, anon, authenticated;
grant select, insert, update on public.econ_diagram_usage to service_role;

-- One atomic reservation before each Qwen call, including concurrent requests.
create or replace function public.econ_reserve_diagram_review()
returns boolean
language sql
set search_path = ''
as $$
  with reservation as (
    insert into public.econ_diagram_usage (usage_day, reviews)
    values ((statement_timestamp() at time zone 'Asia/Shanghai')::date, 1)
    on conflict (usage_day) do update
      set reviews = econ_diagram_usage.reviews + 1
      where econ_diagram_usage.reviews < 10
    returning usage_day
  )
  select exists (select 1 from reservation);
$$;

revoke all on function public.econ_reserve_diagram_review() from public, anon, authenticated;
grant execute on function public.econ_reserve_diagram_review() to service_role;
