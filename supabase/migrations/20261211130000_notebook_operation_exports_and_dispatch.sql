-- Keep operations in the very same MVCC snapshot as private exports and ZIP.
alter function public.notebook_snapshot(uuid,uuid,boolean) rename to notebook_snapshot_before_operations;
revoke all on function public.notebook_snapshot_before_operations(uuid,uuid,boolean) from public,anon,authenticated,service_role;
create function public.notebook_snapshot(p_garden uuid,p_owner uuid,p_phyto boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb;
begin
  base:=public.notebook_snapshot_before_operations(p_garden,p_owner,p_phyto);
  if p_phyto then return base; end if;
  return base || jsonb_build_object('notebook_operation_records',(select coalesce(jsonb_agg(to_jsonb(o) order by o.occurred_on,o.id),'[]')
    from public.notebook_operation_records o where o.garden_id=p_garden and o.operation<>'Calcola botte'));
end $$;
revoke all on function public.notebook_snapshot(uuid,uuid,boolean) from public,anon;
grant execute on function public.notebook_snapshot(uuid,uuid,boolean) to authenticated,service_role;

create function public.notebook_harvest_complete(d jsonb) returns boolean language sql immutable set search_path='' as $$
  select coalesce(jsonb_typeof(d->'product')='string' and length(trim(d->>'product')) between 1 and 200
    and jsonb_typeof(d->'unit')='string' and length(trim(d->>'unit')) between 1 and 25
    and case when jsonb_typeof(d->'quantity')='number' then (d->>'quantity')::numeric>0 else false end,false)
$$;
-- NOT VALID preserves incomplete historical harvests for explicit completion.
alter table public.notebook_operation_records add constraint notebook_new_harvest_lot
  check(operation<>'Raccolte' or public.notebook_harvest_complete(details)) not valid;

create function public.complete_notebook_harvest(p_garden uuid,p_id uuid,p_product text,p_quantity numeric,p_unit text)
returns void language plpgsql security definer set search_path='' as $$
declare old_details jsonb; lot jsonb:=jsonb_build_object('product',trim(p_product),'quantity',p_quantity,'unit',trim(p_unit));
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found or not public.notebook_harvest_complete(lot) then raise exception 'Verifica orto, prodotto, quantità e unità'; end if;
  select details into strict old_details from public.notebook_operation_records
    where garden_id=p_garden and id=p_id and operation='Raccolte' for update;
  if old_details @> lot then return; end if;
  if public.notebook_harvest_complete(old_details) then raise exception 'Lotto già completato'; end if;
  if exists(select from jsonb_each(lot) entry where jsonb_typeof(old_details->entry.key)=jsonb_typeof(entry.value)
    and (case when entry.key='quantity' then case when jsonb_typeof(old_details->'quantity')='number' then (old_details->>'quantity')::numeric>0 else false end else trim(old_details->>entry.key)<>'' end)
    and old_details->entry.key<>entry.value) then raise exception 'Conserva i dati già registrati per il lotto'; end if;
  update public.notebook_operation_records set details=old_details||lot where garden_id=p_garden and id=p_id;
end $$;
revoke all on function public.complete_notebook_harvest(uuid,uuid,text,numeric,text) from public,anon;
grant execute on function public.complete_notebook_harvest(uuid,uuid,text,numeric,text) to authenticated;

create view public.notebook_dispatch_sources with (security_invoker=true) as
 select h.id::text as id,h.garden_id,h.harvest_date,h.plant_name,h.variety,h.quantity,h.unit,h.field_row_id,h.zone_id,null::uuid[] parcel_ids
 from public.harvest_logs h
 union all
 select 'op:'||o.id,o.garden_id,o.occurred_on,o.details->>'product',o.details->>'variety',
   case when public.notebook_harvest_complete(o.details) then (o.details->>'quantity')::numeric end,o.details->>'unit',null,null,o.parcel_ids
 from public.notebook_operation_records o where o.operation='Raccolte' and public.notebook_harvest_complete(o.details);
revoke all on public.notebook_dispatch_sources from public,anon,authenticated;
grant select on public.notebook_dispatch_sources to authenticated;

alter table public.notebook_production_dispatch_lines drop constraint notebook_production_dispatch_lines_pkey,
  alter column harvest_id drop not null,
  add column operation_id uuid references public.notebook_operation_records(id),
  add check(num_nonnulls(harvest_id,operation_id)=1),
  add column source_key text generated always as (coalesce(harvest_id::text,'op:'||operation_id::text)) stored,
  add primary key(dispatch_id,source_key);
create index notebook_dispatch_operation on public.notebook_production_dispatch_lines(garden_id,operation_id) where operation_id is not null;

create or replace function public.save_notebook_production_dispatch(p_garden uuid,p_id uuid,p_input jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  dispatch_date date := (p_input->>'date')::date;
  next_number integer;
  prior public.notebook_production_dispatches%rowtype;
  source public.notebook_dispatch_sources%rowtype;
  item jsonb;
  used numeric;
  amount numeric;
  plot_ids uuid[];
  plot_names text[];
begin
  perform 1 from public.gardens g where g.id=p_garden and g.user_id=auth.uid() and g.archived_at is null for update;
  if not found then raise exception 'Orto non disponibile per la registrazione'; end if;
  select * into prior from public.notebook_production_dispatches where garden_id=p_garden and id=p_id;
  if found then
    if prior.request is distinct from p_input then raise exception 'Identificativo partita già utilizzato'; end if;
    return prior.ddt_number;
  end if;
  if dispatch_date is null or dispatch_date>(now() at time zone 'Europe/Rome')::date
    or jsonb_typeof(p_input->'lines') is distinct from 'array'
    or jsonb_array_length(p_input->'lines') not between 1 and 100
  then raise exception 'Indica una data valida e almeno una raccolta'; end if;
  select coalesce(max(ddt_number),0)+1 into next_number
    from public.notebook_production_dispatches where garden_id=p_garden and ddt_year=extract(year from dispatch_date);
  insert into public.notebook_production_dispatches(id,garden_id,dispatched_on,ddt_number,other_document,destination,qualification,notes,share_notes,request)
    values(p_id,p_garden,dispatch_date,next_number,coalesce(p_input->>'otherDocument',''),btrim(p_input->>'destination'),
      btrim(p_input->>'qualification'),coalesce(p_input->>'notes',''),coalesce((p_input->>'shareNotes')::boolean,false),p_input);
  for item in select value from jsonb_array_elements(p_input->'lines') loop
    if left(item->>'harvestId',3)='op:' then
      perform 1 from public.notebook_operation_records where id=substr(item->>'harvestId',4)::uuid and garden_id=p_garden for share;
    else
      perform 1 from public.harvest_logs where id=(item->>'harvestId')::uuid and garden_id=p_garden for update;
    end if;
    select * into source from public.notebook_dispatch_sources h where h.id=item->>'harvestId' and h.garden_id=p_garden;
    if not found or source.harvest_date>dispatch_date then raise exception 'Raccolta di origine non disponibile alla data del DDT'; end if;
    select coalesce(sum(quantity),0) into used from public.notebook_production_dispatch_lines
      where garden_id=p_garden and source_key=source.id;
    amount := (item->>'quantity')::numeric;
    if amount is null or amount<=0 or amount>source.quantity-used or amount>='Infinity'::numeric
    then raise exception 'Quantità superiore alla disponibilità della raccolta oppure non valida'; end if;
    select coalesce(array_agg(p.id order by p.id),'{}'),coalesce(array_agg(p.name order by p.id),'{}')
      into plot_ids,plot_names from public.farm_parcels p where p.garden_id=p_garden
      and (p.id=any(source.parcel_ids) or p.field_row_id=source.field_row_id or (source.field_row_id is null and p.zone_id=source.zone_id));
    insert into public.notebook_production_dispatch_lines(garden_id,dispatch_id,harvest_id,operation_id,product,variety,harvest_on,unit,quantity,packages,intended_use,parcel_ids,parcel_names)
      values(p_garden,p_id,case when source.parcel_ids is null then source.id::uuid end,
        case when source.parcel_ids is not null then substr(source.id,4)::uuid end,source.plant_name,source.variety,source.harvest_date,source.unit,amount,
        nullif(item->>'packages','')::int,coalesce(item->>'intendedUse',''),plot_ids,plot_names);
  end loop;
  return next_number;
end;
$$;
revoke all on function public.save_notebook_production_dispatch(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_notebook_production_dispatch(uuid,uuid,jsonb) to authenticated;
