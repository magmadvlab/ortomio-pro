-- Run on a local Supabase with a test owner and a seeded ministry catalog.
begin;
reset role;
do $$
declare
  owner_id uuid;
  garden uuid:=gen_random_uuid();
  parcel uuid:=gen_random_uuid();
  plan uuid:=gen_random_uuid();
  lot_a uuid:=gen_random_uuid();
  lot_b uuid:=gen_random_uuid();
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  op uuid:=gen_random_uuid();
  req jsonb;
  entry public.treatment_register;
  sample_cuaa text;
begin
  select user_id into strict owner_id from public.gardens limit 1;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  insert into public.gardens(id,user_id,name) values(garden,owner_id,'Collaudo quaderno');
  select candidate into strict sample_cuaa from (values ('00743110157'),('12345678903'),('11111111115')) v(candidate)
    where public.farm_valid_cuaa(candidate) and not exists(
      select from public.farm_profiles where user_id=owner_id and cuaa=candidate) limit 1;
  insert into public.farm_profiles(id,user_id,cuaa,legal_name) values(garden,owner_id,sample_cuaa,'Test');
  insert into public.farm_parcels(id,farm_id,garden_id,name,area_ha,source) values(parcel,garden,garden,'Test',1,'manual');
  insert into public.notebook_settings(garden_id,stock_management_enabled) values(garden,true);
  insert into public.notebook_stock_activation(garden_id,kind,confirmed_by)
    values(garden,'fertilizzanti',owner_id),(garden,'agrofarmaci',owner_id);
  insert into public.phyto_inventory(id,user_id,garden_id,product_name,quantity,quantity_unit,registration_number,lot_code,purchase_date)
    values(lot_a,owner_id,garden,'Spintor Fly',10,'L','12768','L1',current_date),
          (lot_b,owner_id,garden,'Spintor Fly',10,'L','012768','L2',current_date);

  set local role authenticated;
  insert into public.treatment_products(garden_id,name,treatment_type,active_ingredient,concentration,concentration_unit,dosage_unit,application_method)
    values(garden,'Test','insecticide','Test',0.024,'percentage','l_per_ha','spray');
  assert (select concentration=0.024 from public.treatment_products where garden_id=garden);
  insert into public.nutrition_treatments(id,garden_id,operator_id,operator_name,product_type,
    catalog_registration_number,product_name,treatment_type,status,dosage,dosage_unit,application_method,scheduled_date,
    inventory_id,production_unit_ids,actual_coverage)
  values(plan,garden,owner_id,'Test','treatment','012768','Test','pest_control','planned',0.004,'l_per_ha','spray',current_date,
    lot_a,array[parcel],10000);
  assert (select dosage=0.004 from public.nutrition_treatments where id=plan);
  begin
    update public.nutrition_treatments set actual_coverage=20000 where id=plan;
    raise exception 'Accepted a double area';
  exception when raise_exception then if sqlerrm not like 'La superficie trattata supera%' then raise; end if; end;
  begin
    update public.nutrition_treatments set dosage=0.0000001 where id=plan;
    raise exception 'Accepted excess precision';
  exception when check_violation then null; end;
  insert into public.treatment_register(garden_id,user_id,planner_execution_id,product_name,crop_name,
    treatment_date,application_time,operator_name,area_treated,dosage,dosage_unit,target_pest,eppo_code,production_unit_ids)
  values(garden,owner_id,plan::text,'Test','Olivo',current_date,'11:00','Test',10000,0.004,'l_per_ha','Test','OLVEU',array[parcel])
  returning * into entry;
  assert entry.dosage=0.004 and entry.area_treated=10000 and entry.pre_harvest_interval_days is null;
  assert entry.inventory_id=lot_a and entry.inventory_used=0.004 and entry.product_lot_code='L1', entry.register_warnings::text;
  begin
    insert into public.treatment_register(garden_id,user_id,planner_execution_id,product_name,crop_name,
      treatment_date,application_time,operator_name,area_treated,dosage,dosage_unit,target_pest,eppo_code,production_unit_ids)
    values(garden,owner_id,plan::text,'Test','Olivo',current_date,'11:00','Test',10000,0.004,'l_per_ha','Test','OLVEU',array[parcel]);
    raise exception 'Duplicate execution';
  exception when unique_violation then null; end;
  begin
    perform public.revise_notebook_treatment(entry.id,'{"area_treated":20000}','Test',false,0);
    raise exception 'Accepted a double area on revision';
  exception when raise_exception then if sqlerrm not like 'La superficie trattata supera%' then raise; end if; end;
  perform public.revise_notebook_treatment(entry.id,'{"notes":"Test"}','Nota',false,0);
  perform public.revise_notebook_treatment(entry.id,'{}','Annullamento',true,1);
  reset role;
  assert (select count(*)=1 and bool_and(revision_no=2 and voided_at is not null) from public.treatment_register where garden_id=garden);
  assert (select quantity=9.996 from public.phyto_inventory where id=lot_a);
  assert (select quantity=10 from public.phyto_inventory where id=lot_b);

  req:=jsonb_build_object('operationId',op,'gardenId',garden,'date',current_date,'productionUnitIds',array[parcel],
    'operatorIds','[]'::jsonb,'equipmentIds','[]'::jsonb,'effectiveAreaSqm',10000,'products',jsonb_build_array(
    jsonb_build_object('movementId',op,'inventoryId',a,'unit','kg','quantity',1,'manualName','Prodotto A')));
  set local role authenticated;
  begin
    perform public.register_notebook_fertilization(req);
    raise exception 'Manual name bypassed stock';
  exception when raise_exception then if sqlerrm<>'manual_fertilizer_unavailable' then raise; end if; end;
  reset role;
  update public.notebook_settings set stock_management_enabled=false where garden_id=garden;
  set local role authenticated;
  perform public.register_notebook_fertilization(req);
  perform public.register_notebook_fertilization(req);
  reset role;
  assert (select count(*)=1 and bool_and(fertilizer_name='Prodotto A' and dosage=1 and dosage_unit='kg')
    from public.fertilizer_application_logs where garden_id=garden);
  assert not exists(select from public.fertilizer_inventory where garden_id=garden);
  update public.notebook_settings set stock_management_enabled=true where garden_id=garden;
  set local role authenticated;
  perform public.void_notebook_fertilization(garden,op,'Prova');
  reset role;
  assert (select voided_at is not null from public.fertilizer_application_logs where id=op);
  assert not exists(select from public.notebook_fertilizer_movements where garden_id=garden);
  insert into public.fertilizer_inventory(id,user_id,garden_id,fertilizer_name,fertilizer_type,quantity,quantity_unit)
    values(a,owner_id,garden,'Test A','organic',10,'kg'),(b,owner_id,garden,'Test B','organic',10,'kg');
  op:=gen_random_uuid();
  req:=req||jsonb_build_object('operationId',op,'products',jsonb_build_array(
    jsonb_build_object('movementId',op,'inventoryId',a,'unit','kg','quantity',1),
    jsonb_build_object('movementId',gen_random_uuid(),'inventoryId',b,'unit','kg','quantity',2)));
  set local role authenticated;
  begin
    perform public.register_notebook_fertilization(jsonb_set(req,'{products,1,quantity}','11'));
    raise exception 'Accepted insufficient stock';
  exception when raise_exception then if sqlerrm<>'insufficient_stock' then raise; end if; end;
  assert (select count(*)=2 and bool_and(quantity=10) from public.fertilizer_inventory where garden_id=garden);
  perform public.register_notebook_fertilization(req);
  perform public.register_notebook_fertilization(req);
  assert (select quantity=9 from public.fertilizer_inventory where id=a);
  assert (select quantity=8 from public.fertilizer_inventory where id=b);
  perform public.void_notebook_fertilization(garden,op,'Prova');
  perform public.void_notebook_fertilization(garden,op,'Prova');
  assert (select count(*)=2 and bool_and(quantity=10) from public.fertilizer_inventory where garden_id=garden);
end $$;
rollback;
