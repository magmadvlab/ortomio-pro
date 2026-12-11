-- The isolated fixture includes a harvest recorded before quantity and unit were collected.
begin;
do $$
declare
  g uuid:='00000000-0000-4000-8000-000000000001'; historic uuid; shipment uuid:=gen_random_uuid(); request jsonb; number integer; original jsonb; harvest_date date;
begin
  select id,details,occurred_on into strict historic,original,harvest_date from public.notebook_operation_records where garden_id=g and operation='Raccolte' and notes='Storico privo di quantità';
  perform set_config('request.jwt.claim.sub',g::text,true);
  execute 'set local role authenticated';
  assert not exists(select from public.notebook_dispatch_sources where id='op:'||historic);
  perform public.complete_notebook_harvest(g,historic,'Mais',12,'kg');
  perform public.complete_notebook_harvest(g,historic,'Mais',12,'kg');
  assert (select count(*)=1 from public.notebook_dispatch_sources where id='op:'||historic and quantity=12);
  assert (select notes='Storico privo di quantità' and details @> original from public.notebook_operation_records where id=historic);
  request:=jsonb_build_object('date',harvest_date,'destination','Prova','qualification','Altro','lines',
    jsonb_build_array(jsonb_build_object('harvestId','op:'||historic,'quantity',5)));
  number:=public.save_notebook_production_dispatch(g,shipment,request);
  assert public.save_notebook_production_dispatch(g,shipment,request)=number;
  assert (select count(*)=1 and sum(quantity)=5 from public.notebook_production_dispatch_lines where operation_id=historic);
  begin
    perform public.save_notebook_production_dispatch(g,gen_random_uuid(),jsonb_set(request,'{lines,0,quantity}','8'));
    raise exception 'expected insufficient lot balance';
  exception when raise_exception then if sqlerrm not like 'Quantità superiore%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  assert not exists(select from public.notebook_dispatch_sources where id='op:'||historic);
end $$;
rollback;
