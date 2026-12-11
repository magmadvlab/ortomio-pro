create table public.notebook_legacy_snapshots (
  id uuid primary key default gen_random_uuid(), garden_id uuid not null references public.gardens on delete cascade,
  source_user uuid not null references auth.users, source_key text not null, kind text not null, campaign smallint,
  checksum text not null, original text not null, recorded_at timestamptz not null default now(),
  unique(garden_id,source_user,source_key,checksum)
);
create table public.notebook_legacy_items (
  snapshot_id uuid not null references public.notebook_legacy_snapshots on delete cascade,
  position integer not null, source_id text, canonical_id uuid, outcome text not null,
  primary key(snapshot_id,position)
);
alter table public.notebook_legacy_snapshots enable row level security;
alter table public.notebook_legacy_items enable row level security;
revoke all on public.notebook_legacy_snapshots,public.notebook_legacy_items from public,anon,authenticated;
grant select on public.notebook_legacy_snapshots,public.notebook_legacy_items to authenticated;
create policy legacy_snapshot_read on public.notebook_legacy_snapshots for select to authenticated
using (source_user=auth.uid() and public.notebook_access(garden_id,'read'));
create policy legacy_item_read on public.notebook_legacy_items for select to authenticated
using (exists(select from public.notebook_legacy_snapshots s where s.id=snapshot_id));

create function public.capture_notebook_legacy(p_garden uuid,p_key text,p_original text,p_checksum text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  pair text:='["'||auth.uid()::text||'","'||p_garden::text||'"]';
  prefix text:='ortomio:qdc:cycles:v1:'||pair;
  suffix text; category text; year smallint; result uuid;
begin
  perform public.lock_notebook_register(p_garden,0,'gardens');
  if not exists(select from public.gardens where id=p_garden and user_id=auth.uid()) then raise exception 'source_owner_required'; end if;
  if p_checksum is distinct from encode(sha256(convert_to(p_original,'UTF8')),'hex') or p_original is null then raise exception 'checksum_mismatch'; end if;
  if starts_with(p_key,prefix) then
    suffix:=substr(p_key,length(prefix)+1);
    category:=case suffix when '' then 'cycles' when ':delivery-sites' then 'sites' when ':cadastre' then 'cadastre'
      when ':cadastral-rotations' then 'rotations' else null end;
    if suffix ~ '^:(irrigation|fertilization)-areas:[0-9]{4}$' then
      category:=split_part(suffix,':',2); year:=split_part(suffix,':',3)::smallint;
    end if;
  else
    select k into category from unnest(array['monitoraggi','materiali','sementi','piantine','fertilizzanti']) k
      where p_key='ortomio:qdc:'||k||':v1:'||pair;
  end if;
  if category is null then raise exception 'invalid_source'; end if;
  insert into public.notebook_legacy_snapshots(garden_id,source_user,source_key,kind,campaign,checksum,original)
    values(p_garden,auth.uid(),p_key,category,year,p_checksum,p_original) on conflict do nothing;
  select id into strict result from public.notebook_legacy_snapshots where garden_id=p_garden and source_user=auth.uid() and source_key=p_key and checksum=p_checksum and original=p_original;
  return result;
end $$;
revoke all on function public.capture_notebook_legacy(uuid,text,text,text) from public,anon;
grant execute on function public.capture_notebook_legacy(uuid,text,text,text) to authenticated;

create function public.notebook_legacy_id(garden uuid,kind text,source text) returns uuid
language sql immutable strict set search_path='' as $$
  select case when source ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then source::uuid
    else substr(encode(sha256(convert_to(jsonb_build_array(garden,kind,source)::text,'UTF8')),'hex'),1,32)::uuid end;
$$;

create table public.notebook_legacy_rotations (
  garden_id uuid not null references public.gardens on delete cascade, id uuid primary key, campaign smallint not null,
  payload jsonb not null
);
alter table public.notebook_legacy_rotations enable row level security;
revoke all on public.notebook_legacy_rotations from public,anon,authenticated;
grant select on public.notebook_legacy_rotations to authenticated;
create policy legacy_rotations_read on public.notebook_legacy_rotations for select to authenticated using(public.notebook_access(garden_id,'read'));

-- Executes a single aggregate. Only the snapshot coordinator can call this function.
create function public.restore_notebook_item(g uuid, kind text,yr smallint, item jsonb,mapped uuid) returns void
language plpgsql security definer set search_path='' as $$
declare body jsonb:=item; actual jsonb; cycles jsonb; v_name text; expected bigint; element jsonb;
begin
  case kind
  when 'cycles' then
    body:=(item-'revision') || jsonb_build_object('id',mapped,'protocolChanges',coalesce(item->'protocolChanges','[]'));
    if exists(select from public.notebook_production_cycles c where c.garden_id=g and c.id<>mapped and
      c.parcel_id=(item->>'parcel')::uuid and c.campaign=(item->>'year')::smallint and
      (nullif(item#>>'{fields,code}','')=c.fields->>'code' or
       (lower(item#>>'{fields,name}')=lower(c.fields->>'name') and item#>>'{fields,start}'=c.fields->>'start')))
      then raise exception 'identity_conflict'; end if;
    perform public.save_notebook_cycles(g,jsonb_build_array(body||'{"revision":0}'));
    select public.notebook_cycle_payload(c) into actual from public.notebook_production_cycles c where c.id=mapped and c.garden_id=g;
  when 'sites' then
    v_name:=btrim(item#>>'{}');
    if jsonb_typeof(item)<>'string' then raise exception 'invalid_site'; end if;
    if exists(select from public.notebook_delivery_sites d where d.garden_id=g and lower(d.name)=lower(v_name) and d.name<>v_name)
      then raise exception 'identity_conflict'; end if;
    insert into public.notebook_delivery_sites values(g,v_name) on conflict do nothing;
    select to_jsonb(d.name) into actual from public.notebook_delivery_sites d where d.garden_id=g and d.name=btrim(item#>>'{}');
    body:=to_jsonb(v_name);
  when 'cadastre' then
    select jsonb_agg(a||jsonb_build_object('cycleId',public.notebook_legacy_id(g,'cycles',a->>'cycleId')) order by public.notebook_legacy_id(g,'cycles',a->>'cycleId'))
      into cycles from jsonb_array_elements(item->'allocations') a;
    body:=item||jsonb_build_object('id',mapped,'allocations',coalesce(cycles,'[]'));
    select payload into actual from public.notebook_cadastre_register where garden_id=g and id=mapped;
    if actual is null then
      perform public.save_notebook_cadastre(g,body,0);
      select payload into actual from public.notebook_cadastre_register where garden_id=g and id=mapped;
    end if;
  when 'fertilization-areas','irrigation-areas' then
    select jsonb_agg(public.notebook_legacy_id(g,'cycles',u) order by public.notebook_legacy_id(g,'cycles',u))
      into cycles from jsonb_array_elements_text(item->'unitIds') u;
    body:=item||jsonb_build_object('id',mapped,'unitIds',cycles);
    if kind='fertilization-areas' then
      select payload into actual from public.notebook_fertilization_register where garden_id=g and id=mapped and campaign=yr;
      if actual is null then
        perform public.save_notebook_fertilization_area(g,yr,body,0);
        select payload into actual from public.notebook_fertilization_register where garden_id=g and id=mapped and campaign=yr;
      end if;
    else
      if not exists(select from public.notebook_irrigation_areas a where a.id=mapped) then
        select jsonb_agg(public.notebook_cycle_payload(c)) into actual from public.notebook_production_cycles c
          where c.garden_id=g and c.id in (select value::uuid from jsonb_array_elements_text(cycles));
        if jsonb_array_length(actual) is distinct from jsonb_array_length(cycles) then raise exception 'invalid_cycles'; end if;
        perform public.save_notebook_irrigation_area(g,yr,body,actual);
      end if;
      select jsonb_build_object('id',a.id,'name',a.name,'soil','','irrigation',a.irrigation_method,'planId',a.schedule_id,
        'maximumWater',a.maximum_water,'waterPeriod',a.water_period,'effectiveOn',a.effective_on,
        'unitIds',(select jsonb_agg(u->'id' order by u->>'id') from jsonb_array_elements(a.units) u)) into actual
        from public.notebook_irrigation_areas a where id=mapped and garden_id=g and campaign=yr;
    end if;
  when 'rotations' then
    if jsonb_typeof(item->'rotations') is distinct from 'array' or jsonb_typeof(item->'ignoreParts') is distinct from 'boolean'
      or coalesce(item->>'year','') !~ '^[0-9]{4}$' or item->>'parcel' is null then raise exception 'invalid_rotation'; end if;
    if item->>'parcel'<>'' and not exists(select from public.farm_parcels where id=(item->>'parcel')::uuid and garden_id=g) then raise exception 'invalid_scope'; end if;
    for element in select phase from jsonb_array_elements(item->'rotations') r cross join lateral jsonb_array_elements(r->'phases') phase loop
      if not exists(select from public.notebook_production_cycles c where c.garden_id=g and c.id=public.notebook_legacy_id(g,'cycles',element->>'id')
        and c.parcel_id=(element->>'parcel')::uuid) then raise exception 'unresolved_cycle'; end if;
    end loop;
    insert into public.notebook_legacy_rotations values(g,mapped,(item->>'year')::smallint,item) on conflict do nothing;
    select payload into actual from public.notebook_legacy_rotations where garden_id=g and id=mapped;
  when 'monitoraggi' then
    select payload into actual from public.notebook_monitoring_register where garden_id=g and id=mapped;
    if actual is null then
      select coalesce(max(sequence),0) into expected from public.notebook_monitoring_register where garden_id=g;
      perform public.append_notebook_monitoring(g,expected,jsonb_build_array(item));
      select payload into actual from public.notebook_monitoring_register where garden_id=g and id=mapped;
    end if;
  else
    raise exception 'unsupported_source';
  end case;
  if actual is null or actual is distinct from body then raise exception 'content_conflict'; end if;
end $$;
revoke all on function public.restore_notebook_item(uuid,text,smallint,jsonb,uuid) from public,anon,authenticated;

create function public.reconcile_notebook_item(p_snapshot uuid,p_position integer,p_apply boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s public.notebook_legacy_snapshots; archive jsonb; rows jsonb; item jsonb; source text; mapped uuid; outcome text;
begin
  select * into strict s from public.notebook_legacy_snapshots where id=p_snapshot and source_user=auth.uid();
  perform public.lock_notebook_register(s.garden_id,0,'gardens');
  if not exists(select from public.gardens where id=s.garden_id and user_id=auth.uid()) then raise exception 'source_owner_required'; end if;
  begin
    archive:=s.original::jsonb;
    rows:=case s.kind when 'monitoraggi' then archive->'records' when 'materiali' then archive->'lots'
      when 'sementi' then archive->'movements' when 'piantine' then archive->'movements' when 'fertilizzanti' then archive->'movements' else archive end;
    if jsonb_typeof(rows) is distinct from 'array' or p_position<0 or p_position>=jsonb_array_length(rows) then raise exception 'invalid_source_record'; end if;
    item:=rows->p_position;
    source:=case s.kind when 'sites' then item#>>'{}' when 'rotations' then jsonb_build_array(item->>'year',item->>'parcel',item->'ignoreParts')::text else item->>'id' end;
    if nullif(btrim(source),'') is null then raise exception 'invalid_source_record'; end if;
    if s.kind not in ('sites','rotations') and (select count(*) from jsonb_array_elements(rows) r where r->>'id'=source)>1 then raise exception 'duplicate_source_id'; end if;
    mapped:=public.notebook_legacy_id(s.garden_id,s.kind,source);
    perform public.restore_notebook_item(s.garden_id,s.kind,s.campaign,item,mapped);
    if p_apply is not true then raise exception using errcode='ZX001',message='preview'; end if;
    outcome:='verified';
  exception when sqlstate 'ZX001' then outcome:='ready';
    when serialization_failure or deadlock_detected then raise;
    when others then outcome:=case when sqlstate in ('23505','23503') or sqlerrm in ('content_conflict','identity_conflict','duplicate_source_id','revision_conflict','parcel_conflict','area_conflict','cycle_conflict') then 'conflict' else 'quarantine' end;
  end;
  if p_apply then
    insert into public.notebook_legacy_items values(p_snapshot,p_position,source,mapped,outcome)
      on conflict(snapshot_id,position) do update set source_id=excluded.source_id,canonical_id=excluded.canonical_id,outcome=excluded.outcome;
  end if;
  return jsonb_build_object('outcome',outcome,'source',source,'canonicalId',mapped);
end $$;
revoke all on function public.reconcile_notebook_item(uuid,integer,boolean) from public,anon;
grant execute on function public.reconcile_notebook_item(uuid,integer,boolean) to authenticated;

-- Archived previews predate canonical assignments. Keep their labels and dates.
alter view public.notebook_rotation_register rename to notebook_saved_rotations;
create view public.notebook_rotation_register with (security_invoker=true) as
select * from public.notebook_saved_rotations
union all
select r.id,r.garden_id,r.campaign,1::bigint,r.payload||jsonb_build_object('legacy',true)
  from public.notebook_legacy_rotations r;
revoke all on public.notebook_rotation_register from public,anon,authenticated;
grant select on public.notebook_rotation_register to authenticated;
