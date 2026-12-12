-- No backfill from today's row. Legacy records without reliable scope remain in the garden totals.
alter table public.individual_plant_operations
  add column recorded_field_row_id uuid,
  add column recorded_bed_row_id uuid;

create function public.capture_plant_operation_scope() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if new.garden_id is distinct from old.garden_id or new.plant_id is distinct from old.plant_id then
      raise insufficient_privilege;
    end if;
    new.recorded_field_row_id:=old.recorded_field_row_id;
    new.recorded_bed_row_id:=old.recorded_bed_row_id;
    return new;
  end if;
  select s.field_id,s.bed_id into strict new.recorded_field_row_id,new.recorded_bed_row_id
  from (
    select p.field_row_id as field_id, coalesce(p.garden_row_id,p.row_id) as bed_id
      from public.garden_plants p where p.garden_id=new.garden_id and p.id::text=new.plant_id
    union all
    select t.field_row_id,null::uuid from public.orchard_trees t
      where t.garden_id=new.garden_id and t.id::text=new.plant_id
    union all
    select v.field_row_id,null::uuid from public.vineyard_vines v
      where v.garden_id=new.garden_id and v.id::text=new.plant_id
  ) s;
  return new;
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;
revoke all on function public.capture_plant_operation_scope() from public,anon,authenticated;
create trigger capture_plant_operation_scope before insert or update on public.individual_plant_operations
for each row execute function public.capture_plant_operation_scope();

create or replace function public.field_operation_totals(p_garden uuid, p_start date, p_end date)
returns table (kind text, field_row_id uuid, bed_row_id uuid, product text, unit text,
               executions bigint, total numeric)
language sql stable security invoker set search_path = '' as $$
  select kind, field_row_id, bed_row_id, product, unit, count(*), case when unit in ('L','g','kg','ml','m²') then sum(amount) end from (
    select 'watering' as kind, field_row_id, bed_row_id, null::text as product, 'L' as unit, liters_applied as amount
    from public.watering_logs where garden_id=p_garden and completed and date between p_start and p_end
    union all
    select 'work', field_row_id, bed_row_id, work_type, 'm²', area_m2
    from public.mechanical_work_register where garden_id=p_garden and work_date between p_start and p_end
    union all
    select 'fertilizing', field_row_id, bed_row_id, fertilizer_name, dosage_unit, dosage
    from public.fertilizer_application_logs where garden_id=p_garden and application_date between p_start and p_end
    union all
    select 'treatment', field_row_id, bed_row_id, product_name, dosage_unit, dosage
    from public.treatment_register where garden_id=p_garden and voided_at is null and treatment_date between p_start and p_end
    union all
    select op.operation_type, op.recorded_field_row_id, op.recorded_bed_row_id, op.product_name, op.unit, op.quantity
    from public.individual_plant_operations op
    where op.garden_id=p_garden and op.operation_date between p_start and p_end
      and op.parent_operation_id is null and op.operation_type in ('watering','fertilizing','treatment','work')
  ) records group by 1,2,3,4,5 order by 1,2,3,4,5
$$;
revoke all on function public.field_operation_totals(uuid,date,date) from public, anon;
grant execute on function public.field_operation_totals(uuid,date,date) to authenticated, service_role;
