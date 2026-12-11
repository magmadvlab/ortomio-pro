begin;
do $$
declare
  g uuid:='00000000-0000-4000-8000-000000000001'; product_id_test uuid:=gen_random_uuid(); move_id uuid:=gen_random_uuid();
  operation uuid:=gen_random_uuid(); batch uuid:=gen_random_uuid(); m jsonb; snap uuid; raw text; k text; n integer; payload jsonb; input jsonb; grouped uuid:=gen_random_uuid();
begin
  perform set_config('request.jwt.claim.sub',g::text,true);
  insert into public.seed_inventory(id,user_id,garden_id,variety_id,variety_name,species_name,expiry_year,purchase_date,current_quantity) values(product_id_test,g,g,'orzo','Orzo','Orzo',2030,'2020-01-01',90);
  insert into public.garden_tasks(id,garden_id,plant_name,task_type,completed,date,seed_packet_id) values(operation,g,'Orzo','Sowing',true,'2020-01-02',product_id_test);
  m:=jsonb_build_object('id',move_id,'packetId',product_id_test,'quantity',10,'date','2020-01-02','product','Orzo','note','','reason','Semina',
    'sowing',jsonb_build_object('id',operation,'table','garden_tasks','accounted',true));
  raw:=jsonb_build_object('version',1,'movements',jsonb_build_array(m))::text;
  k:='ortomio:qdc:sementi:v1:["'||g||'","'||g||'"]';
  execute 'set local role authenticated';
  begin
    perform public.post_notebook_seeds(g,jsonb_build_array(m));
    raise exception 'expected gate';
  exception when raise_exception then if sqlerrm<>'stock_reconciliation_required' then raise; end if; end;
  snap:=public.capture_notebook_legacy(g,k,raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  perform public.activate_notebook_stock(g,'sementi');
  perform public.post_notebook_seeds(g,jsonb_build_array(m));
  begin
    perform public.post_notebook_seeds(g,jsonb_build_array(jsonb_set(m||jsonb_build_object('id',gen_random_uuid()),'{sowing,accounted}','false')));
    raise exception 'expected linked consumption review';
  exception when raise_exception then if sqlerrm<>'linked_consumption_requires_review' then raise; end if; end;
  execute 'reset role';
  assert (select current_quantity=90 from public.seed_inventory where id=product_id_test);
  assert (select count(*)=1 from public.notebook_seed_movements where packet_id=product_id_test);
  m:=jsonb_build_object('id',gen_random_uuid(),'batchId',batch,'quantity',5,'date','2020-01-02','product','Mais','note','','reason','Carico',
    'newBatch','{"source":"home","species":"Mais","variety":"","nurseryName":"","location":"Greenhouse"}'::jsonb);
  raw:=jsonb_build_object('version',1,'movements',jsonb_build_array(m))::text;
  snap:=public.capture_notebook_legacy(g,replace(k,'sementi','piantine'),raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  assert (select current_quantity=5 from public.seedling_batches where id=batch);
  m:=jsonb_build_object('id',move_id,'inventoryId',product_id_test,'quantity',7,'date','2020-01-02','product','Calcio','notes','','reason','Carico','unit','kg','reference','',
    'newProduct','{"type":"mineral","sector":"A","expiry":""}'::jsonb);
  raw:=jsonb_build_object('version',1,'movements',jsonb_build_array(m),'applications','[]'::jsonb)::text;
  snap:=public.capture_notebook_legacy(g,replace(k,'sementi','fertilizzanti'),raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  assert (select quantity=7 from public.fertilizer_inventory where id=product_id_test);
  m:=jsonb_build_object('id',grouped,'inventoryId',product_id_test,'quantity',2,'date','2020-03-01','product','Calcio','notes','','reason','Impiego','unit','kg','reference',grouped);
  input:=jsonb_build_object('gardenId',g,'operationId',grouped,'date','2020-03-01','productionUnitIds',jsonb_build_array(g),
    'operatorIds','[]'::jsonb,'equipmentIds','[]'::jsonb,'products',jsonb_build_array(jsonb_build_object('movementId',grouped,'inventoryId',product_id_test,'unit','kg','quantity',2)));
  payload:=jsonb_build_object('version',1,'movements',jsonb_build_array(m),'applications',jsonb_build_array(jsonb_build_object('input',input,
    'labels',jsonb_build_object('productionUnits',jsonb_build_array(jsonb_build_object('id',g,'name','Nord')),'operators','[]'::jsonb,'equipment','[]'::jsonb))));
  raw:=payload::text;
  snap:=public.capture_notebook_legacy(g,replace(k,'sementi','fertilizzanti'),raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  assert (select quantity=5 from public.fertilizer_inventory where id=product_id_test);
  assert (select count(*)=1 from public.fertilizer_application_logs where notebook_operation_id=grouped);
  perform public.activate_notebook_stock(g,'fertilizzanti');
  raw:=jsonb_set(payload,'{movements}','[]')::text;
  snap:=public.capture_notebook_legacy(g,replace(k,'sementi','fertilizzanti'),raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  assert not exists(select from public.notebook_stock_activation where garden_id=g and kind='fertilizzanti');
  assert public.reconcile_notebook_item(snap,-1,true)->>'outcome'='quarantine';
  begin
    perform public.activate_notebook_stock(g,'fertilizzanti');
    raise exception 'accepted orphan application';
  exception when raise_exception then if sqlerrm<>'invalid_application' then raise; end if; end;
  m:=jsonb_build_object('id',product_id_test,'code','Lotto 1','product','Trappola','category','trappole','date','2020-01-01',
    'sector','','supplier','','document','','expiry','','amount',3000,'unit','pz','exits',jsonb_build_array(
    jsonb_build_object('id',move_id,'date','2020-01-02','amount',1000,'reason','Impiego','notes','')));
  raw:=jsonb_build_object('version',1,'lots',jsonb_build_array(m))::text;
  snap:=public.capture_notebook_legacy(g,replace(k,'sementi','materiali'),raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  assert (select amount-(select sum(amount) from public.notebook_material_exits where lot_id=product_id_test)=2000 from public.notebook_material_lots where id=product_id_test);
end $$;
rollback;
