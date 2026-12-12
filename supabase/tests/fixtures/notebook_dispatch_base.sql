create table public.treatment_register (id uuid primary key, garden_id uuid, parcel_id uuid, production_unit_ids uuid[]);
create table public.treatment_products (id uuid primary key, recommended_dosage numeric not null);
-- Pre-existing application tables needed by the operation/dispatch migrations in the minimal PG test cluster.
alter table public.farm_parcels add column field_row_id uuid, add column zone_id uuid;
create table public.harvest_logs(id uuid primary key,garden_id uuid references public.gardens,
  harvest_date date,plant_name text,variety text,quantity numeric,unit text,field_row_id uuid,zone_id uuid);
alter table public.harvest_logs enable row level security;
create function public.notebook_snapshot(uuid,uuid,boolean default false) returns jsonb language sql as
  $$select jsonb_build_object('treatment_register','[]'::jsonb)$$;
\ir ../../migrations/20261209240000_notebook_operation_records.sql
\ir ../../migrations/20261209242000_notebook_production_dispatches.sql
insert into public.notebook_operation_records(id,garden_id,operation,occurred_on,parcel_ids,details,notes)
values('50000000-0000-4000-8000-000000000088','00000000-0000-4000-8000-000000000001','Raccolte','2020-04-04',
  array['00000000-0000-4000-8000-000000000001'::uuid],'{"method":"Manuale","workers":2}','Storico privo di quantità');
grant select on public.harvest_logs to authenticated;
