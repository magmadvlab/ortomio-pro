-- Storico privato. I dati precedenti al primo salvataggio non sono retrodatati.
create table public.notebook_history (
  seq bigint generated always as identity primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  source_table text not null, source_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(), actor uuid,
  operation text not null check (operation in ('INSERT','UPDATE','DELETE','BASELINE','DETAIL')),
  payload jsonb not null, context jsonb not null, reason text,
  request_id uuid, unique(garden_id,request_id)
);
create index notebook_history_lookup on public.notebook_history(garden_id,source_table,source_id,seq desc);
alter table public.notebook_history enable row level security;
revoke all on public.notebook_history from public, anon, authenticated;
grant select on public.notebook_history to authenticated, service_role;
create policy notebook_history_owner on public.notebook_history for select to authenticated
using (exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.capture_notebook_history() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  r jsonb; ctx jsonb; owner_id uuid; g uuid; sid uuid; first_write boolean;
begin
  if tg_table_name='garden_tasks' and coalesce(case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end->>'task_type','') not in ('Sowing','Transplant')
    and (tg_op<>'UPDATE' or coalesce(to_jsonb(old)->>'task_type','') not in ('Sowing','Transplant')) then return null; end if;
  if tg_op='UPDATE' and (old.garden_id is distinct from new.garden_id or old.id<>new.id)
    then raise exception 'notebook_identity_change'; end if;
  r:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  g:=(r->>'garden_id')::uuid; sid:=(r->>'id')::uuid;
  if g is null then return null; end if;
  select user_id into owner_id from public.gardens where id=g for share;
  if not found then return null; end if;
  if auth.uid() is not null and auth.uid()<>owner_id then raise insufficient_privilege; end if;
  if tg_table_name='treatment_register' and (r->>'user_id')::uuid is distinct from owner_id then raise insufficient_privilege; end if;
  select h.context into ctx from public.notebook_history h
    where h.garden_id=g and h.source_table=tg_table_name and h.source_id=sid order by seq limit 1;
  first_write:=not found;
  if first_write then
    if tg_op='INSERT' then
      select jsonb_build_object('origin','recorded','parcel_id',p.id,'parcel_label',p.name,
        'pcg',p.pcg_reference,'municipality',p.cadastral_municipality,'sheet',p.sheet,'parcel',p.parcel,
        'farm_id',f.id,'cuaa',f.cuaa,'farm',f.legal_name) into ctx
        from public.farm_parcels p join public.farm_profiles f on f.id=p.farm_id and f.user_id=owner_id
        where p.garden_id=g and (case when tg_table_name='treatment_register' then p.id=(r->>'parcel_id')::uuid
          else p.field_row_id=(r->>'field_row_id')::uuid or p.zone_id=coalesce((r->>'zone_id')::uuid,
            (select zone_id from public.field_rows where id=(r->>'field_row_id')::uuid and garden_id=g)) end)
        order by (p.field_row_id is not null) desc,p.id limit 1;
    else
      ctx:='{"origin":"legacy"}';
      insert into public.notebook_history(garden_id,source_table,source_id,operation,payload,context)
        values(g,tg_table_name,sid,'BASELINE',to_jsonb(old),ctx);
    end if;
  end if;
  insert into public.notebook_history(garden_id,source_table,source_id,actor,operation,payload,context)
    values(g,tg_table_name,sid,auth.uid(),tg_op,r,coalesce(ctx,'{"origin":"unresolved"}'));
  return null;
end $$;
revoke all on function public.capture_notebook_history() from public,anon,authenticated;
do $$declare t text; begin
  foreach t in array array['treatment_register','fertilizer_application_logs','watering_logs',
    'mechanical_work_register','harvest_logs','planting_batches','garden_tasks'] loop
    execute format('create trigger zz_capture_notebook after insert or update or delete on public.%I
      for each row execute function public.capture_notebook_history()',t);
  end loop;
end $$;

-- Protegge anche un orto in cui rimangono soltanto revisioni di attività rimosse.
create function public.keep_notebook_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from auth.users where id=old.user_id) and
    (exists(select from public.notebook_history where garden_id=old.id)
      or exists(select from public.notebook_documents where garden_id=old.id))
    then raise exception 'garden_history_requires_archive'; end if;
  return old;
end $$;
create trigger keep_notebook_history before delete on public.gardens for each row execute function public.keep_notebook_history();

-- Integrazioni per riga. L'ID di richiesta rende sicuro il nuovo tentativo dopo un timeout.
create function public.save_notebook_detail(p_garden uuid,p_table text,p_id uuid,p_expected bigint,
  p_request uuid,p_reason text,p_detail jsonb) returns bigint language plpgsql security definer set search_path='' as $$
declare prev public.notebook_history%rowtype; entry jsonb; n bigint; k text; v text;
begin
  if p_table is null or p_table not in ('treatment_register','fertilizer_application_logs','watering_logs',
    'mechanical_work_register','harvest_logs','planting_batches','garden_tasks') or p_request is null
    or nullif(btrim(p_reason),'') is null or length(p_reason)>500
    or jsonb_typeof(p_detail) is distinct from 'object' or length(p_detail::text)>8192 then raise exception 'invalid_detail'; end if;
  perform from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for share;
  if not found then raise insufficient_privilege; end if;
  execute format('select to_jsonb(s) from public.%I s where garden_id=$1 and id=$2 for update',p_table)
    into entry using p_garden,p_id;
  if entry is null or entry->>'voided_at' is not null
    or (p_table='garden_tasks' and (coalesce(entry->>'task_type','') not in ('Sowing','Transplant')
      or entry->>'completed' is distinct from 'true')) then raise exception 'source_unavailable'; end if;
  select * into prev from public.notebook_history where garden_id=p_garden and request_id=p_request;
  if found then
    if prev.source_id is distinct from p_id or prev.source_table<>p_table or prev.payload<>p_detail or prev.reason<>p_reason
      then raise exception 'request_conflict'; end if;
    return prev.seq;
  end if;
  select * into prev from public.notebook_history where garden_id=p_garden and source_table=p_table and source_id=p_id order by seq desc limit 1;
  if coalesce(prev.seq,0) is distinct from p_expected then raise exception 'revision_conflict'; end if;
  for k,v in select * from jsonb_each_text(p_detail) loop
    if jsonb_typeof(p_detail->k)<>'string' or length(v)>500 or btrim(v)='' then raise exception 'invalid_value'; end if;
    if k not in ('firstNote','medium','converted','cropHa','fraction','latitude','longitude','reference','labelVersion',
      'phosphorus','basis','nitrogen','potassium','waterSource','permit','permitExpiry','fertilizerId','waterArea',
      'client','compiler','executor','signing','equipmentCheck','adjusted','sprayVolume','fertilizerKind','declaredTotal','totalUnit')
      then raise exception 'unknown_detail'; end if;
    if k in ('firstNote','converted','permitExpiry','equipmentCheck','adjusted') and
       (v!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or v::date::text<>v) then raise exception 'invalid_date'; end if;
    if k in ('cropHa','waterArea','sprayVolume','declaredTotal','phosphorus','nitrogen','potassium','latitude','longitude') then
      if v!~'^-?[0-9]{1,12}([.][0-9]{1,12})?$' then raise exception 'invalid_number'; end if;
      if (k in ('cropHa','waterArea','sprayVolume','declaredTotal') and v::numeric<=0)
        or (k in ('phosphorus','nitrogen','potassium') and v::numeric not between 0 and 100)
        or (k='latitude' and abs(v::numeric)>90) or (k='longitude' and abs(v::numeric)>180) then raise exception 'out_of_range'; end if;
    end if;
  end loop;
  if p_detail->>'medium' not in ('carta','digitale','ignoto') or p_detail->>'basis' not in ('P','P2O5')
    or p_detail->>'totalUnit' not in ('kg','L')
    or p_detail->>'firstNote'<entry->>'treatment_date'
    or p_detail->>'converted'<coalesce(p_detail->>'firstNote',entry->>'treatment_date')
    or greatest(p_detail->>'firstNote',p_detail->>'converted')>(now() at time zone 'Europe/Rome')::date::text
    then raise exception 'invalid_detail'; end if;
  if p_detail?'fertilizerId' and not exists(select from public.fertilizer_application_logs
    where garden_id=p_garden and id=(p_detail->>'fertilizerId')::uuid) then raise exception 'invalid_fertilizer'; end if;
  -- La prima integrazione di una voce preesistente deve preservarne anche la fonte.
  if prev.seq is null then
    insert into public.notebook_history(garden_id,source_table,source_id,operation,payload,context)
      values(p_garden,p_table,p_id,'BASELINE',entry,'{"origin":"legacy"}');
  end if;
  insert into public.notebook_history(garden_id,source_table,source_id,actor,operation,payload,context,reason,request_id)
    values(p_garden,p_table,p_id,auth.uid(),'DETAIL',p_detail,coalesce(prev.context,'{"origin":"legacy"}'),p_reason,p_request) returning seq into n;
  return n;
end $$;
revoke all on function public.save_notebook_detail(uuid,text,uuid,bigint,uuid,text,jsonb) from public,anon;
grant execute on function public.save_notebook_detail(uuid,text,uuid,bigint,uuid,text,jsonb) to authenticated;

-- Proiezione privata e coerente. Una singola istantanea MVCC anche oltre il limite di pagina PostgREST.
create function public.notebook_snapshot(p_garden uuid,p_owner uuid,p_phyto boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t text; rows_json jsonb; result jsonb:='{}';
begin
  p_owner:=coalesce(p_owner,auth.uid());
  if not exists(select from public.gardens where id=p_garden and user_id=p_owner)
    or (auth.uid() is distinct from p_owner and coalesce(auth.role(),'')<>'service_role') then raise insufficient_privilege; end if;
  foreach t in array array['treatment_register','fertilizer_application_logs','watering_logs','mechanical_work_register',
    'harvest_logs','planting_batches','garden_tasks','farm_parcels','field_rows'] loop
    if p_phyto and t not in ('treatment_register','farm_parcels') then continue; end if;
    execute format('select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object(''book_version'',h.seq,
      ''book_context'',coalesce(h.context,''{"origin":"legacy"}''::jsonb),
      ''book_detail'',case when h.operation=''DETAIL'' then h.payload else ''{}''::jsonb end,
      ''book_recheck'',coalesce(h.operation=''UPDATE'' and exists(select from public.notebook_history d
        where d.garden_id=s.garden_id and d.source_table=$2 and d.source_id=s.id and d.operation=''DETAIL''),false))
      order by s.id),''[]''::jsonb)
      from public.%I s left join lateral (select seq,operation,payload,context from public.notebook_history
        where garden_id=$1 and source_table=$2 and source_id=s.id order by seq desc limit 1) h on true
      where s.garden_id=$1 %s', t,
      case t when 'treatment_register' then 'and s.user_id=$3'
        when 'garden_tasks' then 'and s.task_type in (''Sowing'',''Transplant'',''Harvest'')' else '' end)
      into rows_json using p_garden,t,p_owner;
    result:=result||jsonb_build_object(t,rows_json);
  end loop;
  return result;
end $$;
revoke all on function public.notebook_snapshot(uuid,uuid,boolean) from public,anon;
grant execute on function public.notebook_snapshot(uuid,uuid,boolean) to authenticated,service_role;

create table public.notebook_documents(
  id uuid primary key default gen_random_uuid(), garden_id uuid not null references public.gardens on delete cascade,
  created_by uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  category text not null, title text not null check(length(btrim(title)) between 1 and 200),
  campaign int not null check(campaign between 1900 and 2200), reference text, valid_until date,
  path text not null unique, sha256 text not null check(sha256~'^[0-9a-f]{64}$'),
  supersedes uuid references public.notebook_documents(id), reason text,
  check (supersedes is null or coalesce(length(btrim(reason)),0)>0)
);
alter table public.notebook_documents enable row level security;
revoke all on public.notebook_documents from public,anon,authenticated;
grant select on public.notebook_documents to authenticated;
grant select,insert on public.notebook_documents to service_role;
create policy book_docs_owner on public.notebook_documents for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create unique index notebook_replacement on public.notebook_documents(supersedes) where supersedes is not null;
create function public.guard_book_document() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform from public.gardens where id=new.garden_id and user_id=new.created_by and archived_at is null for share;
  if not found or (new.supersedes is not null and not exists(select from public.notebook_documents
    where id=new.supersedes and garden_id=new.garden_id and campaign=new.campaign)) then raise insufficient_privilege; end if;
  return new;
end $$;
create trigger guard_book_document before insert on public.notebook_documents for each row execute function public.guard_book_document();
-- Bucket privato con accesso esclusivamente dal server, dopo verifica della proprietà.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('notebook-private','notebook-private',false,5242880,array['application/pdf','image/jpeg','image/png']);

alter table public.notebook_shares drop constraint if exists notebook_share_scope,
  add constraint notebook_share_scope check (revoked_at is not null or
    (period_from is not null and period_to is not null and period_from <= period_to
     and treatment_ids is not null and cardinality(treatment_ids) between 1 and 1000
     and expires_at is not null and isfinite(expires_at) and expires_at <= created_at + interval '365 days 1 minute'));
