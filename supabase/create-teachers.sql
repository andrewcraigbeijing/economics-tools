-- OPTIONAL: create NEW Supabase Teacher 1–10 keys if no accounts were imported.
-- Earlier privately prepared local keys are NOT these keys. To preserve those,
-- import their IDs, names and key hashes instead. Never import raw handouts.
-- Run only in your private SQL Editor. Copy the result into a private password
-- manager immediately: raw keys cannot be recovered from their stored hashes.
-- Refuses to change/rotate an existing teacher roster.
do $$ begin
 if exists(select 1 from public.econ_teachers) then
  raise exception 'Teacher accounts already exist. No keys changed.';
 end if;
end $$;
with generated as materialized (
 select 'teacher-'||n as id, 'Teacher '||n as name,
 replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','') as login_key
 from generate_series(1,10) n
), inserted as (
 insert into public.econ_teachers(id,name,key_hash)
 select id,name,encode(sha256(convert_to(login_key,'UTF8')),'hex') from generated
 returning id
)
select g.name,g.login_key from generated g join inserted i using(id) order by substring(g.id from 9)::integer;
