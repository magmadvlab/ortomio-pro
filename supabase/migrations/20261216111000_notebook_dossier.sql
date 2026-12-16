create or replace function public.check_notebook_document_target() returns trigger
language plpgsql security invoker set search_path='' as $$
declare scope_column text; scope_id uuid; present boolean; allowed_kinds text[];
begin
  if new.target_table='notebook_monitoring_register' then
    if new.event_kind<>'Ispezione' or not exists(select from public.notebook_monitoring_register m
      where m.garden_id=new.garden_id and m.id=new.target_id and m.payload->>'kind'='ispezione')
      then raise exception 'unavailable_document_target'; end if;
    return new;
  elsif new.target_table='notebook_operation_records' then
    if new.event_kind<>'Operazione' or not exists(select from public.notebook_operation_records o
      where o.garden_id=new.garden_id and o.id=new.target_id and o.operation<>'Calcola botte')
      then raise exception 'unavailable_document_target'; end if;
    return new;
  elsif new.target_table in ('farm_profiles','farm_operators','farm_equipment') then
    scope_column := 'user_id'; scope_id := auth.uid();
  elsif new.target_table in ('farm_parcels','farm_estates','certified_suppliers','treatment_register',
    'fertilizer_application_logs','watering_logs','mechanical_work_register','harvest_logs','garden_tasks','planting_batches') then
    scope_column := 'garden_id'; scope_id := new.garden_id;
  else
    raise exception 'unknown_document_target';
  end if;
  allowed_kinds := case new.target_table
    when 'treatment_register' then array['Trattamento']
    when 'fertilizer_application_logs' then array['Concimazione']
    when 'watering_logs' then array['Irrigazione']
    when 'mechanical_work_register' then array['Lavorazione']
    when 'harvest_logs' then array['Raccolta']
    when 'garden_tasks' then array['Semina','Trapianto']
    when 'planting_batches' then array['Semina','Trapianto']
    else array[''] end;
  if not new.event_kind=any(allowed_kinds) then raise exception 'invalid_document_event'; end if;
  execute format('select exists(select from public.%I where id=$1 and %I=$2)',new.target_table,scope_column)
    into present using new.target_id,scope_id;
  if not present then raise exception 'unavailable_document_target'; end if;
  return new;
end $$;

-- Preserve the existing owner check and the same transaction for all sources.
do $$ begin
  if to_regprocedure('public.notebook_snapshot_before_evidence(uuid,uuid,boolean)') is null then
    alter function public.notebook_snapshot(uuid,uuid,boolean) rename to notebook_snapshot_before_evidence;
  end if;
end $$;
revoke all on function public.notebook_snapshot_before_evidence(uuid,uuid,boolean) from public,anon,authenticated,service_role;
create or replace function public.notebook_snapshot(p_garden uuid,p_owner uuid,p_phyto boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb;
begin
  base:=public.notebook_snapshot_before_evidence(p_garden,p_owner,p_phyto);
  if p_phyto or p_owner is null then return base; end if;
  return base || jsonb_build_object('evidence',jsonb_build_object(
    'inspections',(select coalesce(jsonb_agg(m.payload order by m.sequence),'[]')
      from public.notebook_monitoring_register m where m.garden_id=p_garden and m.payload->>'kind'='ispezione'),
    'links',(select coalesce(jsonb_agg(jsonb_build_object('target_table',l.target_table,'target_id',l.target_id,
      'event_kind',l.event_kind,'document',jsonb_build_object('id',d.id,'category',d.category,'sha256',d.sha256,
      'createdAt',d.created_at,'supersedes',d.supersedes)) order by l.target_table,l.target_id,l.event_kind,d.id),'[]')
      from public.notebook_document_links l join public.notebook_documents d on d.garden_id=l.garden_id and d.id=l.document_id
      where l.garden_id=p_garden and l.event_kind<>'')
  ));
end $$;
revoke all on function public.notebook_snapshot(uuid,uuid,boolean) from public,anon;
grant execute on function public.notebook_snapshot(uuid,uuid,boolean) to authenticated,service_role;

-- A written reference is never proof of a signature or of delivery.
do $$
declare
  body text:=pg_get_functiondef('public.save_notebook_detail(uuid,text,uuid,bigint,uuid,text,jsonb)'::regprocedure);
  anchor text:='if k not in (''workCode'',';
  guard text:='if p_detail?''fertilizerId''';
begin
  if strpos(body,'''copyStatus''')>0 then return; end if;
  if strpos(body,anchor)=0 or strpos(body,guard)=0 then raise exception 'unexpected_detail_definition'; end if;
  body:=replace(body,anchor,'if k not in (''holder'',''buyer'',''copyStatus'',''copyVersion'',''copyDate'',''copyReceipt'',''workCode'',');
  body:=replace(body,guard,$logic$
   if p_detail ?| array['holder','buyer','copyStatus','copyVersion','copyDate','copyReceipt'] and p_table<>'treatment_register'
     or p_detail->>'copyStatus' not in ('Da consegnare','Accesso fornito','Copia consegnata')
     or p_detail?'copyDate' and ((p_detail->>'copyDate')::date::text<>p_detail->>'copyDate'
       or p_detail->>'copyDate'<entry->>'treatment_date'
       or p_detail->>'copyDate'>(now() at time zone 'Europe/Rome')::date::text)
     or p_detail->>'copyStatus' in ('Accesso fornito','Copia consegnata')
       and not (p_detail ?& array['client','copyDate','copyVersion','copyReceipt'])
     then raise exception 'invalid_copy_detail'; end if;
   $logic$ || guard);
  execute body;
end $$;

-- Distinct, time-limited authorization for a read-only campaign export.
-- No role or parcel assignment gives implicit access. No document paths or bytes.
create table if not exists public.notebook_export_grants(
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens on delete cascade,
  owner_id uuid not null default auth.uid(),
  recipient uuid not null references auth.users on delete cascade,
  period_from date not null, period_to date not null, expires_on date not null,
  created_at timestamptz not null default now(), revoked boolean not null default false,
  check (period_to>=period_from and period_to-period_from<=366 and recipient<>owner_id)
);
alter table public.notebook_export_grants enable row level security;
revoke all on public.notebook_export_grants from public,anon,authenticated;
grant select,insert(garden_id,recipient,period_from,period_to,expires_on),update(revoked) on public.notebook_export_grants to authenticated;
grant select on public.notebook_export_grants to service_role;
drop policy if exists export_owner on public.notebook_export_grants;
create policy export_owner on public.notebook_export_grants for select to authenticated
  using(owner_id=auth.uid() or (recipient=auth.uid() and not revoked and expires_on>=(now() at time zone 'Europe/Rome')::date));
drop policy if exists export_create on public.notebook_export_grants;
create policy export_create on public.notebook_export_grants for insert to authenticated
  with check(owner_id=auth.uid() and expires_on between (now() at time zone 'Europe/Rome')::date and (now() at time zone 'Europe/Rome')::date+365
    and exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid() and g.archived_at is null));
drop policy if exists export_revoke on public.notebook_export_grants;
create policy export_revoke on public.notebook_export_grants for update to authenticated
  using(owner_id=auth.uid() and not revoked) with check(owner_id=auth.uid() and revoked);
notify pgrst,'reload schema';
