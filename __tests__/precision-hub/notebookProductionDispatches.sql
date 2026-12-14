begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  garden uuid := gen_random_uuid();
  source uuid := gen_random_uuid();
  first_dispatch uuid := gen_random_uuid();
  dispatch_date date := date '2026-03-05';
  first_input jsonb;
  second_input jsonb;
  expired uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid(); photo uuid:=gen_random_uuid(); snapshot jsonb; info jsonb;
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    values(owner_id,owner_id::text||'@example.invalid','{"first_name":"Test","last_name":"DDT"}','{}');
  insert into public.gardens(id,name,user_id) values(garden,'Collaudo DDT',owner_id);
  insert into public.harvest_logs(id,garden_id,plant_name,quantity,unit,harvest_date)
    values(source,garden,'Raccolta di prova',40,'kg',dispatch_date);
  insert into public.notebook_documents(id,garden_id,created_by,category,title,campaign,path,sha256)
    values(doc,garden,owner_id,'Altra prova','Attestazione',2026,garden||'/'||doc,repeat('1',64)),
      (photo,garden,owner_id,'Fotografia di campo','Territorio',2026,garden||'/'||photo,repeat('2',64));
  insert into public.notebook_documents(id,garden_id,created_by,category,title,campaign,path,sha256,valid_until)
    values(expired,garden,owner_id,'Altra prova','Scaduta',2026,garden||'/'||expired,repeat('3',64),dispatch_date-1);
  update public.notebook_documents set reference='A1',valid_from=dispatch_date,valid_until=dispatch_date where id=doc;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  first_input := jsonb_build_object('date',dispatch_date,'destination','Destinatario prova','qualification','Altro',
    'lines',jsonb_build_array(jsonb_build_object('harvestId',source,'quantity',12,'packages',3)));
  second_input := jsonb_set(first_input,'{lines,0,quantity}','8');
  if public.save_notebook_production_dispatch(garden,first_dispatch,first_input) <> 1
    or public.save_notebook_production_dispatch(garden,first_dispatch,first_input) <> 1
    or public.save_notebook_production_dispatch(garden,gen_random_uuid(),second_input) <> 2
  then raise exception 'Numerazione o ripetizione del salvataggio non valida'; end if;
  begin
    perform public.save_notebook_production_dispatch(garden,gen_random_uuid(),jsonb_set(first_input,'{lines,0,quantity}','21'));
    raise exception 'Eccedenza accettata';
  exception when raise_exception then
    if sqlerrm<>'Quantità superiore alla disponibilità della raccolta oppure non valida' then raise; end if;
  end;
  if (select count(*) from public.notebook_production_dispatches where garden_id=garden) <> 2
    or (select sum(quantity) from public.notebook_production_dispatch_lines where harvest_id=source) <> 20
  then raise exception 'Saldo o registrazioni incoerenti'; end if;
  select to_jsonb(d) into snapshot from public.notebook_production_dispatches d where d.id=first_dispatch;
  info:=jsonb_build_object('mark','IGP','name','Prova','proof',doc,'photo',photo);
  begin
    perform public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,0,info);
    raise exception 'foto senza autorizzazione';
  exception when others then if sqlerrm<>'missing_photo_permission' then raise;end if;end;
  info:=info||jsonb_build_object('photoRights','confirmed','photoReference','F1','proofReference','A1','sourceKey',source,'certifiedProduct','Altro');
  begin
    perform public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,0,info);
    raise exception 'altro prodotto';
  exception when others then if sqlerrm<>'missing_lot_certificate' then raise;end if;end;
  info:=info||jsonb_build_object('certifiedProduct','Raccolta di prova');
  begin
    perform public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,0,info);
    raise exception 'attestazione non controllata';
  exception when others then if sqlerrm<>'unchecked_certificate' then raise;end if;end;
  assert public.check_notebook_certificate(garden,doc,0,source::text,'Raccolta di prova','IGP','Prova','Ente','L1',true)=1;
  assert public.check_notebook_certificate(garden,doc,0,source::text,'Raccolta di prova','IGP','Prova','Ente','L1',true)=1;
  begin
    perform public.check_notebook_certificate(garden,doc,1,gen_random_uuid()::text,'Raccolta di prova','IGP','Prova','Ente','L2',true);
    raise exception 'lotto diverso';
  exception when others then if sqlerrm<>'certificate_scope_conflict' then raise;end if;end;
  assert public.check_notebook_certificate(garden,doc,1,source::text,'Raccolta di prova','IGP','Prova','Ente','L1',false)=2;
  begin
    perform public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,0,info);
    raise exception 'attestazione sospesa';
  exception when others then if sqlerrm<>'unchecked_certificate' then raise;end if;end;
  assert public.check_notebook_certificate(garden,doc,2,source::text,'Raccolta di prova','IGP','Prova','Ente','L1',true)=3;
  begin
    perform public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,0,info||'{"name":"Altro"}');
    raise exception 'denominazione diversa';
  exception when others then if sqlerrm<>'unchecked_certificate' then raise;end if;end;
  if public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,0,info)<>1
     or public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,0,info)<>1
     or (select to_jsonb(d) from public.notebook_production_dispatches d where d.id=first_dispatch) is distinct from snapshot
     then raise exception 'DDT modificato o doppio invio';end if;
  begin
    perform public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,1,info-'proof');
    raise exception 'Marchio senza prova';
  exception when others then if sqlerrm<>'invalid_mark' then raise;end if;end;
  begin
    perform public.save_notebook_supplement(garden,'notebook_production_dispatch_lines',first_dispatch,source::text,1,info||jsonb_build_object('proof',expired));
    raise exception 'Prova scaduta accettata';
  exception when others then if sqlerrm<>'invalid_evidence' then raise;end if;end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  execute 'set local role authenticated';
  assert not exists(select from public.notebook_certificate_checks where garden_id=garden);
  if exists(select from public.notebook_supplements where garden_id=garden) or exists(select from public.notebook_production_dispatches where garden_id=garden)
    or exists(select from public.notebook_production_dispatch_lines where harvest_id=source)
  then raise exception 'Partita visibile ad altro account'; end if;
end $$;
rollback;
