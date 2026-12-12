begin;
do $$
declare
  owner_id uuid:='00000000-0000-4000-8000-000000000001';
  other_owner uuid:='00000000-0000-4000-8000-000000000002';
  g uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  plant uuid:=gen_random_uuid(); parent uuid:=gen_random_uuid();
  d date:=(now() at time zone 'Europe/Rome')::date;
  photo uuid:=gen_random_uuid(); task uuid:=gen_random_uuid(); advisor uuid:=gen_random_uuid();
  shares jsonb;
  ids uuid[];
  t text;
begin
  insert into public.gardens(id,user_id,name) values(g,owner_id,'Campagna');
  insert into public.field_rows(id,garden_id,name,row_number,length_meters) values(a,g,'A',1,10),(b,g,'B',2,10);
  insert into public.garden_plants(id,garden_id,field_row_id,position_in_row,plant_code,plant_name,planting_date)
    values(plant,g,a,1,'p','Lattuga',d);
  insert into public.watering_logs(id,garden_id,field_row_id,date,watered_at,duration_minutes,liters_applied,method,completed)
    values(parent,g,a,d-3,now()-interval '3 days',30,20,'Manual',true);
  insert into public.fertilizer_application_logs(id,user_id,garden_id,field_row_id,application_date,fertilizer_name,dosage,dosage_unit)
    values(parent,owner_id,g,a,d-3,'N',20,'kg');
  insert into public.treatment_register(id,garden_id,user_id,field_row_id,treatment_date,crop_name,product_name)
    values(parent,g,owner_id,a,d-3,'Pomodoro','Prova');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  shares:=jsonb_build_array(jsonb_build_object('plantId',plant,'operationDate',d-3,'quantity',20,'unit','L',
    'operationContext','{"allocation":{"revision":0}}'::jsonb));
  foreach t in array array['watering_logs','fertilizer_application_logs','treatment_register'] loop
    begin
      perform public.save_plant_shares(g,t,parent,shares);
      raise exception 'Quota indebita %',t;
    exception when raise_exception then
      if sqlerrm not like 'Presenza storica%' then raise; end if;
    end;
  end loop;
  reset role;
  update public.watering_logs set date=d,watered_at=now() where id=parent;
  set local role authenticated;
  shares:=jsonb_set(shares,'{0,operationDate}',to_jsonb(d));
  ids:=public.save_plant_shares(g,'watering_logs',parent,shares);
  assert cardinality(ids)=1 and ids=public.save_plant_shares(g,'watering_logs',parent,shares);
  assert exists(select from public.season_coverage where id=parent and kind='watering_logs' and state='riconciliata' and assigned=20);
  assert not exists(select from public.season_share_versions where share_id=ids[1]);
  insert into public.season_observations(garden_id,source_table,source_id,proposal,decision,outcome)
    values(g,'watering_logs',parent,'Controllo','verificare','Prova');
  begin
    insert into public.season_observations(garden_id,source_table,source_id,proposal,decision,outcome)
      values(g,'watering_logs',parent,'Controllo','verificare','Prova');
    raise exception 'Osservazione duplicata';
  exception when unique_violation then null;end;
  reset role;
  insert into public.garden_tasks(id,garden_id,plant_name,task_type,date)
    values(task,g,'Lattuga','Irrigation',d);
  update public.watering_logs set task_id=task where id=parent;
  insert into public.agronomists(id,user_id,name) values(advisor,owner_id,'Tecnico prova');
  insert into public.agronomist_consultations(agronomist_id,user_id,date,garden_id,task_id,topic)
    values(advisor,owner_id,d,g,task,'Controllo');
  insert into public.plant_photos(id,garden_id,plant_id,captured_at,photo_type,url)
    values(photo,g,plant,now(),'general','local-fixture');
  set local role authenticated;
  assert exists(select from public.season_evidence where source_id=parent and label='Consulto');
  assert not exists(select from public.season_evidence where evidence_id=photo);
  insert into public.season_photo_links(garden_id,photo_id,share_id) values(g,photo,ids[1]);
  assert exists(select from public.season_evidence where source_id=parent and evidence_id=photo);
  delete from public.season_photo_links where photo_id=photo;
  assert exists(select from public.plant_photos where id=photo);
  assert not exists(select from public.season_evidence where evidence_id=photo);
  reset role;
  -- Simulate a correction and restore only the identified synthetic share.
  update public.individual_plant_operations set quantity=15 where id=ids[1];
  assert exists(select from public.season_share_versions where share_id=ids[1] and (previous_value->>'quantity')::numeric=20);
  assert exists(select from public.season_coverage where id=parent and kind='watering_logs' and state='quantità da riconciliare');
  update public.individual_plant_operations set quantity=(select (previous_value->>'quantity')::numeric
    from public.season_share_versions where share_id=ids[1] order by version_id limit 1) where id=ids[1];
  assert exists(select from public.season_coverage where id=parent and kind='watering_logs' and state='riconciliata');
  update public.field_rows set length_meters=12 where id=a;
  assert (select count(distinct field_context->>'length')=2 from public.season_presence where entity=a);
  update public.garden_plants set field_row_id=b where id=plant;
  assert (select count(*)=2 from public.season_presence where entity=plant);
  assert (select recorded_field_row_id=a from public.individual_plant_operations where id=ids[1]);
  perform set_config('request.jwt.claim.sub',other_owner::text,true);
  set local role authenticated;
  assert not exists(select from public.season_presence where garden_id=g);
  assert not exists(select from public.season_observations where garden_id=g);
  assert not exists(select from public.season_coverage where garden_id=g);
  assert not exists(select from public.season_share_review where garden_id=g);
  assert not exists(select from public.season_evidence where garden_id=g);
  begin
    perform public.save_plant_shares(g,'watering_logs',parent,shares);
    raise exception 'Accesso esterno';
  exception when raise_exception then
    if sqlerrm='Accesso esterno' then raise; end if;
  end;
end $$;
rollback;
