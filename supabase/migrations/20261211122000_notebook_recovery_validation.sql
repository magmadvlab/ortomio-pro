-- Validate the complete envelope even when an archive contains no movements.
create function public.notebook_stock_archive_rows(kind text, archive jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare rows jsonb; application jsonb; product jsonb; seen text[]:='{}';
begin
  rows:=archive->(case when kind='materiali' then 'lots' else 'movements' end);
  if archive->'version' is distinct from '1'::jsonb or jsonb_typeof(rows) is distinct from 'array' then
    raise exception 'invalid_stock_archive';
  end if;
  if kind='fertilizzanti' then
    for application in select value from jsonb_array_elements(coalesce(archive->'applications','[]')) loop
      if jsonb_typeof(application#>'{input,products}') is distinct from 'array' or jsonb_array_length(application#>'{input,products}')=0
        or nullif(application#>>'{input,operationId}','') is null then raise exception 'invalid_application'; end if;
      for product in select value from jsonb_array_elements(application#>'{input,products}') loop
        if product->>'movementId'=any(seen) or not exists(select from jsonb_array_elements(rows) m
          where m->>'id'=product->>'movementId' and m->>'reference'=application#>>'{input,operationId}'
            and m->>'inventoryId'=product->>'inventoryId' and m->'quantity'=product->'quantity'
            and m->>'unit'=product->>'unit' and m->>'date'=application#>>'{input,date}' and m->>'reason'='Impiego')
          then raise exception 'invalid_application'; end if;
        seen:=array_append(seen,product->>'movementId');
      end loop;
    end loop;
  end if;
  return rows;
end $$;
revoke all on function public.notebook_stock_archive_rows(text,jsonb) from public,anon,authenticated;

create or replace function public.activate_notebook_stock(p_garden uuid,p_kind text) returns void
language plpgsql security definer set search_path='' as $$
declare s public.notebook_legacy_snapshots; rows jsonb;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found or p_kind is null or p_kind not in ('materiali','sementi','piantine','fertilizzanti') then raise exception 'garden_unavailable'; end if;
  for s in select * from public.notebook_legacy_snapshots where garden_id=p_garden and kind=p_kind loop
    rows:=public.notebook_stock_archive_rows(s.kind,s.original::jsonb);
    if exists(select from generate_series(0,jsonb_array_length(rows)-1) pos where not exists(
      select from public.notebook_legacy_items i where i.snapshot_id=s.id and i.position=pos and i.outcome='verified'))
      then raise exception 'stock_reconciliation_required'; end if;
  end loop;
  insert into public.notebook_stock_activation(garden_id,kind,confirmed_by) values(p_garden,p_kind,auth.uid()) on conflict do nothing;
end $$;

create function public.notebook_stock_snapshot_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.notebook_stock_activation where garden_id=new.garden_id and kind=new.kind;
  return new;
end $$;
revoke all on function public.notebook_stock_snapshot_changed() from public,anon,authenticated;
create trigger stock_snapshot_changed after insert on public.notebook_legacy_snapshots for each row
when (new.kind in ('materiali','sementi','piantine','fertilizzanti')) execute function public.notebook_stock_snapshot_changed();

-- Both ordinary posting and recovery enter the same transaction before the balance is committed.
create function public.notebook_check_linked_consumption() returns trigger
language plpgsql set search_path='' as $$
declare link jsonb; linked uuid;
begin
  link:=new.payload->tg_argv[0];
  if link is null or (link->>'accounted')::boolean then return new; end if;
  if link->>'table'='garden_tasks' then
    select case when tg_argv[0]='sowing' then seed_packet_id else seedling_batch_id end into linked
      from public.garden_tasks where garden_id=new.garden_id and id=(link->>'id')::uuid for share;
  else
    select case when tg_argv[0]='sowing' then seed_packet_id else seedling_batch_id end into linked
      from public.planting_batches where garden_id=new.garden_id and id=(link->>'id')::uuid for share;
  end if;
  if linked is not null then raise exception 'linked_consumption_requires_review'; end if;
  return new;
end $$;
revoke all on function public.notebook_check_linked_consumption() from public,anon,authenticated;
create trigger seed_consumption_check before insert on public.notebook_seed_movements
  for each row execute function public.notebook_check_linked_consumption('sowing');
create trigger seedling_consumption_check before insert on public.notebook_seedling_movements
  for each row execute function public.notebook_check_linked_consumption('transplant');

create function public.notebook_check_legacy_rotation() returns trigger
language plpgsql set search_path='' as $$
declare r jsonb; ph jsonb;
begin
  for r in select value from jsonb_array_elements(new.payload->'rotations') loop
    if jsonb_typeof(r->'phases') is distinct from 'array' or nullif(r->>'label','') is null or nullif(r->>'key','') is null then
      raise exception 'invalid_rotation'; end if;
    for ph in select value from jsonb_array_elements(r->'phases') loop
      if jsonb_typeof(ph->'year') is distinct from 'number' or nullif(ph->>'name','') is null or nullif(ph->>'crop','') is null
        or coalesce(ph->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(ph->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or (ph->>'end')::date < (ph->>'start')::date then raise exception 'invalid_rotation_phase'; end if;
    end loop;
  end loop;
  return new;
end $$;
revoke all on function public.notebook_check_legacy_rotation() from public,anon,authenticated;
create trigger legacy_rotation_check before insert on public.notebook_legacy_rotations for each row execute function public.notebook_check_legacy_rotation();

-- Preserve the raw history while resolving cycle links in the read model.
create or replace view public.notebook_rotation_register with (security_invoker=true) as
select * from public.notebook_saved_rotations
union all
select r.id,r.garden_id,r.campaign,1::bigint,r.payload||jsonb_build_object('legacy',true,'rotations',coalesce((
  select jsonb_agg(entry||jsonb_build_object('phases',coalesce((
    select jsonb_agg(phase||jsonb_build_object('id',public.notebook_legacy_id(r.garden_id,'cycles',phase->>'id')) order by phase_no)
    from jsonb_array_elements(entry->'phases') with ordinality p(phase,phase_no)),'[]')) order by entry_no)
  from jsonb_array_elements(r.payload->'rotations') with ordinality e(entry,entry_no)),'[]'))
from public.notebook_legacy_rotations r;


create or replace function public.reconcile_notebook_item(p_snapshot uuid,p_position integer,p_apply boolean default false) returns jsonb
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
    if s.kind in ('materiali','sementi','piantine','fertilizzanti') then perform public.notebook_stock_archive_rows(s.kind,archive); end if;
    if s.kind='monitoraggi' and archive->'version' is distinct from '1'::jsonb then raise exception 'invalid_archive_version'; end if;
    item:=rows->p_position;
    source:=case s.kind when 'sites' then item#>>'{}' when 'rotations' then jsonb_build_array(item->>'year',item->>'parcel',item->'ignoreParts')::text else item->>'id' end;
    if nullif(btrim(source),'') is null then raise exception 'invalid_source_record'; end if;
    if s.kind not in ('sites','rotations') and (select count(*) from jsonb_array_elements(rows) r where r->>'id'=source)>1 then raise exception 'duplicate_source_id'; end if;
    mapped:=public.notebook_legacy_id(s.garden_id,s.kind,source);
    if s.kind in ('materiali','sementi','piantine','fertilizzanti') then
      perform public.restore_notebook_stock(s.garden_id,s.kind,item,archive);
    else
      perform public.restore_notebook_item(s.garden_id,s.kind,s.campaign,item,mapped);
    end if;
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

create or replace function public.check_notebook_fertilization_area(p_id uuid) returns void
language plpgsql set search_path='' as $$
declare
  area public.notebook_fertilization_areas;
  first_day date;
  last_day date;
  crop_count integer;
  compatible boolean;
  plan_crop text;
begin
  select * into strict area from public.notebook_fertilization_areas where id=p_id;
  first_day:=make_date(area.campaign,1,1);
  last_day:=make_date(area.campaign,12,31);
  select nullif(lower(btrim(s.crop_type)),'') into plan_crop from public.nutrition_schedules s where s.garden_id=area.garden_id and s.id=area.plan_id
    and (s.start_date is null or s.start_date::date<=last_day) and (s.end_date is null or s.end_date::date>=first_day)
    and exists(select from jsonb_array_elements(to_jsonb(s.treatments)) t where t->>'treatmentType'='fertilization') for share;
  if not found then raise exception 'plan_unavailable'; end if;
  select count(distinct lower(btrim(c.fields->>'crop'))), bool_and(coalesce(
    length(btrim(c.fields->>'crop'))>0 and (plan_crop is null or lower(btrim(c.fields->>'crop'))=plan_crop) and (c.fields->>'start')::date<=(c.fields->>'end')::date and
    (c.fields->>'start')::date<=last_day and (c.fields->>'end')::date>=first_day,false))
    into crop_count,compatible from public.notebook_fertilization_area_cycles l
    join public.notebook_production_cycles c on c.id=l.cycle_id and c.garden_id=l.garden_id where l.area_id=p_id;
  if crop_count<>1 or compatible is not true then raise exception 'invalid_cycles'; end if;
end $$;
create constraint trigger notebook_fertilization_plan_crops after update of crop_type on public.nutrition_schedules deferrable initially immediate
for each row execute function public.guard_notebook_fertilization_links();
