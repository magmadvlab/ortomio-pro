-- Remove scale coercion before validation. Keep view OIDs, grants, downstream
-- dependencies and options intact while changing the source column types.
do $$
declare
  v regclass;
  signature text;
  definitions jsonb := '{}';
begin
  foreach v in array array[to_regclass('public.agronomic_operation_outcome_projection'),to_regclass('public.season_coverage')] loop
    if v is null then continue; end if;
    definitions := definitions || jsonb_build_object(v::text,pg_get_viewdef(v));
    select string_agg(format('null::%s as %I',format_type(atttypid,atttypmod),attname),', ' order by attnum)
      into signature from pg_attribute where attrelid=v and attnum>0 and not attisdropped;
    execute format('create or replace view %s with (security_invoker=true) as select %s where false',v,signature);
  end loop;
  alter table public.nutrition_treatments alter column dosage type numeric, alter column actual_coverage type numeric;
  alter table public.treatment_products alter column concentration type numeric;
  alter table public.treatment_register alter column dosage type numeric, alter column area_treated type numeric;
  for v in select key::regclass from jsonb_each(definitions) loop
    execute format('create or replace view %s with (security_invoker=true) as %s',v,definitions->>v::text);
  end loop;
end $$;

-- Existing rows are not rewritten to guess lost digits. Reject unsupported
-- precision instead of silently rounding an amount used for a stock movement.
alter table public.nutrition_treatments add constraint nutrition_measure_precision check (
  dosage=round(dosage,6) and abs(dosage)<100000000 and
  (actual_coverage is null or (actual_coverage=round(actual_coverage,6) and abs(actual_coverage)<1000000000))
) not valid;
alter table public.treatment_products add constraint treatment_concentration_precision check (
  concentration=round(concentration,6) and abs(concentration)<1000000
) not valid;
alter table public.treatment_register add constraint register_measure_precision check (
  (dosage is null or (dosage=round(dosage,6) and abs(dosage)<100000000)) and
  (area_treated is null or (area_treated=round(area_treated,6) and abs(area_treated)<1000000000))
) not valid;

create function public.check_treated_surface() returns trigger
language plpgsql security invoker set search_path='' as $$
declare surface numeric; maximum numeric;
begin
  if tg_table_name='treatment_register' then
    surface:=new.area_treated;
    if tg_op='UPDATE' and new.area_treated is not distinct from old.area_treated then return new; end if;
  else
    surface:=new.actual_coverage;
  end if;
  if surface is null or coalesce(cardinality(new.production_unit_ids),0)=0 or coalesce(new.use_type,'superfici')<>'superfici' then return new; end if;
  select sum(p.area_ha)*10000 into maximum from public.farm_parcels p
    where p.garden_id=new.garden_id and p.id=any(new.production_unit_ids)
    having count(*)=cardinality(new.production_unit_ids) and min(p.area_ha)>0;
  if surface>maximum then raise exception 'La superficie trattata supera la superficie selezionata.'; end if;
  return new;
end $$;
create trigger verify_treated_surface before insert or update of actual_coverage,production_unit_ids,use_type
  on public.nutrition_treatments for each row execute function public.check_treated_surface();
create trigger verify_treated_surface before insert or update of area_treated
  on public.treatment_register for each row execute function public.check_treated_surface();
