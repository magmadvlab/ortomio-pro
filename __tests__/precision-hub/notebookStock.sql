-- Eseguire sul database di collaudo con le migrazioni del Quaderno applicate.
begin;
do $$
declare
  owner_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); garden uuid:=gen_random_uuid();
  lot uuid:=gen_random_uuid(); request_id uuid:=gen_random_uuid();
  operator_id uuid:=gen_random_uuid(); equipment_id uuid:=gen_random_uuid();
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    select u,u::text||'@example.invalid','{"first_name":"Test","last_name":"Magazzino"}','{}'
    from unnest(array[owner_id,other_id]) as u;
  insert into public.gardens(id,name,user_id) values(garden,'Prova magazzino',owner_id);
  insert into public.farm_operators(id,user_id,name) values(operator_id,owner_id,'Operatore di prova');
  insert into public.farm_equipment(id,user_id,name,type) values(equipment_id,owner_id,'Mezzo di prova','Altro');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  insert into public.phyto_inventory(id,user_id,garden_id,product_name,lot_code,quantity,quantity_unit,purchase_date,receipt_ddt)
    values(lot,owner_id,garden,'Prodotto di prova','L1',5,'kg','2020-03-01','DDT-10');
  perform public.withdraw_notebook_stock(request_id,garden,lot,2,'2020-03-02','reso',null,operator_id,equipment_id);
  perform public.withdraw_notebook_stock(request_id,garden,lot,2,'2020-03-02','reso',null,operator_id,equipment_id);
  begin
    perform public.withdraw_notebook_stock(gen_random_uuid(),garden,lot,4,'2020-03-02','reso',null);
    raise exception 'atteso rifiuto per giacenza insufficiente';
  exception when others then if sqlerrm<>'insufficient_stock' then raise; end if; end;
  assert (select quantity=3 from public.phyto_inventory where id=lot);
  assert (select count(*)=2 from public.notebook_stock_movements where inventory_id=lot);
  assert exists(select from public.notebook_stock_movements where inventory_id=lot and quantity=5 and ddt='DDT-10');
  assert exists(select from public.notebook_stock_movements where id=request_id and operator_name='Operatore di prova' and equipment_name='Mezzo di prova');
  assert (select sum(delta)=5 from public.notebook_stock_detail(garden,'2020-03-01'));
  assert (select sum(delta)=3 and count(*)=2 from public.notebook_stock_detail(garden,'2020-03-02'));
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  assert not exists(select from public.notebook_stock_detail(garden,'2020-03-02'));
  assert not exists(select from public.notebook_stock_movements where inventory_id=lot);
  begin
    perform public.withdraw_notebook_stock(gen_random_uuid(),garden,lot,1,'2020-03-02','reso',null);
    raise exception 'atteso rifiuto per orto altrui';
  exception when others then if sqlerrm<>'garden_unavailable' then raise; end if; end;
end $$;
rollback;
