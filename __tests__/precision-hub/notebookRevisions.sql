begin;
set local role service_role;
select public.publish_phyto_catalog(current_date, (select jsonb_agg(jsonb_build_object(
'registration_number',lpad(i::text,6,'0'),'name','Test '||i,'status','Autorizzato','authorization_expires',current_date+10))
from generate_series(1,18000) i));
do $$ begin
  begin
    perform public.publish_phyto_catalog(current_date,'[]'::jsonb);
    raise exception 'partial dataset accepted';
  exception when raise_exception then if sqlerrm<>'Invalid catalog release' then raise; end if; end;
  if (select count(*) from public.phyto_catalog)<>18000 then raise exception 'lost catalog'; end if;
end $$;
reset role;
set local role authenticated;
do $$ begin
  if (select count(*) from public.search_phyto_catalog('17') where registration_number='000017')<>1 then raise exception 'numeric lookup'; end if;
  if (select count(*) from public.search_phyto_catalog('test'))<>20 then raise exception 'lookup limit'; end if;
  begin
    perform public.publish_phyto_catalog(current_date,'[]'::jsonb);
    raise exception 'publish allowed';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.phyto_catalog where registration_number='000017';
    raise exception 'delete allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ declare u uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); f uuid; r uuid; p uuid; prod uuid; plan uuid; stock uuid; op uuid; eq uuid; reg uuid; begin
insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values(u,u::text||'@example.invalid','{"first_name":"Test","last_name":"Rollback"}','{}');
insert into public.gardens(id,name,user_id) values(g,'QDC rollback',u);
insert into public.field_rows(garden_id,name,row_number,length_meters) values(g,'Test',1,5) returning id into r;
perform set_config('request.jwt.claim.sub',u::text,true);
execute 'set local role authenticated';
if auth.uid() is distinct from u then raise exception 'wrong auth'; end if;
insert into public.farm_profiles(cuaa,legal_name) values ('00743110157','Test') returning id into f;
insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source,field_row_id) values(g,f,'Test',1,'manual',r) returning id into p;
update public.farm_parcels set cadastral_municipality='Roma',belfiore_code='H501',census_section='A',sheet='01',parcel='02' where id=p;
insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source,cadastral_municipality,belfiore_code,census_section,sheet,parcel)
values(g,f,'Test B',1,'manual','Roma','H501','B','01','02');
begin
  update public.farm_parcels set census_section='B' where id=p;
  raise exception 'duplicate cadastral key';
exception when unique_violation then null; end;
insert into public.farm_operators(name,license_number,license_expiry) values('Test','ROLLBACK',current_date-1) returning id into op;
insert into public.farm_equipment(name,type,last_calibration_date) values('Macchina','Test',current_date-500) returning id into eq;
insert into public.treatment_products(garden_id,name,treatment_type,active_ingredient,concentration,concentration_unit,recommended_dosage,dosage_unit,application_method,registration_number,requires_license) values(g,'Test','fungicide','Test',1,'percentage',1,'kg_per_ha','spray','000017',true) returning id into prod;
insert into public.phyto_inventory(user_id,garden_id,product_name,quantity,quantity_unit,registration_number) values(u,g,'Test',1,'kg','17') returning id into stock;
for i in 1..2 loop
insert into public.nutrition_treatments(garden_id,operator_id,treatment_type,product_id,product_name,product_type,dosage,dosage_unit,application_method,scheduled_date,farm_operator_id,equipment_id,bbch_stage,eppo_code,target_pest) values(g,u,'pest_control',prod,'Test','treatment',1,'kg_per_ha','spray',current_date,op,eq,0,'LYPES','Test') returning id into plan;
insert into public.treatment_register(user_id,garden_id,field_row_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated,planner_execution_id)
values(u,g,r,'Test',current_date,'Test','kg_per_ha',1,case when i=1 then 500 else 20000 end,plan::text) returning id into reg;
if not exists(select from public.treatment_register where id=reg and parcel_id=p and parcel_label like '%H501%Sez. A%' and target_pest='Test' and eppo_code='LYPES' and bbch_stage=0 and equipment_id=eq and operator_id=op::text and cardinality(register_warnings)=i+1) then raise exception 'missing register fields or warnings'; end if;
begin
insert into public.treatment_register(user_id,garden_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated,planner_execution_id) values(u,g,'Test',current_date,'Test','kg_per_ha',1,500,plan::text);
raise exception 'duplicate accepted';
exception when unique_violation then null; end;
if not exists(select from public.phyto_inventory where id=stock and quantity=0.95) then raise exception 'inventory mismatch'; end if;
end loop;
begin
  perform public.revise_notebook_treatment(reg,'{"dosage":2}','  ',false,0);
  raise exception 'blank accepted';
exception when raise_exception then if sqlerrm<>'Motivazione obbligatoria' then raise; end if; end;
begin
  update public.treatment_register set product_name='Cambio' where id=reg;
  raise exception 'bypass';
exception when raise_exception then if sqlerrm<>'Motivazione obbligatoria' then raise; end if; end;
begin
  update public.treatment_register set total_water_hl=1 where id=reg;
  raise exception 'direct water update accepted';
exception when raise_exception then
  if sqlerrm<>'Rettificare i dati acqua con una motivazione nel Quaderno' then raise; end if;
end;
begin
  perform public.revise_notebook_treatment(reg,'{"water_volume_hl_per_ha":-1}','Controllo misura',false,0);
  raise exception 'negative water accepted';
exception when check_violation then null; end;
begin
  perform public.revise_notebook_treatment(reg,'{"total_water_hl":"12"}','Controllo valore',false,0);
  raise exception 'invalid water type accepted';
exception when raise_exception then if sqlerrm<>'Verifica i valori modificati' then raise; end if; end;
begin
  perform public.revise_notebook_treatment(reg,'{"water_application_mode":"altro"}','Controllo modalità',false,0);
  raise exception 'unknown water mode accepted';
exception when check_violation then null; end;
perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
begin
  perform public.revise_notebook_treatment(reg,'{"total_water_hl":2}','Verifica proprietario',false,0);
  raise exception 'non-owner correction accepted';
exception when raise_exception then if sqlerrm not like 'Versione non disponibile%' then raise; end if; end;
perform set_config('request.jwt.claim.sub',u::text,true);
perform public.revise_notebook_treatment(reg,'{"dosage":2,"bbch_stage":21,"water_application_mode":"normal","total_water_hl":0}','Errore di battitura',false,0);
if not exists(select from public.treatment_register_revisions where treatment_id=reg and revision=1
  and (before->>'dosage')::numeric=1 and (after->>'dosage')::numeric=2 and changed_by=u and reason='Errore di battitura') then raise exception 'missing history'; end if;
begin
  perform public.revise_notebook_treatment(reg,'{}','Riprova',true,0);
  raise exception 'stale version';
exception when raise_exception then if sqlerrm not like 'Versione non disponibile%' then raise; end if; end;
begin
  perform public.revise_notebook_treatment(reg,'{"total_water_hl":null}','Misura da rimuovere',false,0);
  raise exception 'stale water correction accepted';
exception when raise_exception then if sqlerrm not like 'Versione non disponibile%' then raise; end if; end;
perform public.revise_notebook_treatment(reg,'{"total_water_hl":null}','Misura da rimuovere',false,1);
if not exists(select from public.treatment_register_revisions where treatment_id=reg and revision=2
  and before->'total_water_hl'='0'::jsonb and after->'total_water_hl'='null'::jsonb
  and after->>'water_application_mode'='normal' and (after->>'dosage')::numeric=2)
  then raise exception 'water clear lost previous or unrelated values'; end if;
update public.treatment_register set outcome_notes='Verificato' where id=reg;
perform public.revise_notebook_treatment(reg,'{}','Duplicato',true,3);
if not exists(select from public.treatment_register where id=reg and voided_at is not null and revision_no=4 and void_reason='Duplicato') then raise exception 'void'; end if;
if (select count(*) from public.treatment_register_revisions where treatment_id=reg)<>4 then raise exception 'revision count'; end if;
begin
  delete from public.treatment_register where id=reg;
  raise exception 'deleted';
exception when insufficient_privilege then null; end;
begin
  update public.treatment_register_revisions set reason='falso' where treatment_id=reg;
  raise exception 'history changed';
exception when insufficient_privilege then null; end;
insert into public.export_audit_log(user_id,garden_id,dataset,format,schema_version,row_count,content_sha256,timezone,source_tables)
  values(u,g,'campaign_notebook','json','ortomio-notebook-v1',1,repeat('0',64),'Europe/Rome',array['treatment_register']);
begin
  insert into public.treatment_register_revisions(treatment_id,revision,changed_by,reason,before,after)
  values(reg,5,u,'falso','{}','{}');
  raise exception 'forged revision';
exception when insufficient_privilege then null; end;
perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
if exists(select from public.treatment_register_revisions where treatment_id=reg) then raise exception 'RLS'; end if;
end $$; select 'OK catalog, parcels and revisions' as status;
rollback;
