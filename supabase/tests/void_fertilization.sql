-- Run with psql -v operation=UUID on an active fixture in an isolated test database.
\set ON_ERROR_STOP on
begin;
select id as op,garden_id as garden,user_id as owner from public.fertilizer_application_logs
where id=:'operation' and notebook_operation_id=id and voided_at is null \gset
create temporary table expected on commit drop as
select i.id, i.quantity+l.dosage as balance
from public.fertilizer_application_logs l
join public.notebook_fertilizer_movements m on m.id=l.id
join public.fertilizer_inventory i on i.id=m.inventory_id
where l.notebook_operation_id=:'op';
set local role authenticated;
set local request.jwt.claim.sub=:'owner';
select public.void_notebook_fertilization(:'garden',:'op','Prova di storno');
select public.void_notebook_fertilization(:'garden',:'op','Prova di storno');
select set_config('test.operation',:'op',true);
do $$
begin
  assert not exists (select from public.fertilizer_application_logs
    where notebook_operation_id=current_setting('test.operation')::uuid);
end $$;
reset role;
do $$
begin
  assert exists (select from expected);
  assert not exists (select from expected e left join public.fertilizer_inventory i using(id)
    where i.quantity is distinct from e.balance);
  assert (select count(*) from public.fertilizer_application_logs
    where notebook_operation_id=current_setting('test.operation')::uuid and voided_at is not null)
    = (select count(*) from expected);
end $$;
rollback;
