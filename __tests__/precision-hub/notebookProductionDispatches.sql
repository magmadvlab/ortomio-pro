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
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    values(owner_id,owner_id::text||'@example.invalid','{"first_name":"Test","last_name":"DDT"}','{}');
  insert into public.gardens(id,name,user_id) values(garden,'Collaudo DDT',owner_id);
  insert into public.harvest_logs(id,garden_id,plant_name,quantity,unit,harvest_date)
    values(source,garden,'Raccolta di prova',40,'kg',dispatch_date);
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
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  execute 'set local role authenticated';
  if exists(select from public.notebook_production_dispatches where garden_id=garden)
    or exists(select from public.notebook_production_dispatch_lines where harvest_id=source)
  then raise exception 'Partita visibile ad altro account'; end if;
end $$;
rollback;
