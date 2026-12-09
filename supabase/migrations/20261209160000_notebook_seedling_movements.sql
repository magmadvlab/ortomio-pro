-- Predisposizione per il registro condiviso, attivato separatamente dal registro locale.
create table public.notebook_seedling_movements (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  batch_id uuid not null,
  payload jsonb not null
);
create index notebook_seedling_movements_garden on public.notebook_seedling_movements(garden_id,id);
create unique index notebook_seedling_movements_transplant on public.notebook_seedling_movements
  (garden_id,batch_id,(payload#>>'{transplant,table}'),(payload#>>'{transplant,id}')) where payload ? 'transplant';
alter table public.notebook_seedling_movements enable row level security;
create policy read_seedling_movements on public.notebook_seedling_movements for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
revoke all on public.notebook_seedling_movements from public,anon,authenticated;
grant select on public.notebook_seedling_movements to authenticated;

create function public.post_notebook_seedlings(p_garden uuid,p_moves jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  m jsonb;
  prior jsonb;
  move_id uuid;
  target uuid;
  qty integer;
  d date;
  reason text;
  batch public.seedling_batches%rowtype;
  balance integer;
  source_id uuid;
  linked_batch uuid;
  recorded_count integer;
  allocated bigint;
  accounted boolean;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'garden_unavailable'; end if;
  if jsonb_typeof(p_moves) is distinct from 'array' then raise exception 'invalid_movements'; end if;
  for m in select value from jsonb_array_elements(p_moves) loop
    move_id:=(m->>'id')::uuid; target:=(m->>'batchId')::uuid; d:=(m->>'date')::date;
    qty:=(m->>'quantity')::integer; reason:=m->>'reason'; accounted:=false;
    if move_id is null or target is null or d is null or d>(now() at time zone 'Europe/Rome')::date
      or to_char(d,'YYYY-MM-DD')<>m->>'date' or jsonb_typeof(m->'quantity') is distinct from 'number'
      or qty<1 or coalesce(reason,'') not in ('Carico','Trapianto','Reso','Scarto')
      or ((reason='Trapianto')<>(m ? 'transplant')) or jsonb_typeof(m->'product') is distinct from 'string'
      or length(btrim(m->>'product')) not between 1 and 405 or jsonb_typeof(m->'note') is distinct from 'string' or length(m->>'note')>200
    then raise exception 'invalid_movement'; end if;
    select payload into prior from public.notebook_seedling_movements where id=move_id and garden_id=p_garden;
    if found then
      if prior<>m then raise exception 'movement_conflict'; end if;
      continue;
    end if;
    if reason='Trapianto' then
      if jsonb_typeof(m#>'{transplant,accounted}') is distinct from 'boolean' then raise exception 'invalid_transplant'; end if;
      recorded_count:=null;
      source_id:=(m#>>'{transplant,id}')::uuid;
      accounted:=(m#>>'{transplant,accounted}')::boolean;
      if m#>>'{transplant,table}'='garden_tasks' then
        select seedling_batch_id into linked_batch from public.garden_tasks
          where id=source_id and garden_id=p_garden and completed and task_type='Transplant'
            and coalesce((actual_completed_date at time zone 'UTC')::date,date::date)=d for share;
      elsif m#>>'{transplant,table}'='planting_batches' then
        select seedling_batch_id,plants_count into linked_batch,recorded_count from public.planting_batches
          where id=source_id and garden_id=p_garden and transplanting_date::date=d for share;
      else raise exception 'invalid_transplant'; end if;
      if not found or (linked_batch is not null and linked_batch<>target) then raise exception 'invalid_transplant'; end if;
      if recorded_count is not null then
        select coalesce(sum((payload->>'quantity')::integer),0) into allocated
          from public.notebook_seedling_movements where garden_id=p_garden
          and payload#>>'{transplant,table}'=m#>>'{transplant,table}' and payload#>>'{transplant,id}'=m#>>'{transplant,id}';
        if qty+allocated>recorded_count then raise exception 'transplant_quantity_exceeded'; end if;
      end if;
    end if;
    if m ? 'newBatch' then
      if reason<>'Carico' or coalesce(m#>>'{newBatch,source}','') not in ('home','nursery')
        or coalesce(m#>>'{newBatch,location}','') not in ('Indoor','Greenhouse','ColdFrame')
        or jsonb_typeof(m#>'{newBatch,species}') is distinct from 'string' or length(btrim(m#>>'{newBatch,species}')) not between 1 and 200
        or jsonb_typeof(m#>'{newBatch,variety}') is distinct from 'string' or length(m#>>'{newBatch,variety}')>200
        or jsonb_typeof(m#>'{newBatch,nurseryName}') is distinct from 'string' or length(m#>>'{newBatch,nurseryName}')>200
      then raise exception 'invalid_batch'; end if;
      insert into public.seedling_batches(id,garden_id,plant_name,variety,sowing_date,quantity,initial_quantity,current_quantity,
        location,source,purchase_date,nursery_name,phase)
        values(target,p_garden,m#>>'{newBatch,species}',nullif(m#>>'{newBatch,variety}',''),d,qty,qty,qty,
          m#>>'{newBatch,location}',m#>>'{newBatch,source}',case when m#>>'{newBatch,source}'='nursery' then d end,
          nullif(m#>>'{newBatch,nurseryName}',''),case when m#>>'{newBatch,source}'='nursery' then 'ReadyToTransplant' else 'Sowing' end);
    else
      select * into batch from public.seedling_batches where id=target and garden_id=p_garden for update;
      if not found or batch.sowing_date>d then raise exception 'invalid_batch'; end if;
      if not accounted then
        balance:=coalesce(batch.current_quantity,batch.initial_quantity,batch.quantity);
        if reason='Carico' then
          update public.seedling_batches set current_quantity=balance+qty,initial_quantity=coalesce(initial_quantity,quantity)+qty,
            quantity=quantity+qty,updated_at=now() where id=target;
        else
          if balance<qty then raise exception 'insufficient_stock'; end if;
          update public.seedling_batches set current_quantity=balance-qty,updated_at=now() where id=target;
        end if;
      end if;
    end if;
    insert into public.notebook_seedling_movements(id,garden_id,batch_id,payload) values(move_id,p_garden,target,m);
  end loop;
end $$;
revoke all on function public.post_notebook_seedlings(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.post_notebook_seedlings(uuid,jsonb) to authenticated;
