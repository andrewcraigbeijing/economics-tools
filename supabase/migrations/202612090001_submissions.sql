-- Run in your project's SQL Editor. This creates no public read/write policies.
create table if not exists public.econ_teachers (
 id text primary key, name text not null check(length(name) between 1 and 100),
 key_hash text unique not null check(key_hash ~ '^[a-f0-9]{64}$'), active boolean not null default true
);
create table if not exists public.econ_submissions (
 id uuid primary key, created_at timestamptz not null default now(), payload jsonb not null,
 review_code text unique check(review_code is null or review_code ~ '^[a-f0-9]{32}$'),
 feedback jsonb not null default '[]'::jsonb
);
alter table public.econ_teachers enable row level security;
alter table public.econ_submissions enable row level security;
revoke all on public.econ_teachers, public.econ_submissions from anon, authenticated;
grant all on public.econ_teachers, public.econ_submissions to service_role;
create index if not exists econ_submissions_created on public.econ_submissions(created_at);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('econ-diagrams','econ-diagrams',false,2100000,array['image/jpeg'])
on conflict(id) do update set public=false, file_size_limit=2100000, allowed_mime_types=array['image/jpeg'];

-- Database-side locking keeps limits correct across concurrent Edge instances.
create or replace function public.econ_save_submission(entry jsonb, peer_code text default null)
returns jsonb language plpgsql set search_path = public as $$
begin
 perform pg_advisory_xact_lock(894301251);
 if (select count(*) from public.econ_submissions)>=2000 then
  return jsonb_build_object('error','The inbox is full. Ask a teacher to remove older work.','status',507);
 end if;
 if (select count(*) from public.econ_submissions where created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=500 then
  return jsonb_build_object('error','The daily submission limit has been reached.','status',429);
 end if;
 insert into public.econ_submissions(id,payload,review_code) values ((entry->>'id')::uuid,entry,peer_code);
 return jsonb_build_object('id',entry->>'id','createdAt',entry->>'createdAt');
end $$;
create or replace function public.econ_append_feedback(code text, review jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare work public.econ_submissions;
begin
 select * into work from public.econ_submissions where review_code=code for update;
 if not found then return jsonb_build_object('error','Peer response not found.','status',404); end if;
 if jsonb_array_length(work.feedback)>=30 then return jsonb_build_object('error','This response already has 30 reviews.','status',429); end if;
 update public.econ_submissions set feedback=feedback||jsonb_build_array(review) where id=work.id;
 return jsonb_build_object('message','Peer feedback saved.');
end $$;
create or replace function public.econ_list_submissions()
returns jsonb language sql set search_path = public as $$
 select coalesce(jsonb_agg((payload-'answer'-'imagePath') || jsonb_build_object('hasImage',payload->>'imagePath' is not null,'preview',left(payload->>'answer',160)) order by created_at desc),'[]'::jsonb) from public.econ_submissions;
$$;
revoke all on function public.econ_save_submission(jsonb,text), public.econ_append_feedback(text,jsonb), public.econ_list_submissions() from public,anon,authenticated;
grant execute on function public.econ_save_submission(jsonb,text), public.econ_append_feedback(text,jsonb), public.econ_list_submissions() to service_role;
