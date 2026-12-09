-- Registro dei movimenti. I saldi rimangono in fertilizer_inventory.
create table public.notebook_fertilizer_movements (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  inventory_id uuid not null,
  payload jsonb not null
);
create index notebook_fertilizer_movements_garden on public.notebook_fertilizer_movements(garden_id,id);
alter table public.notebook_fertilizer_movements enable row level security;
create policy read_fertilizer_movements on public.notebook_fertilizer_movements for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
revoke all on public.notebook_fertilizer_movements from public,anon,authenticated;
grant select on public.notebook_fertilizer_movements to authenticated;

create function public.post_notebook_fertilizers(p_garden uuid, p_moves jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  m jsonb;
  item public.fertilizer_inventory%rowtype;
  prior jsonb;
  movement_id uuid;
  target_item uuid;
  amount numeric;
  movement_date date;
  today date := (now() at time zone 'Europe/Rome')::date;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'garden_unavailable'; end if;
  if jsonb_typeof(p_moves) is distinct from 'array' then raise exception 'invalid_movements'; end if;
  for m in select value from jsonb_array_elements(p_moves) loop
    movement_id := (m->>'id')::uuid;
    target_item := (m->>'inventoryId')::uuid;
    amount := (m->>'quantity')::numeric;
    movement_date := (m->>'date')::date;
    if movement_id is null or target_item is null or amount is null or jsonb_typeof(m->'quantity') <> 'number'
      or amount <= 0 or amount > 99999999.99 or amount <> round(amount,2)
      or jsonb_typeof(m->'product') is distinct from 'string'
      or movement_date is null or movement_date > today or m->>'date' <> to_char(movement_date,'YYYY-MM-DD')
      or coalesce(m->>'reason','') not in ('Carico','Impiego','Reso','Smaltimento')
      or coalesce(m->>'unit','') not in ('kg','g','L','ml')
      or length(btrim(coalesce(m->>'product',''))) not between 1 and 200
      or jsonb_typeof(m->'notes') is distinct from 'string' or length(m->>'notes')>200
      or jsonb_typeof(m->'reference') is distinct from 'string' or length(m->>'reference')>200
    then raise exception 'invalid_movement'; end if;
    select payload into prior from public.notebook_fertilizer_movements where id=movement_id and garden_id=p_garden;
    if found then
      if prior <> m then raise exception 'movement_conflict'; end if;
      continue;
    end if;
    if m ? 'newProduct' then
      if m->>'reason' <> 'Carico' or coalesce(m#>>'{newProduct,type}','') not in ('organic','chemical','mineral','mixed')
        or jsonb_typeof(m#>'{newProduct,sector}') is distinct from 'string' or length(m#>>'{newProduct,sector}')>200
        or jsonb_typeof(m#>'{newProduct,expiry}') is distinct from 'string'
        or (m#>>'{newProduct,expiry}' <> '' and m#>>'{newProduct,expiry}' <> to_char(nullif(m#>>'{newProduct,expiry}','')::date,'YYYY-MM-DD'))
        then raise exception 'invalid_receipt'; end if;
      insert into public.fertilizer_inventory(id,user_id,garden_id,product_id,fertilizer_name,fertilizer_type,quantity_unit,quantity,purchase_date,expiry_date,storage_location)
        values(target_item,auth.uid(),p_garden,target_item::text,m->>'product',m#>>'{newProduct,type}',m->>'unit',amount,movement_date,
          nullif(m#>>'{newProduct,expiry}','')::date,nullif(m#>>'{newProduct,sector}',''));
    else
      select * into item from public.fertilizer_inventory f where f.id=target_item and f.garden_id=p_garden and f.user_id=auth.uid() for update;
      if not found or item.quantity_unit <> m->>'unit' or movement_date < item.purchase_date then raise exception 'inventory_changed'; end if;
      if m->>'reason' <> 'Carico' then amount := -amount; end if;
      if item.quantity + amount < 0 then raise exception 'insufficient_stock'; end if;
      update public.fertilizer_inventory set quantity=quantity+amount, updated_at=now() where id=item.id;
    end if;
    insert into public.notebook_fertilizer_movements(id,garden_id,inventory_id,payload) values(movement_id,p_garden,target_item,m);
  end loop;
end $$;
revoke all on function public.post_notebook_fertilizers(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.post_notebook_fertilizers(uuid,jsonb) to authenticated;
