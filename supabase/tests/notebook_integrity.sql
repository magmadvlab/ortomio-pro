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
  insert into public.treatment_register(garden_id,user_id,planner_execution_id,product_name,crop_name,
    treatment_date,application_time,operator_name,area_treated,dosage,dosage_unit,target_pest,eppo_code,reason)
    values(garden,who,plan::text,'Test','Test',current_date,'11:00','Test',100,2,'ml_per_liter','Test','OLVEU','weed_control')
    returning * into item;
  assert item.operator_name='Esecutore dichiarato' and item.operator_id is null and item.license_number is null;
  assert item.last_revision_at is null and item.inventory_used is null and item.reason='weed_control';
  perform public.revise_notebook_treatment(item.id,'{"mixture_liters":3,"reason":"growth_regulation","operator_name":"Rettificato"}','Verifica',false,0);
  assert (select quantity=10 from public.phyto_inventory where id=lot);
  perform public.confirm_notebook_mixture(item.id,1,'Registro di prova');
  perform public.confirm_notebook_mixture(item.id,1,'Registro di prova');
  assert (select quantity=9.994 from public.phyto_inventory where id=lot);
  assert (select inventory_used=0.006 and revision_no=2 and operator_name='Rettificato' and reason='growth_regulation'
    from public.treatment_register where id=item.id);
  assert (select t.last_revision_at=h.changed_at from public.treatment_register t
    join public.treatment_register_revisions h on h.treatment_id=t.id and h.revision=t.revision_no where t.id=item.id);
  insert into public.notebook_operation_records(id,garden_id,operation,occurred_on,details)
    values(op,garden,'Trattamenti su Derrata',current_date,'{"product":"Prova","lot":"A","method":"Test"}');
  select max(seq) into version from public.notebook_history where source_id=item.id;
  begin
    perform public.save_notebook_detail(garden,'treatment_register',item.id,version,gen_random_uuid(),'Test',jsonb_build_object('operationRef',gen_random_uuid()));
    raise exception 'Riferimento estraneo accettato';
  exception when raise_exception then if sqlerrm<>'invalid_operation_reference' then raise;end if; end;
  perform public.save_notebook_detail(garden,'treatment_register',item.id,version,gen_random_uuid(),'Test',
    jsonb_build_object('workCode','L-26','operationRef',op,'recordRole','Titolare','stockReview','Consumo confermato'));
end $$;
rollback;
