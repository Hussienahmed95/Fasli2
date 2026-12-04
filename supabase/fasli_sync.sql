-- Run once in this Supabase project's SQL Editor as the table owner.
-- Existing unassigned rows remain untouched. Admins may import rows by assigning
-- fasli_owner (teacher UUID) and fasli_local_id (stable ID) to a student.
begin;
alter table public.students add column if not exists fasli_owner uuid,
  add column if not exists fasli_local_id text;
alter table public.attendance_logs add column if not exists fasli_owner uuid;
create unique index if not exists fasli_student_identity on public.students(fasli_owner,fasli_local_id);
create unique index if not exists fasli_daily_identity on public.attendance_logs(student_id,session_date) where fasli_owner is not null;
create schema if not exists fasli_private;
revoke all on schema fasli_private from public,anon,authenticated;
create table if not exists fasli_private.checkpoints(owner_id uuid primary key, revision bigint not null, payload jsonb not null);
alter table public.students enable row level security;
alter table public.attendance_logs enable row level security;
drop policy if exists fasli_isolate on public.students;
create policy fasli_isolate on public.students as restrictive to anon,authenticated using (fasli_owner is null) with check (fasli_owner is null);
drop policy if exists fasli_isolate on public.attendance_logs;
create policy fasli_isolate on public.attendance_logs as restrictive to anon,authenticated using (fasli_owner is null) with check (fasli_owner is null);
create or replace function public.fasli_sync(p_secret text,p_owner uuid,p_revision bigint,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  prev jsonb; last_rev bigint; cloud_students jsonb; cloud_logs jsonb;
begin
  if p_secret is null or encode(sha256(convert_to(p_secret,'UTF8')),'hex') <> 'a87c0a34203f243009e7b461959e70b0a0c49df9a96d7612cbebb8820772ba49' then
    raise exception 'Unauthorized' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
  select payload,revision into prev,last_rev from fasli_private.checkpoints where owner_id=p_owner;
  if last_rev > p_revision then return jsonb_build_object('stale',true); end if;
  if last_rev is null or last_rev < p_revision then
    delete from public.attendance_logs l using public.students s
      where l.student_id=s.id and s.fasli_owner=p_owner and l.fasli_owner=p_owner
      and (prev->'marks') ? (l.session_date::text||'|'||s.fasli_local_id)
      and not ((p_payload->'marks') ? (l.session_date::text||'|'||s.fasli_local_id));
    delete from public.students s where s.fasli_owner=p_owner and (prev->'students') ? s.fasli_local_id
      and not ((p_payload->'students') ? s.fasli_local_id);
    insert into public.students(id,fasli_owner,fasli_local_id,full_name,class_name,barcode,present_count)
      select gen_random_uuid(),p_owner,k,v->>'full_name',v->>'class_name',v->>'barcode',0
      from jsonb_each(p_payload->'students') as x(k,v) where v is distinct from prev->'students'->k
      on conflict(fasli_owner,fasli_local_id) do update set full_name=excluded.full_name,class_name=excluded.class_name,barcode=excluded.barcode;
    insert into public.attendance_logs(id,fasli_owner,student_id,session_date,status,recorded_at)
      select gen_random_uuid(),p_owner,s.id,split_part(k,'|',1)::date,v,now()
      from jsonb_each_text(p_payload->'marks') as x(k,v)
      join public.students s on s.fasli_owner=p_owner and s.fasli_local_id=substr(k,12)
      where v is distinct from prev->'marks'->>k
      on conflict(student_id,session_date) where fasli_owner is not null
      do update set status=excluded.status,recorded_at=excluded.recorded_at
      where public.attendance_logs.status is distinct from excluded.status;
    insert into fasli_private.checkpoints values(p_owner,p_revision,p_payload)
      on conflict(owner_id) do update set revision=excluded.revision,payload=excluded.payload;
  end if;
  with counts as (select s.id,count(l.id)::integer as n from public.students s left join public.attendance_logs l
    on l.student_id=s.id and l.fasli_owner=p_owner and l.status='present' where s.fasli_owner=p_owner group by s.id)
    update public.students s set present_count=c.n from counts c where c.id=s.id and s.present_count is distinct from c.n;
  select coalesce(jsonb_object_agg(fasli_local_id,jsonb_build_object('full_name',full_name,'class_name',class_name,'barcode',barcode)), '{}') into cloud_students from public.students where fasli_owner=p_owner;
  select coalesce(jsonb_object_agg(l.session_date::text||'|'||s.fasli_local_id,l.status),'{}') into cloud_logs
    from public.attendance_logs l join public.students s on s.id=l.student_id where s.fasli_owner=p_owner and l.fasli_owner=p_owner;
  return jsonb_build_object('students',cloud_students,'marks',cloud_logs);
end;
$fn$;
revoke all on function public.fasli_sync(text,uuid,bigint,jsonb) from public;
grant execute on function public.fasli_sync(text,uuid,bigint,jsonb) to anon;
notify pgrst,'reload schema';
commit;
