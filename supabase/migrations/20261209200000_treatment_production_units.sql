-- Prepared locally. Existing records keep their historical parcel_id/parcel_label.
alter table public.nutrition_treatments add column production_unit_ids uuid[];
alter table public.treatment_register
  add column production_unit_ids uuid[],
  add column production_unit_labels text[],
  add column production_unit_farm_id uuid,
  add column production_unit_farm_name text,
  add column production_unit_cuaa text,
  add check (cardinality(production_unit_ids) is not distinct from cardinality(production_unit_labels));

-- A register row is the event and keeps an immutable snapshot, even after a parcel is renamed.
create function public.notebook_treatment_units() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  labels text[];
  planned_ids uuid[];
  register_owner uuid;
  common_farm uuid;
  farm_name text;
  farm_cuaa text;
begin
  if tg_table_name = 'treatment_register' and tg_op = 'UPDATE' then
    if new.production_unit_ids is distinct from old.production_unit_ids
      or new.production_unit_labels is distinct from old.production_unit_labels
      or new.production_unit_farm_id is distinct from old.production_unit_farm_id
      or new.production_unit_farm_name is distinct from old.production_unit_farm_name
      or new.production_unit_cuaa is distinct from old.production_unit_cuaa
      or (old.production_unit_ids is not null and (new.garden_id is distinct from old.garden_id
          or new.user_id is distinct from old.user_id)) then
      raise exception 'Unità produttive del trattamento registrato immutabili';
    end if;
    return new;
  end if;

  if new.production_unit_ids is not null then
    if array_position(new.production_unit_ids, null) is not null then
      raise exception 'Unità produttiva non valida';
    end if;
    select array_agg(distinct id order by id) into new.production_unit_ids
      from unnest(new.production_unit_ids) as units(id);
  end if;

  if tg_table_name = 'nutrition_treatments' and tg_op = 'UPDATE' then
    if old.production_unit_ids is not distinct from new.production_unit_ids
      and old.garden_id = new.garden_id then return new; end if;
    if old.status = 'completed' and old.treatment_type <> 'fertilization' then
      raise exception 'Unità produttive del trattamento registrato immutabili';
    end if;
  end if;
  if tg_table_name = 'treatment_register' then
    register_owner := new.user_id;
    if new.planner_execution_id is not null then
      select t.production_unit_ids into planned_ids from public.nutrition_treatments t
        where t.id::text = new.planner_execution_id and t.garden_id = new.garden_id
          and t.product_type = 'treatment' for update;
      if found and planned_ids is distinct from new.production_unit_ids then
        raise exception 'Le unità produttive del piano sono cambiate. Ricaricare il piano';
      end if;
    end if;
    new.production_unit_labels := null;
    new.production_unit_farm_id := null;
    new.production_unit_farm_name := null;
    new.production_unit_cuaa := null;
  end if;
  if new.production_unit_ids is null then return new; end if;

  -- Both the requester and the owner must be able to see the plot within this garden.
  select array_agg(p.name order by p.id),
    case when count(distinct f.id) = 1 then min(f.id::text)::uuid end,
    case when count(distinct f.id) = 1 then min(f.legal_name) end,
    case when count(distinct f.id) = 1 then min(f.cuaa) end
    into labels, common_farm, farm_name, farm_cuaa
    from public.farm_parcels p join public.farm_profiles f on f.id = p.farm_id
    join public.gardens g on g.id = p.garden_id and g.user_id = f.user_id
    where p.garden_id = new.garden_id and p.id = any(new.production_unit_ids)
      and (register_owner is null or g.user_id = register_owner);
  if coalesce(cardinality(labels), 0) <> cardinality(new.production_unit_ids) then
    raise exception 'Unità produttiva non disponibile in questo orto';
  end if;
  if tg_table_name = 'treatment_register' then
    new.production_unit_labels := labels;
    new.production_unit_farm_id := common_farm;
    new.production_unit_farm_name := farm_name;
    new.production_unit_cuaa := farm_cuaa;
  end if;
  return new;
end $$;

create trigger notebook_treatment_units before insert or update on public.nutrition_treatments
  for each row execute function public.notebook_treatment_units();
-- Runs after notebook_prepare_execution; any failure rolls back the one register insertion.
create trigger notebook_treatment_units before insert or update on public.treatment_register
  for each row execute function public.notebook_treatment_units();
revoke all on function public.notebook_treatment_units() from public, anon, authenticated;
