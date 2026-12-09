create table public.notebook_production_receipts (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  received_on date not null,
  supplier text not null check (length(btrim(supplier)) between 1 and 200),
  product text not null check (length(btrim(product)) between 1 and 200),
  variety text not null default '' check (length(variety) <= 200),
  lot_code text not null check (length(btrim(lot_code)) between 1 and 200),
  document text not null default '' check (length(document) <= 200),
  quantity numeric not null check (quantity > 0 and quantity < 'Infinity'::numeric),
  unit text not null check (length(btrim(unit)) between 1 and 25),
  intended_use text not null default '' check (length(intended_use) <= 200),
  notes text not null default '' check (length(notes) <= 4000),
  request jsonb not null
);

create index notebook_production_receipts_garden_date
  on public.notebook_production_receipts (garden_id, received_on desc, id);

alter table public.notebook_production_receipts enable row level security;
revoke all on public.notebook_production_receipts from public, anon, authenticated;
grant select on public.notebook_production_receipts to authenticated;

create policy production_receipt_read on public.notebook_production_receipts
  for select to authenticated using (
    exists (select from public.gardens g where g.id = garden_id and g.user_id = auth.uid())
  );

create function public.save_notebook_production_receipt(p_garden uuid, p_id uuid, p_input jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  receipt_date date := (p_input->>'date')::date;
  prior jsonb;
begin
  perform 1 from public.gardens g
    where g.id = p_garden and g.user_id = auth.uid() and g.archived_at is null
    for update;
  if not found then raise exception 'Orto non disponibile per la registrazione'; end if;

  select request into prior from public.notebook_production_receipts
    where garden_id = p_garden and id = p_id;
  if found then
    if prior is distinct from p_input then raise exception 'Identificativo partita già utilizzato'; end if;
    return p_id;
  end if;

  if receipt_date is null or receipt_date > (now() at time zone 'Europe/Rome')::date
    then raise exception 'Indica una data di ingresso valida'; end if;

  insert into public.notebook_production_receipts
    (id, garden_id, received_on, supplier, product, variety, lot_code, document, quantity, unit, intended_use, notes, request)
  values
    (p_id, p_garden, receipt_date, btrim(p_input->>'supplier'), btrim(p_input->>'product'),
     coalesce(btrim(p_input->>'variety'), ''), btrim(p_input->>'lot_code'), coalesce(btrim(p_input->>'document'), ''),
     (p_input->>'quantity')::numeric, btrim(p_input->>'unit'), coalesce(btrim(p_input->>'intended_use'), ''),
     coalesce(btrim(p_input->>'notes'), ''), p_input);
  return p_id;
end;
$$;

revoke all on function public.save_notebook_production_receipt(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_notebook_production_receipt(uuid, uuid, jsonb) to authenticated;
