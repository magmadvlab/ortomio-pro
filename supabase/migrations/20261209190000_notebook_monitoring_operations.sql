-- Predisposizione per importazioni future con verifica di orto, cronologia e anagrafiche.
create table public.notebook_monitoring_areas (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  valid_from date not null,
  name text not null, crop text not null, pests text[] not null check (cardinality(pests)>0),
  unique (garden_id,id)
);
create table public.notebook_monitoring_area_parcels (
  garden_id uuid not null,
  area_id uuid not null,
  parcel_id uuid not null references public.farm_parcels(id),
  primary key (area_id,parcel_id),
  foreign key (garden_id,area_id) references public.notebook_monitoring_areas(garden_id,id) on delete cascade
);
alter table public.notebook_monitoring_thresholds add column area_id uuid,
  add foreign key (garden_id,area_id) references public.notebook_monitoring_areas(garden_id,id),
  add check (area_id is null or parcel_id is null);

create table public.notebook_trap_installations (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  parcel_id uuid not null references public.farm_parcels(id),
  installed_on date not null, code text not null, crop text not null, pest text not null,
  lot_id uuid references public.notebook_material_lots(id),
  variety text, cultivation text, cultivation_start date, cultivation_end date,
  check (cultivation_start<=installed_on and cultivation_end>=installed_on),
  unique (garden_id,id)
);
create table public.notebook_trap_events (
  id uuid primary key,
  garden_id uuid not null, installation_id uuid not null,
  occurred_on date not null,
  action text not null check (action in ('rimozione','sostituzione_erogatore')),
  foreign key (garden_id,installation_id) references public.notebook_trap_installations(garden_id,id) on delete cascade
);
create unique index notebook_trap_single_removal on public.notebook_trap_events(installation_id) where action='rimozione';
alter table public.notebook_monitoring_readings add column installation_id uuid,
  add foreign key (garden_id,installation_id) references public.notebook_trap_installations(garden_id,id),
  add check (installation_id is null or method='trappola'),
  add column variety text, add column cultivation text, add column cultivation_start date, add column cultivation_end date,
  add column pending_confirmation boolean not null default false,
  add check (cultivation_start<=observed_on and cultivation_end>=observed_on);
create table public.notebook_monitoring_confirmations (
  id uuid primary key,
  garden_id uuid not null, reading_id uuid not null unique, observed_on date not null,
  confirmed_on date not null check (confirmed_on>=observed_on),
  foreign key (garden_id,reading_id,observed_on)
    references public.notebook_monitoring_readings(garden_id,id,observed_on) on delete cascade
);
do $$
declare rel text;
begin
  foreach rel in array array['notebook_monitoring_areas','notebook_monitoring_area_parcels',
    'notebook_trap_installations','notebook_trap_events','notebook_monitoring_confirmations'] loop
    execute format('alter table public.%I enable row level security', rel);
    execute format('create policy read_owner on public.%I for select to authenticated using (exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()))',rel);
    execute format('revoke all on public.%I from public,anon,authenticated',rel);
    execute format('grant select on public.%I to authenticated',rel);
  end loop;
end $$;
