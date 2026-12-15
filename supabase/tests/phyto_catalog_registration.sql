-- Local Supabase only. Exercise the real register triggers as a garden owner.
begin;
do $$
declare
  owner_id uuid;
  garden uuid:=gen_random_uuid();
  plan uuid:=gen_random_uuid();
  entry public.treatment_register;
begin
  select user_id into strict owner_id from public.gardens limit 1;
  insert into public.gardens(id,user_id,name) values(garden,owner_id,'Test catalogo condiviso');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  assert not exists(select from public.treatment_products where garden_id=garden);
  insert into public.nutrition_treatments(id,garden_id,operator_id,operator_name,product_type,
    catalog_registration_number,product_name,treatment_type,status,dosage,dosage_unit,application_method,scheduled_date)
  values(plan,garden,owner_id,'Test','treatment','012768','Nome da verificare','pest_control','planned',1,'l_per_ha','spray',current_date);
  assert exists(select from public.nutrition_treatments where id=plan and product_id is null and product_name='SPINTOR FLY');
  begin
    update public.nutrition_treatments set catalog_registration_number='999999' where id=plan;
    raise exception 'Accettata una registrazione inesistente';
  exception when raise_exception then if sqlerrm not like 'Prodotto non disponibile%' then raise; end if; end;

  begin
    update public.nutrition_treatments set catalog_registration_number=(
      select registration_number from public.phyto_catalog where status='Revocato' limit 1
    ) where id=plan;
    raise exception 'Accettata una registrazione revocata';
  exception when raise_exception then if sqlerrm not like 'Prodotto non disponibile%' then raise; end if; end;

  insert into public.treatment_register(garden_id,user_id,planner_execution_id,product_name,crop_name,
    treatment_date,application_time,operator_name,area_treated,dosage,dosage_unit,target_pest,eppo_code)
  values(garden,owner_id,plan::text,'Test','Test',current_date,'11:00','Test',100,1,'l_per_ha','Test','OLVEU')
  returning * into entry;
  assert entry.registration_number='012768' and entry.active_ingredient='SPINOSAD' and entry.product_name='SPINTOR FLY';
  assert entry.pre_harvest_interval_days is null and entry.inventory_used is null;
  assert exists(select from public.nutrition_treatments where id=plan and status='completed');
  assert not exists(select from public.treatment_products where garden_id=garden);
  assert not exists(select from public.phyto_inventory where garden_id=garden);
end $$;
rollback;
