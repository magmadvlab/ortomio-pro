begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  garden uuid := gen_random_uuid();
  farm uuid;
  parcel uuid := gen_random_uuid();
  area uuid := gen_random_uuid();
  threshold uuid := gen_random_uuid();
  trap uuid := gen_random_uuid();
  reading uuid := gen_random_uuid();
  day date := '2026-03-01';
  base jsonb; snapshot_id uuid; raw text; attempts integer;
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    select id,id::text||'@example.invalid','{"first_name":"Test","last_name":"Monitoraggi"}','{}'
    from unnest(array[owner_id,other_id]) as id;
  insert into public.gardens(id,name,user_id) values(garden,'Collaudo monitoraggi',owner_id);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  insert into public.farm_profiles(cuaa,legal_name) values ('00743110157','Collaudo') returning id into farm;
  insert into public.farm_parcels(id,garden_id,farm_id,name,area_ha,source)
    values(parcel,garden,farm,'Nord',2,'manual');
  base := jsonb_build_object('date',day,'parcel',parcel,'crop','Mais','pest','Avversità test');
  perform public.append_notebook_monitoring(garden,0,jsonb_build_array(
    base||jsonb_build_object('id',area,'kind','area','parcel','','name','Nord','pests',array['Avversità test'],'parcels',array[parcel]),
    base||jsonb_build_object('id',threshold,'kind','soglia','parcel','','areaId',area,'method','trappola','value',4,'source','Prova','active',true),
    base||jsonb_build_object('id',trap,'kind','posa','code','T1'),
    base||jsonb_build_object('id',reading,'kind','rilievo','method','trappola','value',5,'trap','T1','installationId',trap,'thresholdId',threshold,'pending',true),
    base||jsonb_build_object('id',gen_random_uuid(),'kind','conferma','readingId',reading),
    base||jsonb_build_object('id',gen_random_uuid(),'kind','ispezione','readingId',reading,'notes','Controllo eseguito','finding','Nessuna anomalia'),
    base||jsonb_build_object('id',gen_random_uuid(),'kind','soglia','parcel','','areaId',area,'date',day+1,'method','trappola','value',8,'source','Prova','active',true)
  ));
  if (select count(*) from public.notebook_monitoring_register where garden_id=garden) <> 7
    or not exists(select from public.notebook_monitoring_readings where id=reading and threshold_id=threshold)
    or not exists(select from public.notebook_monitoring_confirmations where reading_id=reading and confirmed_on=day)
  then raise exception 'monitoring_round_trip_failed'; end if;
  begin
    perform public.append_notebook_monitoring(garden,0,'[]');
    raise exception 'monitoring_stale_write_accepted';
  exception when raise_exception then
    if sqlerrm<>'monitoring_register_changed' then raise; end if;
  end;
  raw:=jsonb_build_object('version',1,'records',jsonb_build_array(base||jsonb_build_object('id',gen_random_uuid(),'kind','posa','code','T2')))::text;
  snapshot_id:=public.capture_notebook_legacy(garden,'ortomio:qdc:monitoraggi:v1:["'||owner_id||'","'||garden||'"]',raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for attempts in 1..3 loop assert public.reconcile_notebook_item(snapshot_id,0,true)->>'outcome'='verified'; end loop;
  assert (select count(*)=8 from public.notebook_monitoring_register where garden_id=garden);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  execute 'set local role authenticated';
  if exists(select from public.notebook_monitoring_register where garden_id=garden)
  then raise exception 'monitoring_access_leak'; end if;
end $$;
rollback;
