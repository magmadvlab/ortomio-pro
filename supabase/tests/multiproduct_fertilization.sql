-- psql -v operation=UUID with a valid kg notebook fixture on an isolated test garden
\set ON_ERROR_STOP on
begin;
select user_id as owner, garden_id as garden, notebook_request as input,
  notebook_request#>>'{products,0,inventoryId}' as original
from public.fertilizer_application_logs where id=:'operation' and notebook_request is not null \gset
insert into public.fertilizer_inventory(user_id,garden_id,fertilizer_name,fertilizer_type,quantity,quantity_unit)
select user_id,garden_id,'QA secondo prodotto',fertilizer_type,10,'kg'
from public.fertilizer_inventory where id=:'original' and quantity_unit='kg' returning id as extra \gset
select set_config('test.request', :'input',true),set_config('test.extra',:'extra',true) \gset
set local role authenticated;
set local request.jwt.claim.sub=:'owner';
do $$
declare
  req jsonb := current_setting('test.request')::jsonb;
  g uuid := (req->>'gardenId')::uuid;
  op uuid := gen_random_uuid();
  a uuid := (req#>>'{products,0,inventoryId}')::uuid;
  b uuid := current_setting('test.extra')::uuid;
  balance numeric;
begin
  select quantity into strict balance from public.fertilizer_inventory where id=a;
  assert balance>=1;
  req := req || jsonb_build_object('operationId',op,'products',jsonb_build_array(
    jsonb_build_object('movementId',op,'inventoryId',a,'unit','kg','quantity',1),
    jsonb_build_object('movementId',gen_random_uuid(),'inventoryId',b,'unit','kg','quantity',11)));
  begin
    perform public.register_notebook_fertilization(req);
    raise exception 'expected_insufficient_stock';
  exception when raise_exception then if sqlerrm<>'insufficient_stock' then raise; end if;
  end;
  assert (select quantity=balance from public.fertilizer_inventory where id=a);
  assert (select quantity=10 from public.fertilizer_inventory where id=b);
  assert not exists(select from public.notebook_fertilizer_movements where payload->>'reference'=op::text);
  assert not exists(select from public.fertilizer_application_logs where notebook_operation_id=op);
  perform public.register_notebook_fertilization(jsonb_set(req,'{products,1,quantity}','2'));
  assert (select quantity=balance-1 from public.fertilizer_inventory where id=a);
  assert (select quantity=8 from public.fertilizer_inventory where id=b);
  perform public.void_notebook_fertilization(g,op,'Prova doppio reintegro');
  perform public.void_notebook_fertilization(g,op,'Prova doppio reintegro');
  assert (select quantity=balance from public.fertilizer_inventory where id=a);
  assert (select quantity=10 from public.fertilizer_inventory where id=b);
  assert (select count(*)=2 and count(distinct inventory_id)=2 from public.notebook_fertilizer_movements
    where payload->>'reference'=op::text and payload->>'reason'='Carico');
end $$;
rollback;
