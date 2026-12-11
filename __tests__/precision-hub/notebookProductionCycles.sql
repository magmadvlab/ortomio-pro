begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  garden uuid := gen_random_uuid();
  plot uuid;
  farm uuid;
  cycle uuid := gen_random_uuid();
  item jsonb;
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
  select id, id::text||'@example.invalid', '{"first_name":"Test","last_name":"Ciclo"}','{}'
  from unnest(array[owner_id,other_id]) as id;
  insert into public.gardens(id,name,user_id) values(garden,'Collaudo cicli',owner_id);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  insert into public.farm_profiles(cuaa,legal_name) values ('00743110157','Collaudo') returning id into farm;
  insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source)
  values(garden,farm,'Nord',2,'manual') returning id into plot;
  item:=jsonb_build_object('id',cycle,'parcel',plot,'year',2026,'area',1,'revision',0,'flags','[]'::jsonb,
    'fields','{"name":"Ciclo Nord","crop":"Mais","start":"2026-03-01","end":"2026-10-31","destination":"Cooperativa"}'::jsonb);
  begin
    insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields)
      values(cycle,garden,plot,2026,1,item->'fields');
    raise exception 'Direct write bypassed the register revision';
  exception when insufficient_privilege then null; end;
  perform public.save_notebook_cycles(garden,jsonb_build_array(item));
  perform public.save_notebook_cycles(garden,jsonb_build_array(jsonb_set(item||'{"revision":1}','{fields,destination}','"Conferimento Nord"')));
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  execute 'set local role authenticated';
  if exists(select from public.notebook_production_cycles where id=cycle)
    or exists(select from public.notebook_delivery_sites d where d.garden_id=garden)
  then raise exception 'Accesso a cicli altrui'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  if not exists(select from public.notebook_production_cycles
    where id=cycle and parcel_id=plot and fields->>'start'='2026-03-01'
      and fields->>'end'='2026-10-31' and fields->>'destination'='Conferimento Nord')
    or (select count(*) from public.notebook_delivery_sites d where d.garden_id=garden) <> 2
  then raise exception 'Date o sedi di conferimento mancanti'; end if;
end $$;
rollback;
