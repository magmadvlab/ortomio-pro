-- Database di test con migrazioni applicate. Tutti i dati sintetici sono annullati.
begin;
do $$ declare u uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); f uuid; r uuid; p uuid; prod uuid; plan uuid; stock uuid; op uuid; eq uuid; reg uuid; begin
insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values(u,u::text||'@example.invalid','{"first_name":"Test","last_name":"Rollback"}','{}');
insert into public.gardens(id,name,user_id) values(g,'QDC rollback',u);
insert into public.field_rows(garden_id,name,row_number,length_meters) values(g,'Test',1,5) returning id into r;
perform set_config('request.jwt.claim.sub',u::text,true);
execute 'set local role authenticated';
if auth.uid() is distinct from u then raise exception 'wrong auth'; end if;
insert into public.farm_profiles(cuaa,legal_name) values ('00743110157','Test') returning id into f;
insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source,field_row_id) values(g,f,'Test',1,'manual',r) returning id into p;
insert into public.farm_operators(name,license_number,license_expiry) values('Test','ROLLBACK',current_date-1) returning id into op;
insert into public.farm_equipment(name,type,last_calibration_date) values('Macchina','Test',current_date-500) returning id into eq;
insert into public.treatment_products(garden_id,name,treatment_type,active_ingredient,concentration,concentration_unit,recommended_dosage,dosage_unit,application_method,registration_number,requires_license) values(g,'Test','fungicide','Test',1,'percentage',1,'kg_per_ha','spray','PROBE',true) returning id into prod;
insert into public.phyto_inventory(user_id,garden_id,product_name,quantity,quantity_unit,registration_number) values(u,g,'Test',1,'kg','PROBE') returning id into stock;
for i in 1..2 loop
insert into public.nutrition_treatments(garden_id,operator_id,treatment_type,product_id,product_name,product_type,dosage,dosage_unit,application_method,scheduled_date,farm_operator_id,equipment_id,bbch_stage,eppo_code,target_pest) values(g,u,'pest_control',prod,'Test','treatment',1,'kg_per_ha','spray',current_date,op,eq,0,'LYPES','Test') returning id into plan;
insert into public.treatment_register(user_id,garden_id,field_row_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated,planner_execution_id)
values(u,g,r,'Test',current_date,'Test','kg_per_ha',1,case when i=1 then 500 else 20000 end,plan::text) returning id into reg;
if not exists(select from public.treatment_register where id=reg and parcel_id=p and target_pest='Test' and eppo_code='LYPES' and bbch_stage=0 and equipment_id=eq and operator_id=op::text and cardinality(register_warnings)=i+1) then raise exception 'missing register fields or warnings'; end if;
begin
insert into public.treatment_register(user_id,garden_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated,planner_execution_id) values(u,g,'Test',current_date,'Test','kg_per_ha',1,500,plan::text);
raise exception 'duplicate accepted';
exception when unique_violation then null; end;
if not exists(select from public.phyto_inventory where id=stock and quantity=0.95) then raise exception 'inventory mismatch'; end if;
end loop;
end $$; select 'OK authenticated F2' as status;
rollback;
