alter table public.notebook_settings add column stock_management_enabled boolean not null default true;

-- Serialize mode changes with stock writes, including the first settings row for a garden.
create function public.lock_notebook_stock_setting() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.stock_management_enabled=new.stock_management_enabled then return new; end if;
  perform 1 from public.gardens where id=new.garden_id for update;
  return new;
end $$;
revoke all on function public.lock_notebook_stock_setting() from public,anon,authenticated;
create trigger lock_notebook_stock_setting before insert or update of stock_management_enabled on public.notebook_settings
for each row execute function public.lock_notebook_stock_setting();

create function public.guard_notebook_stock_write() returns trigger
language plpgsql security definer set search_path='' as $$
declare source_garden uuid; target_garden uuid; g uuid;
begin
  if tg_table_name='notebook_material_exits' then
    if tg_op<>'INSERT' then select garden_id into source_garden from public.notebook_material_lots where id=old.lot_id; end if;
    if tg_op<>'DELETE' then select garden_id into target_garden from public.notebook_material_lots where id=new.lot_id; end if;
  else
    if tg_op<>'INSERT' then source_garden:=old.garden_id; end if;
    if tg_op<>'DELETE' then target_garden:=new.garden_id; end if;
  end if;
  for g in select id from public.gardens where id in (source_garden,target_garden) order by id for share loop
    if exists(select from public.notebook_settings where garden_id=g and not stock_management_enabled) then
      raise exception 'Gestione magazzino disattivata per questo orto';
    end if;
  end loop;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.guard_notebook_stock_write() from public,anon,authenticated;
do $$
declare tbl text;
begin
  foreach tbl in array array['phyto_inventory','fertilizer_inventory','notebook_stock_movements','notebook_fertilizer_movements',
    'notebook_material_lots','notebook_material_exits','notebook_seed_movements','notebook_seedling_movements','notebook_stock_activation'] loop
    execute format('create trigger guard_notebook_stock_write before insert or update or delete on public.%I for each row execute function public.guard_notebook_stock_write()',tbl);
  end loop;
end $$;
-- Allow unrelated agronomic annotations on seed packets and nursery batches.
create trigger guard_notebook_stock_write before insert or delete or update of garden_id,initial_quantity,current_quantity,quantity_remaining
on public.seed_inventory for each row execute function public.guard_notebook_stock_write();
create trigger guard_notebook_stock_write before insert or delete or update of garden_id,initial_quantity,current_quantity,quantity
on public.seedling_batches for each row execute function public.guard_notebook_stock_write();

-- Preserve the agronomic record when registration would normally consume inventory.
do $$
declare definition text; anchor text;
begin
  definition:=pg_get_functiondef('public.notebook_prepare_execution()'::regprocedure);
  anchor:='  select array_agg(id) into matches from public.phyto_inventory';
  if strpos(definition,anchor)=0 then raise exception 'unexpected_phyto_definition'; end if;
  execute replace(definition,anchor,$change$
  if exists(select from public.notebook_settings where garden_id=new.garden_id and not stock_management_enabled) then
    new.inventory_id:=null;
    new.register_warnings:=array_append(new.register_warnings,'Gestione magazzino disattivata alla registrazione. Nessuno scarico.');
    return new;
  end if;
$change$||anchor);

  definition:=pg_get_functiondef('public.register_notebook_fertilization_reconciled(jsonb,jsonb)'::regprocedure);
  anchor:='perform public.post_notebook_fertilizers_reconciled(garden,moves);';
  if strpos(definition,anchor)=0 then raise exception 'unexpected_fertilization_definition'; end if;
  execute replace(definition,anchor,$change$
    if exists(select from public.notebook_settings where garden_id=garden and not stock_management_enabled) then
      if exists(select from jsonb_array_elements(moves) m where jsonb_typeof(m->'quantity') is distinct from 'number'
        or (m->>'quantity')::numeric not between 0.01 and 99999999.99 or (m->>'quantity')::numeric<>round((m->>'quantity')::numeric,2)
        or coalesce(m->>'unit','') not in ('kg','g','L','ml')) then raise exception 'invalid_movement'; end if;
    else
      perform public.post_notebook_fertilizers_reconciled(garden,moves);
    end if;
$change$);
end $$;

create or replace function public.register_notebook_fertilization(p_input jsonb,p_labels jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g uuid:=(p_input->>'gardenId')::uuid;
begin
  perform 1 from public.gardens where id=g and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'garden_unavailable'; end if;
  if not exists(select from public.notebook_settings where garden_id=g and not stock_management_enabled) then
    perform public.require_notebook_stock(g,'fertilizzanti');
  elsif p_labels is not null then
    raise exception 'Riattiva il magazzino prima di recuperare una concimazione storica';
  end if;
  return public.register_notebook_fertilization_reconciled(p_input,p_labels);
end $$;

-- Recovery must replay the original stock movements together with the application.
do $$
declare definition text:=pg_get_functiondef('public.restore_notebook_stock(uuid,text,jsonb,jsonb)'::regprocedure);
  anchor text:='  case k';
begin
  if strpos(definition,anchor)=0 then raise exception 'unexpected_restore_definition'; end if;
  execute replace(definition,anchor,$change$
  if exists(select from public.notebook_settings where garden_id=g and not stock_management_enabled) then
    raise exception 'Riattiva il magazzino prima di recuperare i movimenti storici';
  end if;
$change$||anchor);
end $$;
