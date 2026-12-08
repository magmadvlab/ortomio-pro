-- Eseguire esclusivamente su una copia di prova con le migrazioni applicate.
begin;
do $$
declare
  u uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); t uuid; req uuid:=gen_random_uuid();
  v bigint; v2 bigint; s jsonb; doc uuid; application jsonb:='{"id":"R1","product":"Test","crop":"Mela","area":50,"dose":1,"unit":"kg","date":"2025-03-01","medium":"carta","firstNote":"2025-03-02"}';
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    values(u,u::text||'@example.invalid','{"first_name":"Prova","last_name":"Registro"}','{}');
  insert into public.gardens(id,name,user_id) values(g,'Prova storico',u);
  insert into public.notebook_documents(garden_id,created_by,category,title,campaign,path,sha256)
    values(g,u,'Fattura','Test',2025,g::text||'/a',repeat('a',64)) returning id into doc;
  perform set_config('request.jwt.claim.sub',u::text,true);
  -- Simula su un secondo orto una riga precedente all'installazione dei trigger.
  declare legacy_g uuid:=gen_random_uuid(); legacy_id uuid:=gen_random_uuid();
  begin
    insert into public.gardens(id,name,user_id) values(legacy_g,'Preesistente',u);
    insert into public.treatment_register(id,user_id,garden_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated)
      values(legacy_id,u,legacy_g,'Test',current_date,'Originale','kg',1,5);
    delete from public.notebook_history where garden_id=legacy_g and source_id=legacy_id;
    perform public.save_notebook_detail(legacy_g,'treatment_register',legacy_id,0,gen_random_uuid(),'Prima integrazione','{}');
    if not exists(select from public.notebook_history where garden_id=legacy_g and source_id=legacy_id
        and operation='BASELINE' and context->>'origin'='legacy' and payload->>'product_name'='Originale')
      then raise exception 'missing legacy baseline'; end if;
  end;
  execute 'set local role authenticated';
  if public.import_notebook_treatment(g,repeat('a',64),application)<>'inserted'
    or public.import_notebook_treatment(g,repeat('b',64),application)<>'duplicate'
    or public.import_notebook_treatment(g,repeat('a',64),application||'{"dose":2}')<>'conflict'
    or public.import_notebook_treatment(g,repeat('a',64),application||'{"id":"R2"}')<>'conflict' then raise exception 'idempotency'; end if;
  select treatment_id into strict t from public.notebook_imports where garden_id=g;
  s:=public.notebook_snapshot(g,null,true);
  if jsonb_array_length(s->'treatment_register')<>1 or s#>>'{treatment_register,0,book_detail,medium}' is distinct from 'carta'
    or s#>>'{treatment_register,0,created_at}' like '2025-03-01%' then raise exception 'incorrect dates or missing detail'; end if;
  v:=(s#>>'{treatment_register,0,book_version}')::bigint;
  v2:=public.save_notebook_detail(g,'treatment_register',t,v,req,'Integrazione','{"cropHa":"1","latitude":"0"}');
  if public.save_notebook_detail(g,'treatment_register',t,v,req,'Integrazione','{"cropHa":"1","latitude":"0"}')<>v2 then raise exception 'repeat detail'; end if;
  begin
    perform public.save_notebook_detail(g,'treatment_register',t,v,gen_random_uuid(),'Conflitto','{}');
    raise exception 'unexpected stale write';
  exception when others then if sqlerrm<>'revision_conflict' then raise; end if; end;
  begin
    perform public.save_notebook_detail(g,'treatment_register',t,v2,gen_random_uuid(),'Coordinate','{"latitude":"92"}');
    raise exception 'unexpected invalid GPS';
  exception when others then if sqlerrm<>'out_of_range' then raise; end if; end;
  insert into public.notebook_cases(garden_id,campaign,case_id,version,profile,assessment) values(g,2026,gen_random_uuid(),1,'{}','{}');
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  if exists(select from public.notebook_history where garden_id=g) or exists(select from public.notebook_cases where garden_id=g)
    or exists(select from public.notebook_documents where id=doc) then raise exception 'other owner leaked'; end if;
  begin
    perform public.notebook_snapshot(g,u,true);
    raise exception 'other owner snapshot';
  exception when insufficient_privilege then null; end;
  begin
    perform public.save_notebook_detail(g,'treatment_register',t,v2,gen_random_uuid(),'Altro','{}');
    raise exception 'other owner update';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',u::text,true);
  insert into public.treatment_register(user_id,garden_id,crop_name,treatment_date,product_name,dosage_unit,dosage,area_treated)
    select u,g,'Test',current_date,'Test '||i,'kg',1,5 from generate_series(1,501) i;
  begin
    perform public.notebook_private_copy(g,u);
    raise exception 'private copy available without server';
  exception when insufficient_privilege then null; end;
  perform public.archive_garden(g);
  if jsonb_array_length(public.notebook_snapshot(g,u,false)->'treatment_register')<>502 then raise exception 'lost history'; end if;
  begin
    perform public.save_notebook_detail(g,'treatment_register',t,v2,gen_random_uuid(),'Archiviato','{}');
    raise exception 'archived write';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claim.role','service_role',true);
  execute 'set local role service_role';
  s:=public.notebook_private_copy(g,u);
  if jsonb_array_length(s#>'{data,treatment_register}') is distinct from 502 or
     jsonb_array_length(s->'documents') is distinct from 1 or jsonb_array_length(s->'cases') is distinct from 1 or
     jsonb_array_length(s->'imports') is distinct from 1 or jsonb_array_length(s->'history') is distinct from 504
    then raise exception 'incomplete private copy'; end if;
  if public.notebook_private_copy(g,gen_random_uuid()) is not null then raise exception 'owner filter missing'; end if;
end $$;
rollback;
