-- I lotti già presenti conservano il saldo corrente. La quantità iniziale storica è ignota.
alter table public.phyto_inventory
  add column if not exists receipt_supplier text,
  add column if not exists receipt_ddt text,
  add column if not exists receipt_invoice text;

create table public.notebook_stock_movements (
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  inventory_id uuid not null,
  product_name text not null,
  lot_code text,
  unit text not null,
  quantity numeric not null check (quantity > 0),
  operation_date date not null,
  reason text not null check (reason in ('carico','reso','smaltimento','altro')),
  supplier text,
  ddt text,
  invoice text,
  operator_id uuid,
  operator_name text,
  equipment_id uuid,
  equipment_name text,
  notes text
);
create index notebook_stock_by_garden_date on public.notebook_stock_movements(garden_id, operation_date, id);
alter table public.notebook_stock_movements enable row level security;
revoke all on public.notebook_stock_movements from public, anon, authenticated;
grant select on public.notebook_stock_movements to authenticated;
create policy read_own_movements on public.notebook_stock_movements for select to authenticated
using (user_id = auth.uid() and exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.record_notebook_stock_receipt() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.quantity > 0 and new.garden_id is not null then
    insert into public.notebook_stock_movements
      (garden_id,user_id,inventory_id,product_name,lot_code,unit,quantity,operation_date,reason,supplier,ddt,invoice,notes)
    values (new.garden_id,new.user_id,new.id,new.product_name,new.lot_code,new.quantity_unit,new.quantity,
      coalesce(new.purchase_date,(now() at time zone 'Europe/Rome')::date),'carico',new.receipt_supplier,new.receipt_ddt,new.receipt_invoice,new.notes);
  end if;
  return new;
end $$;
revoke all on function public.record_notebook_stock_receipt() from public, anon, authenticated;
create trigger notebook_stock_receipt after insert on public.phyto_inventory
for each row execute function public.record_notebook_stock_receipt();

create function public.withdraw_notebook_stock(p_id uuid,p_garden uuid,p_lot uuid,p_quantity numeric,p_date date,p_reason text,p_notes text,
  p_operator uuid default null,p_equipment uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  operator_label text;
  equipment_label text;
  stock public.phyto_inventory%rowtype;
  prev public.notebook_stock_movements%rowtype;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for share;
  if not found then raise exception 'garden_unavailable'; end if;
  if p_id is null or p_quantity is null or p_quantity <= 0 or p_quantity::text in ('NaN','Infinity')
    or p_reason is null or p_reason not in ('reso','smaltimento','altro') or p_date is null
    or p_date > (now() at time zone 'Europe/Rome')::date then raise exception 'invalid_withdrawal'; end if;
  select * into stock from public.phyto_inventory where id=p_lot and garden_id=p_garden and user_id=auth.uid() for update;
  if not found then raise exception 'lot_unavailable'; end if;
  select * into prev from public.notebook_stock_movements where id=p_id;
  if found then
    if (prev.garden_id,prev.user_id,prev.inventory_id,prev.quantity,prev.operation_date,prev.reason,prev.notes,prev.operator_id,prev.equipment_id)
       is distinct from (p_garden,auth.uid(),p_lot,p_quantity,p_date,p_reason,p_notes,p_operator,p_equipment) then raise exception 'movement_conflict'; end if;
    return;
  end if;
  if stock.quantity < p_quantity then raise exception 'insufficient_stock'; end if;
  if p_date < stock.purchase_date then raise exception 'before_purchase'; end if;
  if p_operator is not null then
    select name into operator_label from public.farm_operators where id=p_operator and user_id=auth.uid();
    if not found then raise exception 'operator_unavailable'; end if;
  end if;
  if p_equipment is not null then
    select name into equipment_label from public.farm_equipment where id=p_equipment and user_id=auth.uid();
    if not found then raise exception 'equipment_unavailable'; end if;
  end if;
  insert into public.notebook_stock_movements(id,garden_id,user_id,inventory_id,product_name,lot_code,unit,quantity,operation_date,reason,notes,operator_id,operator_name,equipment_id,equipment_name)
  values(p_id,p_garden,auth.uid(),stock.id,stock.product_name,stock.lot_code,stock.quantity_unit,p_quantity,p_date,p_reason,p_notes,p_operator,operator_label,p_equipment,equipment_label);
  update public.phyto_inventory set quantity=quantity-p_quantity, updated_at=now() where id=stock.id;
end $$;
revoke all on function public.withdraw_notebook_stock(uuid,uuid,uuid,numeric,date,text,text,uuid,uuid) from public, anon;
grant execute on function public.withdraw_notebook_stock(uuid,uuid,uuid,numeric,date,text,text,uuid,uuid) to authenticated;
