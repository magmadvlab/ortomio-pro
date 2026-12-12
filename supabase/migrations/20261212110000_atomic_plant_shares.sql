-- The caller's RLS applies to the parent, the recipients and every share.
create function public.save_plant_shares(p_garden uuid,p_table text,p_parent uuid,p_rows jsonb)
returns uuid[] language plpgsql security invoker set search_path='' as $$
declare
  key text := 'sync:' || p_table || ':' || p_parent;
  prior text[];
  targets text[];
  result uuid[];
  revision integer;
  kind text;
begin
  if p_table='watering_logs' then
    kind:='watering';
    perform 1 from public.watering_logs where garden_id=p_garden and id=p_parent for update;
  elsif p_table='fertilizer_application_logs' then
    kind:='fertilizing';
    perform 1 from public.fertilizer_application_logs where garden_id=p_garden and id=p_parent for update;
  elsif p_table='treatment_register' then
    kind:='treatment';
    select revision_no into revision from public.treatment_register
      where garden_id=p_garden and id=p_parent and voided_at is null for update;
  else
    raise exception 'Origine sconosciuta';
  end if;
  if not found then raise exception 'Intervento non disponibile'; end if;

  select array_agg(x->>'plantId' order by x->>'plantId') into targets from jsonb_array_elements(p_rows) x;
  if targets is null or exists(select 1 from jsonb_array_elements(p_rows) x
      where coalesce((x->>'quantity')::numeric,0)<=0 or (revision is not null and
        (x#>>'{operationContext,allocation,revision}')::integer is distinct from revision)) then
    raise exception 'Quote mancanti o versione superata';
  end if;
  select array_agg(plant_id order by plant_id) into prior from public.individual_plant_operations
    where garden_id=p_garden and parent_operation_table=p_table and parent_operation_id=p_parent;
  if prior is not null and (prior<>targets or exists (
    select 1 from public.individual_plant_operations where garden_id=p_garden
    and parent_operation_table=p_table and parent_operation_id=p_parent and idempotency_key is distinct from key
  )) then raise exception 'Destinatari storici diversi. Quote conservate, riconciliazione necessaria.'; end if;

  with saved as (
    insert into public.individual_plant_operations as old
      (garden_id,plant_id,operation_type,operation_date,operation_time,quantity,unit,product_name,
       notes,parent_operation_id,parent_operation_table,operation_context,weather_conditions,
       source_type,actor_type,idempotency_key)
    select p_garden,x->>'plantId',kind,(x->>'operationDate')::date,(x->>'operationTime')::time,
      (x->>'quantity')::numeric,x->>'unit',x->>'productName',x->>'notes',p_parent,p_table,
      x->'operationContext',x->'weatherConditions','orchestrator_sync','orchestrator',key
    from jsonb_array_elements(p_rows) x
    on conflict (garden_id,plant_id,idempotency_key) do update set
      quantity=excluded.quantity, unit=excluded.unit, product_name=excluded.product_name,
      operation_date=excluded.operation_date,operation_time=excluded.operation_time,
      notes=excluded.notes, operation_context=excluded.operation_context,
      weather_conditions=excluded.weather_conditions
    where old.parent_operation_id=p_parent and old.parent_operation_table=p_table
      and old.recorded_field_row_id is not distinct from excluded.recorded_field_row_id
      and old.recorded_bed_row_id is not distinct from excluded.recorded_bed_row_id
    returning id
  ) select array_agg(id) into result from saved;
  if cardinality(result) is distinct from cardinality(targets) then
    raise exception 'Posizione cambiata. Quote conservate.';
  end if;
  return result;
end $$;
revoke all on function public.save_plant_shares(uuid,text,uuid,jsonb) from public,anon;
grant execute on function public.save_plant_shares(uuid,text,uuid,jsonb) to authenticated;
