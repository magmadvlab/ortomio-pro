-- Disposable local Supabase with synthetic owner. No committed changes.
begin;
do $$
declare
  who uuid; garden uuid:=gen_random_uuid(); lot uuid:=gen_random_uuid(); plan uuid:=gen_random_uuid();
  item public.treatment_register; op uuid:=gen_random_uuid(); version bigint;
begin
  select user_id into strict who from public.gardens limit 1;
  perform set_config('request.jwt.claim.sub',who::text,true);
  insert into public.gardens(id,user_id,name) values(garden,who,'Prova integrazione');
  insert into public.notebook_settings(garden_id,stock_management_enabled) values(garden,true);
  insert into public.notebook_stock_activation(garden_id,kind,confirmed_by) values(garden,'agrofarmaci',who);
  insert into public.phyto_inventory(id,user_id,garden_id,product_name,quantity,quantity_unit,registration_number,lot_code,purchase_date)
    values(lot,who,garden,'Prova',10,'L','12768','L1',current_date);
  set local role authenticated;
  insert into public.nutrition_treatments(id,garden_id,operator_id,operator_name,product_type,
    catalog_registration_number,product_name,treatment_type,status,dosage,dosage_unit,application_method,scheduled_date,inventory_id,actual_coverage)
    values(plan,garden,who,'Esecutore dichiarato','treatment','012768','Prova','weed_control','planned',2,'ml_per_liter','spray',current_date,lot,100);
  begin
    update public.nutrition_treatments set application_context='{"time":"invalid","reason":"Test"}' where id=plan;
    raise exception 'invalid enum accepted';
  exception when check_violation then null;
  end;
  update public.nutrition_treatments set application_context='{"time":"required","stage":"review","reason":"Etichetta test"}' where id=plan;
  insert into public.treatment_register(garden_id,user_id,planner_execution_id,product_name,crop_name,
    treatment_date,application_time,operator_name,area_treated,dosage,dosage_unit,target_pest,eppo_code,reason)
    values(garden,who,plan::text,'Test','Test',current_date,'11:00','Test',100,2,'ml_per_liter','Test','OLVEU','weed_control')
    returning * into item;
  assert item.application_context->>'reason'='Etichetta test';
  assert item.application_context->>'stage'='review';
  assert array_to_string(item.register_warnings,',') like '%BBCH%';
end $$;
rollback;
