create function public.notebook_stock_as_of(p_garden uuid,p_date date)
returns table (
  id uuid, product_name text, lot_code text, active_ingredient text, storage_location text,
  unit text, balance numeric, history_complete boolean
)
language sql stable security definer set search_path='' as $$
  with owned as (
    select g.id from public.gardens g
    where g.id=p_garden and g.user_id=auth.uid()
      and p_date<=(now() at time zone 'Europe/Rome')::date
  ), ledger as (
    select m.inventory_id, m.operation_date as day, m.unit,
      case when m.reason='carico' then m.quantity else -m.quantity end as delta,
      m.reason='carico' as receipt
    from public.notebook_stock_movements m join owned g on g.id=m.garden_id
    where m.user_id=auth.uid()
    union all
    select t.inventory_id,t.treatment_date::date,t.inventory_unit,-t.inventory_used,false
    from public.treatment_register t join owned g on g.id=t.garden_id
    where t.user_id=auth.uid() and t.inventory_id is not null and t.inventory_used>0
    -- Anche un trattamento annullato può aver prodotto uno scarico fisico già eseguito.
  ), balances as (
    select i.id,i.product_name::text,i.lot_code::text,i.active_ingredient::text,i.storage_location::text,
      i.quantity_unit::text as unit,i.quantity,
      min(l.day) filter(where l.receipt) as first_receipt,
      coalesce(sum(l.delta) filter(where l.day<=p_date),0) as as_of,
      coalesce(bool_and(l.unit is not distinct from i.quantity_unit),true)
        and abs(coalesce(sum(l.delta),0)-i.quantity)<0.00000001
        and coalesce(bool_or(l.receipt),false) as complete,
      i.purchase_date
    from public.phyto_inventory i join owned g on g.id=i.garden_id
    left join ledger l on l.inventory_id=i.id
    where i.user_id=auth.uid()
    group by i.id
  )
  select b.id,b.product_name,b.lot_code,b.active_ingredient,b.storage_location,b.unit,
    case when b.complete and b.as_of>=0 then b.as_of end,
    b.complete and b.as_of>=0
  from balances b
  where coalesce(b.first_receipt,b.purchase_date,'-infinity'::date)<=p_date
  order by b.product_name,b.id
$$;
revoke all on function public.notebook_stock_as_of(uuid,date) from public,anon,authenticated;
grant execute on function public.notebook_stock_as_of(uuid,date) to authenticated;
