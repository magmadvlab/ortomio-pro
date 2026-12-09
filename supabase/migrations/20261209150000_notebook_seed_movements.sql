-- Predisposizione per il registro condiviso, attivato separatamente dal registro locale.
create table public.notebook_seed_movements (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  packet_id uuid not null,
  payload jsonb not null
);
create index notebook_seed_movements_garden on public.notebook_seed_movements(garden_id,id);
create unique index notebook_seed_movements_sowing on public.notebook_seed_movements
  (garden_id,packet_id,(payload#>>'{sowing,table}'),(payload#>>'{sowing,id}')) where payload ? 'sowing';
alter table public.notebook_seed_movements enable row level security;
create policy read_seed_movements on public.notebook_seed_movements for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
revoke all on public.notebook_seed_movements from public,anon,authenticated;
grant select on public.notebook_seed_movements to authenticated;

create function public.post_notebook_seeds(p_garden uuid,p_moves jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  m jsonb;
  prior jsonb;
  move_id uuid;
  target uuid;
  qty integer;
  d date;
  reason text;
  packet public.seed_inventory%rowtype;
  balance integer;
  source_id uuid;
  linked_packet uuid;
  accounted boolean;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'garden_unavailable'; end if;
  if jsonb_typeof(p_moves) is distinct from 'array' then raise exception 'invalid_movements'; end if;
  for m in select value from jsonb_array_elements(p_moves) loop
    move_id:=(m->>'id')::uuid; target:=(m->>'packetId')::uuid; d:=(m->>'date')::date;
    qty:=(m->>'quantity')::integer; reason:=m->>'reason'; accounted:=false;
    if move_id is null or target is null or d is null or d>(now() at time zone 'Europe/Rome')::date
      or to_char(d,'YYYY-MM-DD')<>m->>'date' or jsonb_typeof(m->'quantity') is distinct from 'number'
      or qty<0 or (qty=0 and reason<>'Conteggio') or coalesce(reason,'') not in ('Carico','Semina','Reso','Scarto','Conteggio')
      or ((reason='Semina')<>(m ? 'sowing')) or jsonb_typeof(m->'product') is distinct from 'string'
      or length(btrim(m->>'product')) not between 1 and 405 or jsonb_typeof(m->'note') is distinct from 'string' or length(m->>'note')>200
    then raise exception 'invalid_movement'; end if;
    select payload into prior from public.notebook_seed_movements where id=move_id and garden_id=p_garden;
    if found then
      if prior<>m then raise exception 'movement_conflict'; end if;
      continue;
    end if;
    if reason='Semina' then
      if jsonb_typeof(m#>'{sowing,accounted}') is distinct from 'boolean' then raise exception 'invalid_sowing'; end if;
      source_id:=(m#>>'{sowing,id}')::uuid;
      accounted:=(m#>>'{sowing,accounted}')::boolean;
      if m#>>'{sowing,table}'='garden_tasks' then
        select seed_packet_id into linked_packet from public.garden_tasks
          where id=source_id and garden_id=p_garden and completed and task_type='Sowing'
            and coalesce((actual_completed_date at time zone 'UTC')::date,date::date)=d for share;
      elsif m#>>'{sowing,table}'='planting_batches' then
        select seed_packet_id into linked_packet from public.planting_batches
          where id=source_id and garden_id=p_garden and sowing_date::date=d for share;
      else raise exception 'invalid_sowing'; end if;
      if not found or (linked_packet is not null and linked_packet<>target) then raise exception 'invalid_sowing'; end if;
    end if;
    if m ? 'newPacket' then
      if reason<>'Carico' or jsonb_typeof(m#>'{newPacket,expiryYear}') is distinct from 'number'
        or (m#>>'{newPacket,expiryYear}')::integer not between 1900 and 9999
        or jsonb_typeof(m#>'{newPacket,species}') is distinct from 'string' or length(btrim(m#>>'{newPacket,species}')) not between 1 and 200
        or jsonb_typeof(m#>'{newPacket,variety}') is distinct from 'string' or length(btrim(m#>>'{newPacket,variety}')) not between 1 and 200 then raise exception 'invalid_packet'; end if;
      insert into public.seed_inventory(id,user_id,garden_id,variety_id,variety_name,species_name,purchase_date,expiry_year,initial_quantity,current_quantity,quantity_remaining)
        values(target,auth.uid(),p_garden,m#>>'{newPacket,variety}',m#>>'{newPacket,variety}',m#>>'{newPacket,species}',d,(m#>>'{newPacket,expiryYear}')::integer,qty,qty,'High');
    else
      select * into packet from public.seed_inventory where id=target and garden_id=p_garden and user_id=auth.uid() for update;
      if not found or packet.purchase_date>d then raise exception 'invalid_packet'; end if;
      if not accounted then
        balance:=coalesce(packet.current_quantity,case when packet.quantity_remaining='Empty' then 0 end);
        if reason='Conteggio' and balance is null then balance:=qty;
        elsif reason='Conteggio' or balance is null then raise exception 'verify_balance';
        elsif reason='Carico' then balance:=balance+qty;
        else balance:=balance-qty; end if;
        if balance<0 then raise exception 'insufficient_stock'; end if;
        update public.seed_inventory set current_quantity=balance,
          quantity_remaining=case when balance=0 then 'Empty' when quantity_remaining='Empty' or quantity_remaining is null then 'Low' else quantity_remaining end,
          is_open=case when reason='Semina' then true else is_open end, updated_at=now() where id=target;
      end if;
    end if;
    insert into public.notebook_seed_movements(id,garden_id,packet_id,payload) values(move_id,p_garden,target,m);
  end loop;
end $$;
revoke all on function public.post_notebook_seeds(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.post_notebook_seeds(uuid,jsonb) to authenticated;
