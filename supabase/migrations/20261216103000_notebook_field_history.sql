-- Only new entries get a snapshot. Older records cannot be reconstructed
-- reliably from today's farm or cycle directory.
create or replace function public.notebook_unit_context(g uuid, units uuid[], day_on date, choices jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
  if jsonb_typeof(choices) is distinct from 'object' or exists (
    select from jsonb_each_text(choices) chosen
    where not exists (select from public.notebook_production_cycles cy
      where cy.garden_id=g and cy.parcel_id=any(units) and cy.parcel_id::text=chosen.key
        and cy.id::text=chosen.value and cy.fields->>'start'<=day_on::text and cy.fields->>'end'>=day_on::text)
  ) then raise exception 'invalid_cycle_choice'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'farmId',p.farm_id,
      'farmName',f.legal_name,'cuaa',f.cuaa,'cycleId',c.cycle_id,'crop',c.crop,'variety',c.variety,
      'areaHa',p.area_ha) order by u.ord),'[]')
    into result from unnest(units) with ordinality u(id,ord)
    join public.farm_parcels p on p.id=u.id and p.garden_id=g
    left join public.farm_profiles f on f.id=p.farm_id
    left join lateral (
      select min(cy.id::text) as cycle_id,min(cy.fields->>'crop') as crop,min(cy.fields->>'variety') as variety
      from public.notebook_production_cycles cy where cy.garden_id=g and cy.parcel_id=p.id
        and cy.fields->>'start'<=day_on::text and cy.fields->>'end'>=day_on::text
        and (not (choices ? p.id::text) or cy.id::text=choices->>p.id::text)
      having count(*)=1
    ) c on true;
  if jsonb_array_length(result)<>cardinality(units) then raise exception 'invalid_notebook_unit'; end if;
  return result;
end $$;
revoke all on function public.notebook_unit_context(uuid,uuid[],date,jsonb) from public,anon;
grant execute on function public.notebook_unit_context(uuid,uuid[],date,jsonb) to authenticated,service_role;

create or replace function public.notebook_operation_context() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if new.garden_id is distinct from old.garden_id or new.parcel_ids is distinct from old.parcel_ids
      or new.occurred_on is distinct from old.occurred_on
      or new.details->'cycleChoices' is distinct from old.details->'cycleChoices' then
      raise exception 'Contesto storico modificato. Registrare una rettifica.';
    end if;
    new.recorded_context:=old.recorded_context;
  else
    new.recorded_context:=public.notebook_unit_context(new.garden_id,new.parcel_ids,new.occurred_on,
       coalesce(new.details->'cycleChoices','{}'));
  end if;
  return new;
end $$;

create or replace function public.capture_notebook_fertilizer_crop() returns trigger
language plpgsql security invoker set search_path='' as $$
declare units uuid[]; ctx jsonb;
begin
  if new.notebook_operation_id is not null and jsonb_typeof(new.notebook_details->'productionUnits')='array' then
    select array_agg((u->>'id')::uuid order by ord) into units
    from jsonb_array_elements(new.notebook_details->'productionUnits') with ordinality as x(u,ord);
    ctx:=public.notebook_unit_context(new.garden_id,units,new.application_date,'{}');
    new.notebook_details:=jsonb_set(new.notebook_details,'{recordedContext}',ctx);
    if nullif(btrim(new.crop_name),'') is null then
      select string_agg(distinct crop,', ' order by crop) into new.crop_name
      from (select nullif(btrim(e->>'crop'),'') crop from jsonb_array_elements(ctx) e) crops
      having count(*)=count(crop);
    end if;
  end if;
  return new;
end $$;
