alter table public.farm_profiles add column ddt_default_note text not null default ''
  check (char_length(ddt_default_note) <= 4000);
grant update(ddt_default_note) on public.farm_profiles to authenticated;
alter table public.notebook_settings add column print_areas boolean not null default true;

-- Capture the parcel area at registration time. Later edits to the cadastre must
-- never turn a historical partial pass into a full one.
create function public.notebook_validate_area(g uuid, parcels uuid[], area jsonb)
returns boolean language plpgsql set search_path='' as $$
declare available numeric; n integer;
begin
  if jsonb_typeof(area) is distinct from 'number' or (area::text)::numeric <= 0
    then raise exception 'La superficie effettiva deve essere positiva.'; end if;
  select count(area_ha), sum(area_ha)*10000 into n,available from public.farm_parcels
    where garden_id=g and id=any(parcels);
  if n=0 or n<>cardinality(parcels) or (area::text)::numeric>available
    then raise exception 'Verifica la superficie e gli appezzamenti selezionati.'; end if;
  return n=1 and (area::text)::numeric=available;
end $$;

create function public.notebook_capture_operation_area() returns trigger
language plpgsql set search_path='' as $$
begin
  new.details := new.details - 'wholeParcel';
  if new.details ? 'effectiveAreaSqm' then
    new.details := new.details || jsonb_build_object('wholeParcel',
      public.notebook_validate_area(new.garden_id,new.parcel_ids,new.details->'effectiveAreaSqm'));
  end if;
  return new;
end $$;
create trigger notebook_capture_operation_area before insert on public.notebook_operation_records
for each row execute function public.notebook_capture_operation_area();

create function public.notebook_capture_fertilization_area() returns trigger
language plpgsql set search_path='' as $$
declare ids uuid[]; whole boolean;
begin
  -- Only the head of the operation carries the request, irrespective of how
  -- many products are consumed by the registration.
  if new.notebook_request ? 'effectiveAreaSqm' then
    select array_agg(value::uuid) into ids from jsonb_array_elements_text(new.notebook_request->'productionUnitIds');
    whole := public.notebook_validate_area(new.garden_id,ids,new.notebook_request->'effectiveAreaSqm');
    new.area_applied := (new.notebook_request->>'effectiveAreaSqm')::numeric;
    new.notebook_details := new.notebook_details || jsonb_build_object('wholeParcel',whole);
  end if;
  return new;
end $$;
create trigger notebook_capture_fertilization_area before insert on public.fertilizer_application_logs
for each row execute function public.notebook_capture_fertilization_area();
revoke all on function public.notebook_validate_area(uuid,uuid[],jsonb) from public,anon;
grant execute on function public.notebook_validate_area(uuid,uuid[],jsonb) to authenticated,service_role;
revoke all on function public.notebook_capture_operation_area(), public.notebook_capture_fertilization_area() from public,anon,authenticated;

alter table public.treatment_register add column registered_parcel_sqm numeric;
create function public.capture_treatment_parcel_sqm() returns trigger
language plpgsql set search_path='' as $$
declare plot uuid;
begin
  if tg_op='UPDATE' then
    new.registered_parcel_sqm := case when new.parcel_id is not distinct from old.parcel_id
      and new.production_unit_ids is not distinct from old.production_unit_ids then old.registered_parcel_sqm end;
  else
    plot := case when cardinality(new.production_unit_ids)=1 then new.production_unit_ids[1]
      when coalesce(cardinality(new.production_unit_ids),0)=0 then new.parcel_id end;
    select p.area_ha*10000 into new.registered_parcel_sqm from public.farm_parcels p
      where p.id=plot and p.garden_id=new.garden_id;
  end if;
  return new;
end $$;
create trigger snapshot_treatment_parcel_sqm before insert or update on public.treatment_register
for each row execute function public.capture_treatment_parcel_sqm();
revoke all on function public.capture_treatment_parcel_sqm() from public,anon,authenticated;
