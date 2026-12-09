-- Schema predisposto per il futuro trasferimento. I client locali non scrivono su queste tabelle.
create table public.notebook_monitoring_thresholds (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  parcel_id uuid references public.farm_parcels(id),
  valid_from date not null,
  revision bigint generated always as identity,
  crop text not null check (length(btrim(crop)) between 1 and 200),
  pest text not null check (length(btrim(pest)) between 1 and 200),
  method text not null check (method in ('trappola','visivo')),
  value numeric not null,
  source text not null check (length(btrim(source)) between 1 and 200),
  active boolean not null,
  check (value >= 0 and ((method='visivo' and value<=100) or
    (method='trappola' and value<=9007199254740991 and value=trunc(value)))),
  unique (garden_id,id)
);
create index notebook_monitoring_threshold_scope on public.notebook_monitoring_thresholds(garden_id,valid_from,revision);

create table public.notebook_monitoring_readings (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  parcel_id uuid references public.farm_parcels(id),
  observed_on date not null,
  crop text not null check (length(btrim(crop)) between 1 and 200),
  pest text not null check (length(btrim(pest)) between 1 and 200),
  method text not null check (method in ('trappola','visivo')),
  value numeric not null,
  trap_code text,
  lot_id uuid references public.notebook_material_lots(id),
  threshold_id uuid,
  foreign key (garden_id,threshold_id) references public.notebook_monitoring_thresholds(garden_id,id),
  check (value >= 0 and ((method='visivo' and value<=100 and trap_code is null and lot_id is null) or
    (method='trappola' and value<=9007199254740991 and value=trunc(value) and trap_code is not null and length(btrim(trap_code)) between 1 and 200)))
);
create index notebook_monitoring_readings_scope on public.notebook_monitoring_readings(garden_id,observed_on);
alter table public.notebook_monitoring_thresholds enable row level security;
alter table public.notebook_monitoring_readings enable row level security;
create policy read_monitoring_thresholds on public.notebook_monitoring_thresholds for select to authenticated
  using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy read_monitoring_readings on public.notebook_monitoring_readings for select to authenticated
  using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
revoke all on public.notebook_monitoring_thresholds,public.notebook_monitoring_readings from public,anon,authenticated;
grant select on public.notebook_monitoring_thresholds,public.notebook_monitoring_readings to authenticated;
