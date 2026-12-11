begin;
do $$
declare
  g uuid:='00000000-0000-4000-8000-000000000001'; other uuid:='00000000-0000-4000-8000-000000000002';
  receipt uuid:=gen_random_uuid(); batch uuid:=gen_random_uuid(); cycle uuid:=gen_random_uuid();
  request jsonb:='{"date":"2026-01-03","supplier":"Test","product":"Mais","lot_code":"TEST","quantity":2,"unit":"kg"}';
  payload jsonb; backup jsonb;
begin
  perform set_config('request.jwt.claim.sub',g::text,true);
  execute 'set local role authenticated';
  perform public.save_notebook_production_receipt(g,receipt,request);
  perform public.save_notebook_production_receipt(g,receipt,request);
  payload:=jsonb_build_array(jsonb_build_object('id',cycle,'parcel',g,'start','2027-08-01','end','2027-09-01',
    'name',cycle::text,'crop','Mais','area',0.1));
  perform public.import_notebook_crop_plan(g,batch,'prova.csv',payload);
  perform public.import_notebook_crop_plan(g,batch,'prova.csv',payload);
  assert (select count(*)=1 from public.notebook_production_cycles where id=cycle);
  perform set_config('request.jwt.claim.sub',other::text,true);
  assert not exists(select from public.notebook_crop_plan_imports where id=batch);
  assert not exists(select from public.notebook_production_receipts where id=receipt);
  reset role;
  perform set_config('request.jwt.claim.sub',g::text,true);
  execute 'set local role service_role';
  backup:=public.notebook_private_copy(g,g)->'shared';
  assert backup->'notebook_production_receipts' @> jsonb_build_array(jsonb_build_object('id',receipt));
  assert backup->'notebook_crop_plan_imports' @> jsonb_build_array(jsonb_build_object('id',batch));
  assert public.notebook_private_copy(g,other) is null;
end $$;
rollback;
