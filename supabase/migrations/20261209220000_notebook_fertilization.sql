-- Existing applications keep their original one-product representation. New grouped
-- applications have one log and one inventory movement per product, sharing an id.
alter table public.fertilizer_application_logs
  add column notebook_operation_id uuid,
  add column notebook_details jsonb,
  add column notebook_request jsonb,
  add check ((notebook_operation_id is null) = (notebook_details is null)),
  add check ((notebook_request is not null) = coalesce(id = notebook_operation_id, false));
create index fertilizer_application_notebook_operation on public.fertilizer_application_logs(garden_id, notebook_operation_id)
  where notebook_operation_id is not null;

create function public.register_notebook_fertilization(p_input jsonb,p_labels jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  garden uuid := (p_input->>'gardenId')::uuid;
  operation uuid := (p_input->>'operationId')::uuid;
  applied date := (p_input->>'date')::date;
  prior jsonb;
  previous_details jsonb;
  group_name text;
  expected_ids jsonb;
  stored_labels jsonb;
  unit_rows jsonb;
  operator_rows jsonb;
  equipment_rows jsonb;
  product_rows jsonb := '[]';
  moves jsonb := '[]';
  details jsonb;
  product jsonb;
  stock public.fertilizer_inventory;
  log_ids uuid[];
  item_ids uuid[];
  row_id uuid;
  water text;
  amount text[];
begin
  perform 1 from public.gardens where id=garden and user_id=owner_id and archived_at is null for update;
  if not found then raise exception 'garden_unavailable'; end if;
  if operation is null or applied is null or applied > (now() at time zone 'Europe/Rome')::date
    or to_char(applied,'YYYY-MM-DD') <> p_input->>'date'
    or jsonb_typeof(p_input->'products') is distinct from 'array'
    or jsonb_typeof(p_input->'productionUnitIds') is distinct from 'array'
    or jsonb_typeof(p_input->'operatorIds') is distinct from 'array'
    or jsonb_typeof(p_input->'equipmentIds') is distinct from 'array'
    or coalesce(p_input->>'applicationMethod','') not in ('','broadcast','band','foliar','fertigation','manual','incorporated','surface')
    or exists(select from jsonb_each(p_input) a where a.key in ('applicationMethod','notes','waterVolume','totalWater')
      and jsonb_typeof(a.value) not in ('string','null'))
    then raise exception 'invalid_fertilization'; end if;

  foreach water in array array[p_input->>'waterVolume',p_input->>'totalWater'] loop
    if water is not null then
      amount := regexp_match(water,'^([+-]?(?:[0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)(?:[eE][+-]?[0-9]+)?)[[:space:]]+[^[:space:]]');
      if amount is null or replace(amount[1],',','.')::double precision < 0 then raise exception 'invalid_fertilization_water'; end if;
    end if;
  end loop;

  select array_agg((p->>'movementId')::uuid order by pos), array_agg((p->>'inventoryId')::uuid order by pos)
    into log_ids, item_ids from jsonb_array_elements(p_input->'products') with ordinality as x(p,pos);
  if log_ids[1] is distinct from operation or array_position(log_ids,null) is not null or array_position(item_ids,null) is not null
    or cardinality(log_ids) <> (select count(distinct id) from unnest(log_ids) id)
    or cardinality(item_ids) <> (select count(distinct id) from unnest(item_ids) id)
    then raise exception 'invalid_fertilization_products'; end if;

  if p_labels is not null then
    if jsonb_typeof(p_labels) is distinct from 'object' then raise exception 'invalid_transfer_labels'; end if;
    foreach group_name in array array['productionUnits','operators','equipment','products'] loop
      expected_ids := case group_name when 'productionUnits' then p_input->'productionUnitIds'
        when 'operators' then p_input->'operatorIds' when 'equipment' then p_input->'equipmentIds' else to_jsonb(item_ids) end;
      if jsonb_typeof(p_labels->group_name) is distinct from 'object' then raise exception 'invalid_transfer_labels'; end if;
      if (select count(*) from jsonb_each(p_labels->group_name)) <> jsonb_array_length(expected_ids)
        or exists(select from jsonb_array_elements_text(expected_ids) t(id) where
          jsonb_typeof((p_labels->group_name)->t.id) is distinct from 'string' or nullif(btrim((p_labels->group_name)->>t.id),'') is null)
        then raise exception 'invalid_transfer_labels'; end if;
    end loop;
  end if;
  select notebook_request,notebook_details into prior,previous_details from public.fertilizer_application_logs
    where id=operation and garden_id=garden and user_id=owner_id;
  if found then
    if prior is distinct from p_input then raise exception 'fertilization_conflict'; end if;
    if p_labels is not null then
      foreach group_name in array array['productionUnits','operators','equipment','products'] loop
        select coalesce(jsonb_object_agg(case when group_name='products' then p->>'inventoryId' else p->>'id' end,p->'name'),'{}')
          into stored_labels from jsonb_array_elements(previous_details->group_name) x(p);
        if stored_labels is distinct from p_labels->group_name then raise exception 'fertilization_conflict'; end if;
      end loop;
    end if;
    return jsonb_build_object('operationId',operation,'logIds',log_ids);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p_labels->'productionUnits'->>p.id::text,p.name)) order by p.id),'[]') into unit_rows
    from public.farm_parcels p join public.farm_profiles f on f.id=p.farm_id
    where p.garden_id=garden and f.user_id=owner_id and p.id in (select value::uuid from jsonb_array_elements_text(p_input->'productionUnitIds'));
  select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',coalesce(p_labels->'operators'->>o.id::text,o.name)) order by o.id),'[]') into operator_rows
    from public.farm_operators o where o.user_id=owner_id and o.id in (select value::uuid from jsonb_array_elements_text(p_input->'operatorIds'));
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',coalesce(p_labels->'equipment'->>e.id::text,e.name)) order by e.id),'[]') into equipment_rows
    from public.farm_equipment e where e.user_id=owner_id and e.id in (select value::uuid from jsonb_array_elements_text(p_input->'equipmentIds'));
  if jsonb_array_length(unit_rows)=0 or jsonb_array_length(unit_rows)<>jsonb_array_length(p_input->'productionUnitIds')
    or jsonb_array_length(equipment_rows)<>jsonb_array_length(p_input->'equipmentIds')
    or jsonb_array_length(operator_rows)<>jsonb_array_length(p_input->'operatorIds')
    then raise exception 'fertilization_selection_unavailable'; end if;

  for product in select value from jsonb_array_elements(p_input->'products') loop
    row_id := (product->>'movementId')::uuid;
    select * into stock from public.fertilizer_inventory
      where id=(product->>'inventoryId')::uuid and garden_id=garden and user_id=owner_id for update;
    if not found or stock.quantity_unit is distinct from product->>'unit' then raise exception 'inventory_changed'; end if;
    product_rows := product_rows || jsonb_build_object('inventoryId',stock.id,'movementId',row_id,'name',coalesce(p_labels->'products'->>stock.id::text,stock.fertilizer_name),
      'quantity',product->'quantity','unit',stock.quantity_unit);
    moves := moves || jsonb_build_object('inventoryId',stock.id,'id',row_id,'product',coalesce(p_labels->'products'->>stock.id::text,stock.fertilizer_name),
      'quantity',product->'quantity','unit',stock.quantity_unit,'reason','Impiego','date',applied,'reference',operation,'notes','');
  end loop;

  -- Reuse the warehouse's precision, purchase date, stock and retry checks. The whole RPC is one transaction.
  perform public.post_notebook_fertilizers(garden,moves);
  details := jsonb_build_object('productionUnits',unit_rows,'operators',operator_rows,'equipment',equipment_rows,
    'labelSource',case when p_labels is null then 'directory' else 'local_transfer' end,
    'products',product_rows,'waterVolume',p_input->'waterVolume','totalWater',p_input->'totalWater');
  insert into public.fertilizer_application_logs(id,user_id,garden_id,application_date,fertilizer_product_id,
    fertilizer_name,fertilizer_type,dosage,dosage_unit,application_method,operator_name,notes,nitrogen_n,phosphorus_p,potassium_k,
    notebook_operation_id,notebook_details,notebook_request)
  select (p->>'movementId')::uuid,owner_id,garden,applied,s.product_id,p->>'name',s.fertilizer_type,
    (p->>'quantity')::numeric,s.quantity_unit,nullif(p_input->>'applicationMethod',''),
    (select string_agg(o->>'name',', ' order by pos) from jsonb_array_elements(operator_rows) with ordinality as y(o,pos)),
    p_input->>'notes',s.nitrogen_n,s.phosphorus_p,s.potassium_k,operation,details,
    case when (p->>'movementId')::uuid=operation then p_input end
    from jsonb_array_elements(product_rows) x(p) join public.fertilizer_inventory s on s.id=(p->>'inventoryId')::uuid;
  return jsonb_build_object('operationId',operation,'logIds',log_ids);
end $$;
revoke all on function public.register_notebook_fertilization(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.register_notebook_fertilization(jsonb,jsonb) to authenticated;

-- Prevent direct writes from detaching a warehouse movement or forging a retry receipt.
create function public.guard_fertilization_application() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op='DELETE' then
    -- Foreign-key cascade actions run inside their parent trigger. Existing notebook archive
    -- and garden history triggers still decide whether the parent can be removed.
    if old.notebook_operation_id is not null and pg_trigger_depth() = 1 then raise exception 'fertilization_recorded'; end if;
    return old;
  end if;
  if tg_op='UPDATE' and old.notebook_operation_id is not null then
    -- Keep event identity and quantities immutable. Unrelated references can still be set null by their FKs.
    if row(new.id,new.user_id,new.garden_id,new.application_date,new.fertilizer_product_id,new.fertilizer_name,new.fertilizer_type,
      new.dosage,new.dosage_unit,new.application_method,new.operator_name,new.notes,new.notebook_operation_id,new.notebook_details,new.notebook_request)
      is distinct from row(old.id,old.user_id,old.garden_id,old.application_date,old.fertilizer_product_id,old.fertilizer_name,old.fertilizer_type,
      old.dosage,old.dosage_unit,old.application_method,old.operator_name,old.notes,old.notebook_operation_id,old.notebook_details,old.notebook_request)
      then raise exception 'fertilization_recorded'; end if;
    return new;
  end if;
  if new.notebook_operation_id is not null and
    current_user <> pg_get_userbyid((select proowner from pg_proc where oid='public.register_notebook_fertilization(jsonb,jsonb)'::regprocedure))
    then raise exception 'use_notebook_fertilization'; end if;
  return new;
end $$;
create trigger guard_fertilization_application before insert or update or delete on public.fertilizer_application_logs
  for each row execute function public.guard_fertilization_application();
revoke all on function public.guard_fertilization_application() from public,anon,authenticated;
