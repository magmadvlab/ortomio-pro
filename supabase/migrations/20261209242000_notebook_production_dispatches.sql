create table public.notebook_production_dispatches (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  dispatched_on date not null,
  ddt_year integer generated always as (extract(year from dispatched_on)::int) stored,
  ddt_number integer not null check (ddt_number>0),
  other_document text not null check (length(other_document)<=200),
  destination text not null check (length(btrim(destination)) between 1 and 200),
  qualification text not null check (length(btrim(qualification)) between 1 and 200),
  notes text not null check (length(notes)<=4000),
  share_notes boolean not null default false,
  request jsonb not null,
  created_at timestamptz not null default now(),
  unique(garden_id,id),
  unique(garden_id,ddt_year,ddt_number)
);

create table public.notebook_production_dispatch_lines (
  garden_id uuid not null,
  dispatch_id uuid not null,
  harvest_id uuid not null references public.harvest_logs(id),
  product text not null,
  variety text,
  harvest_on date not null,
  unit text not null,
  quantity numeric not null check (quantity>0 and quantity<'Infinity'::numeric),
  packages integer check (packages>0),
  intended_use text not null check (length(intended_use)<=200),
  parcel_ids uuid[] not null,
  parcel_names text[] not null,
  primary key(dispatch_id,harvest_id),
  foreign key(garden_id,dispatch_id) references public.notebook_production_dispatches(garden_id,id) on delete cascade
);
create index notebook_dispatch_lines_harvest on public.notebook_production_dispatch_lines(garden_id,harvest_id);
alter table public.notebook_production_dispatches enable row level security;
alter table public.notebook_production_dispatch_lines enable row level security;
revoke all on public.notebook_production_dispatches,public.notebook_production_dispatch_lines from public,anon,authenticated;
grant select on public.notebook_production_dispatches,public.notebook_production_dispatch_lines to authenticated;
create policy production_dispatch_read on public.notebook_production_dispatches for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy production_dispatch_line_read on public.notebook_production_dispatch_lines for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.save_notebook_production_dispatch(p_garden uuid,p_id uuid,p_input jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  dispatch_date date := (p_input->>'date')::date;
  next_number integer;
  prior public.notebook_production_dispatches%rowtype;
  source public.harvest_logs%rowtype;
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
    select * into source from public.harvest_logs h where h.id=(item->>'harvestId')::uuid and h.garden_id=p_garden for update;
    if not found or source.harvest_date>dispatch_date then raise exception 'Raccolta di origine non disponibile alla data del DDT'; end if;
    select coalesce(sum(quantity),0) into used from public.notebook_production_dispatch_lines
      where garden_id=p_garden and harvest_id=source.id;
    amount := (item->>'quantity')::numeric;
    if amount is null or amount<=0 or amount>source.quantity-used or amount>='Infinity'::numeric
    then raise exception 'Quantità superiore alla disponibilità della raccolta oppure non valida'; end if;
    select coalesce(array_agg(p.id order by p.id),'{}'),coalesce(array_agg(p.name order by p.id),'{}')
      into plot_ids,plot_names from public.farm_parcels p where p.garden_id=p_garden
      and (p.field_row_id=source.field_row_id or (source.field_row_id is null and p.zone_id=source.zone_id));
    insert into public.notebook_production_dispatch_lines(garden_id,dispatch_id,harvest_id,product,variety,harvest_on,unit,quantity,packages,intended_use,parcel_ids,parcel_names)
      values(p_garden,p_id,source.id,source.plant_name,source.variety,source.harvest_date,source.unit,amount,
        nullif(item->>'packages','')::int,coalesce(item->>'intendedUse',''),plot_ids,plot_names);
  end loop;
  return next_number;
end;
$$;
revoke all on function public.save_notebook_production_dispatch(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_notebook_production_dispatch(uuid,uuid,jsonb) to authenticated;
