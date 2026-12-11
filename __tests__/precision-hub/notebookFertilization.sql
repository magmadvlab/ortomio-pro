-- Prepared rollback test for a local database with the application schema.
begin;
do $$
declare
  u uuid:=gen_random_uuid(); other_u uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); other_g uuid:=gen_random_uuid();
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); op uuid:=gen_random_uuid(); second_move uuid:=gen_random_uuid();
  farm uuid:=gen_random_uuid(); p1 uuid:=gen_random_uuid(); p2 uuid:=gen_random_uuid();
  operator1 uuid:=gen_random_uuid(); operator2 uuid:=gen_random_uuid(); eq1 uuid:=gen_random_uuid(); eq2 uuid:=gen_random_uuid();
  req jsonb; received jsonb; labels jsonb; linked_row uuid:=gen_random_uuid();
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    select x,x::text||'@example.invalid','{"first_name":"Test","last_name":"Rollback"}','{}' from unnest(array[u,other_u]) x;
  insert into public.gardens(id,name,user_id) values(g,'Prova 02',u),(other_g,'Altro orto',other_u);
  insert into public.farm_profiles(id,user_id,cuaa,legal_name) values(farm,u,'00743110157','Prova');
  insert into public.farm_parcels(id,farm_id,garden_id,name,area_ha,source)
    values(p1,farm,g,'Nord',1,'manual'),(p2,farm,g,'Sud',2,'manual');
  insert into public.farm_operators(id,user_id,name) values(operator1,u,'A'),(operator2,u,'B');
  insert into public.farm_equipment(id,user_id,name,type) values(eq1,u,'Mezzo A','Altro'),(eq2,u,'Mezzo B','Altro');
  insert into public.fertilizer_inventory(id,garden_id,user_id,product_id,fertilizer_name,fertilizer_type,quantity,quantity_unit,purchase_date)
    values(a,g,u,a::text,'Primo','organic',2,'kg','2020-03-01'),(b,g,u,b::text,'Secondo','mineral',2,'L','2020-03-01');
  insert into public.field_rows(id,garden_id,name,row_number,length_meters) values(linked_row,g,'Filare test',1,5);
  perform set_config('request.jwt.claim.sub',u::text,true);
  execute 'set local role authenticated';
  perform public.activate_notebook_stock(g,'fertilizzanti');
  req:=jsonb_build_object('gardenId',g,'operationId',op,'date','2020-03-03',
    'productionUnitIds',array[p1,p2],'operatorIds',array[operator1,operator2],'equipmentIds',array[eq1,eq2],
    'effectiveAreaSqm',1250,'applicationMethod','fertigation','waterVolume','0,7 hL/ha','totalWater','35 L','notes','Nota',
    'products',jsonb_build_array(jsonb_build_object('movementId',op,'inventoryId',a,'unit','kg','quantity',0.07),
      jsonb_build_object('movementId',second_move,'inventoryId',b,'unit','L','quantity',1.01)));
  begin
    perform public.register_notebook_fertilization(jsonb_set(req,'{products,1,quantity}','3'));
    raise exception 'partial application';
  exception when raise_exception then if sqlerrm<>'insufficient_stock' then raise; end if; end;
  assert (select quantity=2 from public.fertilizer_inventory where id=a);
  assert not exists(select from public.notebook_fertilizer_movements where id in (op,second_move));
  assert not exists(select from public.fertilizer_application_logs where notebook_operation_id=op);

  labels:=jsonb_build_object('productionUnits',jsonb_build_object(p1::text,'Nord storico',p2::text,'Sud'),
    'operators',jsonb_build_object(operator1::text,'Operatore storico',operator2::text,'B'),
    'equipment',jsonb_build_object(eq1::text,'Mezzo storico',eq2::text,'Mezzo B'),
    'products',jsonb_build_object(a::text,'Prodotto storico',b::text,'Secondo'));
  begin
    perform public.register_notebook_fertilization(req||'{"effectiveAreaSqm":40000}',labels);
    raise exception 'superficie eccessiva accettata';
  exception when raise_exception then if sqlerrm<>'Verifica la superficie e gli appezzamenti selezionati.' then raise; end if; end;
  received:=public.register_notebook_fertilization(req,labels);
  assert (select sum(area_applied)=1250 from public.fertilizer_application_logs where notebook_operation_id=op);
  assert (select area_applied=1250 from public.fertilizer_application_logs where id=op);
  assert received=jsonb_build_object('operationId',op,'logIds',array[op,second_move]);
  assert received=public.register_notebook_fertilization(req,labels);
  assert exists(select from public.fertilizer_application_logs where id=op and fertilizer_name='Prodotto storico'
    and notebook_details->>'labelSource'='local_transfer'
    and notebook_details->'operators' @> jsonb_build_array(jsonb_build_object('id',operator1,'name','Operatore storico')));
  begin
    perform public.register_notebook_fertilization(req,jsonb_set(labels,array['products',a::text],'"Alterato"'));
    raise exception 'conflicting historical labels';
  exception when raise_exception then if sqlerrm<>'fertilization_conflict' then raise; end if; end;
  begin
    delete from public.fertilizer_application_logs where id=op;
    raise exception 'direct delete accepted';
  exception when raise_exception then if sqlerrm<>'fertilization_recorded' then raise; end if; end;
  update public.fertilizer_application_logs set field_row_id=linked_row where id=op;
  delete from public.field_rows where id=linked_row;
  assert exists(select from public.fertilizer_application_logs where id=op and field_row_id is null);
  assert (select count(*)=2 from public.fertilizer_application_logs where notebook_operation_id=op);
  assert (select count(*)=2 from public.notebook_fertilizer_movements where id in (op,second_move));
  assert (select quantity=1.93 from public.fertilizer_inventory where id=a);
  assert (select quantity=0.99 from public.fertilizer_inventory where id=b);
  assert exists(select from public.fertilizer_application_logs where id=op and application_date='2020-03-03' and notes='Nota'
    and application_method='fertigation' and notebook_details->>'totalWater'='35 L' and notebook_details->>'waterVolume'='0,7 hL/ha'
    and jsonb_array_length(notebook_details->'equipment')=2 and jsonb_array_length(notebook_details->'operators')=2
    and jsonb_array_length(notebook_details->'productionUnits')=2 and jsonb_array_length(notebook_details->'products')=2);
  begin
    perform public.register_notebook_fertilization(req||'{"notes":"Modificata"}');
    raise exception 'conflicting retry accepted';
  exception when raise_exception then if sqlerrm<>'fertilization_conflict' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  begin
    perform public.register_notebook_fertilization(req);
    raise exception 'foreign garden accepted';
  exception when raise_exception then if sqlerrm<>'garden_unavailable' then raise; end if; end;
  execute 'reset role';
  delete from auth.users where id=u;
  set constraints all immediate;
  assert not exists(select from public.fertilizer_application_logs where notebook_operation_id=op);
end $$;
rollback;
