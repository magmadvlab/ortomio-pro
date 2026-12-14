-- Database di test con migrazioni applicate. Tutti i dati sintetici sono annullati.
begin;
do $$ declare u uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); f uuid; r uuid; p uuid; second_parcel uuid; other_farm uuid; ids uuid[]; labels text[]; prod uuid; plan uuid; stock uuid; op uuid; eq uuid; reg uuid; begin
insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values(u,u::text||'@example.invalid','{"first_name":"Test","last_name":"Rollback"}','{}');
insert into public.gardens(id,name,user_id) values(g,'QDC rollback',u);
insert into public.field_rows(garden_id,name,row_number,length_meters) values(g,'Test',1,5) returning id into r;
perform set_config('request.jwt.claim.sub',u::text,true);
execute 'set local role authenticated';
if auth.uid() is distinct from u then raise exception 'wrong auth'; end if;
insert into public.farm_profiles(cuaa,legal_name) values ('00743110157','Test') returning id into f;
insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source,field_row_id) values(g,f,'Test',1,'manual',r) returning id into p;
insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source)
values(g,f,'Seconda unità',2,'manual') returning id into second_parcel;
insert into public.farm_operators(name,license_number,license_expiry) values('Test','ROLLBACK',current_date-1) returning id into op;
insert into public.farm_equipment(name,type,last_calibration_date) values('Macchina','Test',current_date-500) returning id into eq;
insert into public.treatment_products(garden_id,name,treatment_type,active_ingredient,concentration,concentration_unit,recommended_dosage,dosage_unit,application_method,registration_number,requires_license) values(g,'Test','fungicide','Test',1,'percentage',1,'kg_per_ha','spray','PROBE',true) returning id into prod;
insert into public.phyto_inventory(user_id,garden_id,product_name,quantity,quantity_unit,registration_number) values(u,g,'Test',1,'kg','PROBE') returning id into stock;
for i in 1..2 loop
if i=2 then
  insert into public.farm_profiles(cuaa,legal_name) values ('RSSMRA85T10A562S','Altra azienda') returning id into other_farm;
  insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source)
    values(g,other_farm,'Unità altra azienda',2,'manual') returning id into second_parcel;
end if;
select array_agg(id order by id), array_agg(name order by id) into ids,labels
  from public.farm_parcels where id in (p,second_parcel);
insert into public.nutrition_treatments(garden_id,operator_id,treatment_type,product_id,product_name,product_type,dosage,dosage_unit,application_method,scheduled_date,farm_operator_id,equipment_id,bbch_stage,eppo_code,target_pest,water_application_mode,water_volume_hl_per_ha,total_water_hl,production_unit_ids) values(g,u,'pest_control',prod,'Test','treatment',1,'kg_per_ha','spray',current_date,op,eq,0,'LYPES','Test','normal',10.25,case when i=1 then 0.5125 else null end,array[second_parcel,p,p]) returning id into plan;
begin
  update public.nutrition_treatments set production_unit_ids=array[gen_random_uuid()] where id=plan;
  raise exception 'missing plot accepted';
exception when raise_exception then
  if sqlerrm <> 'Unità produttiva non disponibile in questo orto' then raise; end if;
end;
begin
  insert into public.treatment_register(user_id,garden_id,crop_name,treatment_date,product_name,planner_execution_id,water_application_mode,water_volume_hl_per_ha,total_water_hl,production_unit_ids)
    values(u,g,'Test',current_date,'Test',plan::text,'normal',10.25,case when i=1 then 0.5125 else null end,array[p]);
  raise exception 'stale selection accepted';
exception when raise_exception then
  if sqlerrm <> 'Le unità produttive del piano sono cambiate. Ricaricare il piano' then raise; end if;
end;
insert into public.treatment_register(user_id,garden_id,field_row_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated,planner_execution_id,water_application_mode,water_volume_hl_per_ha,total_water_hl,production_unit_ids)
values(u,g,r,'Test',current_date,'Test','kg_per_ha',1,case when i=1 then 500 else 20000 end,plan::text,'normal',10.25,case when i=1 then 0.5125 else null end,array[p,second_parcel]) returning id into reg;
if not exists(select from public.treatment_register where id=reg and production_unit_ids=ids and production_unit_labels=labels
  and production_unit_farm_id is not distinct from (case when i=1 then f else null end)
  and production_unit_farm_name is not distinct from (case when i=1 then 'Test' else null end)
  and production_unit_cuaa is not distinct from (case when i=1 then '00743110157' else null end)
  and water_application_mode='normal' and water_volume_hl_per_ha=10.25 and total_water_hl is not distinct from (case when i=1 then 0.5125 else null end)
  and parcel_id=p and target_pest='Test' and eppo_code='LYPES' and bbch_stage=0 and equipment_id=eq and operator_id=op::text and cardinality(register_warnings)=i+1) then raise exception 'missing register fields or warnings'; end if;
begin
insert into public.treatment_register(user_id,garden_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated,planner_execution_id,water_application_mode,water_volume_hl_per_ha,total_water_hl,production_unit_ids) values(u,g,'Test',current_date,'Test','kg_per_ha',1,500,plan::text,'normal',10.25,case when i=1 then 0.5125 else null end,ids);
raise exception 'duplicate accepted';
exception when unique_violation then null; end;
if i=1 then
  perform public.revise_notebook_treatment(reg,
    '{"water_application_mode":"low_ultralow","water_volume_hl_per_ha":8,"total_water_hl":0.4}'::jsonb,
    'Correzione acqua dichiarata',false,0);
  if not exists(select from public.treatment_register where id=reg and revision_no=1
    and water_application_mode='low_ultralow' and water_volume_hl_per_ha=8 and total_water_hl=0.4)
    then raise exception 'water correction missing'; end if;
  if not exists(select from public.treatment_register_revisions where treatment_id=reg and revision=1
    and reason='Correzione acqua dichiarata' and before->>'water_application_mode'='normal'
    and (before->>'total_water_hl')::numeric=0.5125 and (after->>'total_water_hl')::numeric=0.4)
    then raise exception 'water correction history missing'; end if;
end if;
assert (select count(*)=1 and sum(delta)=-0.05 from public.notebook_stock_detail(g,(now() at time zone 'Europe/Rome')::date) where lot=stock and origin='treatment');
assert (select sum(delta)=0.95 from public.notebook_stock_detail(g,(now() at time zone 'Europe/Rome')::date) where lot=stock);
assert (select balance=0.95 and history_complete from public.notebook_stock_as_of(g,(now() at time zone 'Europe/Rome')::date) where id=stock);
if not exists(select from public.phyto_inventory where id=stock and quantity=0.95) then raise exception 'inventory mismatch'; end if;
end loop;
end $$; select 'OK authenticated F2' as status;
rollback;
