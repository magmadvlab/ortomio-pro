-- Only for the local notebook_browser fixture.
begin;
do $$
declare
  owner_id_test uuid:='00000000-0000-4000-8000-000000000001';
  recipient_id uuid:='00000000-0000-4000-8000-000000000003';
  g uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid();
  activity uuid:=gen_random_uuid(); inspection uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid();
  treatment uuid; version bigint;
  grant1 uuid; grant2 uuid; result jsonb;
begin
  assert exists(select from auth.users where id=owner_id_test and email='qdc1@example.invalid');
  perform set_config('request.jwt.claim.sub',owner_id_test::text,true);
  insert into public.gardens(id,name,user_id) values(g,'Dossier A',owner_id_test),(g2,'Dossier B',owner_id_test);
  insert into public.notebook_documents(garden_id,id,category,campaign,title,path,sha256)
    values(g,doc,'Analisi di laboratorio',2026,'Analisi',doc::text,repeat('a',64));
  insert into public.notebook_operation_records(id,garden_id,operation,occurred_on,details)
    values(activity,g,'Disinfestazione magazzini derrate',current_date,'{"product":"Biocida"}');
  insert into public.notebook_monitoring_register(id,garden_id,recorded_on,payload)
    values(inspection,g,current_date,jsonb_build_object('id',inspection,'date',current_date,'kind','ispezione',
      'finding','Da ricontrollare','parcel','','notes','Controllo'));
  set local role authenticated;
  insert into public.treatment_register(garden_id,user_id,treatment_date,product_name,crop_name,area_treated,dosage,dosage_unit)
    values(g,owner_id_test,current_date,'Simulazione','Prova',100,1,'L') returning id into treatment;
  select max(seq) into version from public.notebook_history where source_id=treatment and garden_id=g;
  begin
    perform public.save_notebook_detail(g,'treatment_register',treatment,version,gen_random_uuid(),'Prova',
      '{"recordRole":"Terzista con modulo","copyStatus":"Copia consegnata"}');
    raise exception 'missing_copy_reference';
  exception when raise_exception then if sqlerrm<>'invalid_copy_detail' then raise; end if;
  end;
  perform public.save_notebook_detail(g,'treatment_register',treatment,version,gen_random_uuid(),'Prova',
    jsonb_build_object('recordRole','Terzista con controfirma','client','Committente sintetico','copyVersion','2',
      'copyStatus','Copia consegnata','copyDate',current_date,'copyReceipt','R-2'));
  assert public.notebook_snapshot(g,owner_id_test,true)#>>'{treatment_register,0,book_detail,copyReceipt}'='R-2';
  insert into public.notebook_document_links(garden_id,document_id,target_table,target_id,event_kind,label)
    values(g,doc,'notebook_operation_records',activity,'Operazione','Biocida'),
      (g,doc,'notebook_monitoring_register',inspection,'Ispezione','Controllo');
  result:=public.notebook_snapshot(g,owner_id_test,false);
  assert jsonb_array_length(result#>'{evidence,links}')=2;
  assert jsonb_array_length(result#>'{evidence,inspections}')=1;
  assert not (public.notebook_snapshot(g,owner_id_test,true)?'evidence');
  begin
    insert into public.notebook_document_links(garden_id,document_id,target_table,target_id,event_kind,label)
      values(g2,doc,'notebook_monitoring_register',inspection,'Ispezione','Prova');
    raise exception 'cross_garden_link';
  exception when raise_exception then if sqlerrm<>'unavailable_document_target' then raise; end if;
  end;
  insert into public.notebook_export_grants(garden_id,recipient,period_from,period_to,expires_on)
    values(g,recipient_id,current_date-30,current_date,current_date+1) returning id into grant1;
  insert into public.notebook_export_grants(garden_id,recipient,period_from,period_to,expires_on)
    values(g2,recipient_id,current_date-30,current_date,current_date+1) returning id into grant2;
  perform set_config('request.jwt.claim.sub',recipient_id::text,true);
  assert (select count(*)=2 from public.notebook_export_grants where id in (grant1,grant2));
  assert not exists(select from public.notebook_document_links where garden_id=g);
  assert not exists(select from public.notebook_documents where garden_id=g);
  begin
    perform public.notebook_snapshot(g,owner_id_test,false);
    raise exception 'delegate_snapshot';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',owner_id_test::text,true);
  update public.notebook_export_grants set revoked=true where id=grant1;
  perform set_config('request.jwt.claim.sub',recipient_id::text,true);
  assert (select count(*)=1 from public.notebook_export_grants where id in (grant1,grant2));
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
  assert not exists(select from public.notebook_export_grants where id in (grant1,grant2));
end $$;
rollback;
