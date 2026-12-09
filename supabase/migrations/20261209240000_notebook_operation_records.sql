create table public.notebook_operation_records (
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  operation text not null check (operation in (
    'Trattamenti corroboranti','Distribuzione sostanze di base','Confusione sessuale / Disorientamento',
    'Concia sementi','Disinfestazione magazzini derrate','Trattamenti su Derrata','Lancio ausiliari','Semine','Trapianti',
    'Sovesci / consociazioni / trasemine','Irrigazioni','Lavorazioni','Raccolte','Smaltimento rifiuti','Calcola botte')),
  occurred_on date not null,
  created_at timestamptz not null default now(),
  parcel_ids uuid[] not null default '{}',
  operator_ids uuid[] not null default '{}',
  equipment_ids uuid[] not null default '{}',
  details jsonb not null check (jsonb_typeof(details)='object' and octet_length(details::text)<=20000),
  notes text not null default '' check (length(notes)<=4000),
  check (operation not in ('Trattamenti corroboranti','Distribuzione sostanze di base','Confusione sessuale / Disorientamento',
    'Lancio ausiliari','Semine','Trapianti','Sovesci / consociazioni / trasemine','Irrigazioni','Lavorazioni','Raccolte')
    or cardinality(parcel_ids)>0)
);
create index notebook_operation_records_filter on public.notebook_operation_records(garden_id,operation,occurred_on,id);
alter table public.notebook_operation_records enable row level security;
revoke all on public.notebook_operation_records from public,anon,authenticated;
grant select on public.notebook_operation_records to authenticated;
grant insert (id,garden_id,operation,occurred_on,parcel_ids,operator_ids,equipment_ids,details,notes)
  on public.notebook_operation_records to authenticated;
create policy operation_records_read on public.notebook_operation_records for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy operation_records_insert on public.notebook_operation_records for insert to authenticated
  with check (
    occurred_on <= (now() at time zone 'Europe/Rome')::date
    and exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid() and g.archived_at is null)
    and not exists(select from unnest(parcel_ids) ref(id) where not exists(
      select from public.farm_parcels p where p.id=ref.id and p.garden_id=notebook_operation_records.garden_id))
    and not exists(select from unnest(operator_ids) ref(id) where not exists(
      select from public.farm_operators o where o.id=ref.id and o.user_id=auth.uid()))
    and not exists(select from unnest(equipment_ids) ref(id) where not exists(
      select from public.farm_equipment e where e.id=ref.id and e.user_id=auth.uid()))
    and not exists(select from unnest(parcel_ids) ref(id)
      where exists(select from public.notebook_production_cycles c
        where c.garden_id=notebook_operation_records.garden_id and c.parcel_id=ref.id)
      and not exists(select from public.notebook_production_cycles c
        where c.garden_id=notebook_operation_records.garden_id and c.parcel_id=ref.id
        and occurred_on between (c.fields->>'start')::date and (c.fields->>'end')::date))
  );

-- Match the required fields for each operation even when the caller uses the API directly.
alter table public.notebook_operation_records add constraint operation_details_required check (
  case operation
    when 'Trattamenti corroboranti' then details ?& array['product','localized']
    when 'Distribuzione sostanze di base' then details ?& array['product','localized']
    when 'Concia sementi' then details ?& array['seed','product']
    when 'Trattamenti su Derrata' then details ?& array['product','method','lot']
    when 'Semine' then details ?& array['seed','seedLot','amount','amountUnit']
    when 'Sovesci / consociazioni / trasemine' then details ?& array['seed','seedLot']
    when 'Trapianti' then details ? 'seedling'
    when 'Irrigazioni' then details ?& array['method','localized','waterRate','waterTotal']
      and (details->>'localized' <> 'true' or details ?& array['until','frequency'])
    when 'Lavorazioni' then details ? 'method'
    when 'Raccolte' then details ?& array['method','workers']
    when 'Smaltimento rifiuti' then details ?& array['method','amount','amountUnit','waste']
    when 'Calcola botte' then details ?& array['area','width','capacity','nozzles','flow','speed','waterLitres','tanks','minutes']
    else details ? 'product'
  end
);
