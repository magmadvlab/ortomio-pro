create table public.garden_tasks(id uuid primary key,garden_id uuid,plant_name text,completed boolean,task_type text,actual_completed_date timestamptz,date timestamptz,seed_packet_id uuid,seedling_batch_id uuid);
create table public.planting_batches(id uuid primary key,garden_id uuid,sowing_date date,transplanting_date date,seed_packet_id uuid,seedling_batch_id uuid,plants_count integer);
create table public.seed_inventory(id uuid primary key,user_id uuid,garden_id uuid,variety_id text,variety_name text,species_name text,
  purchase_date date,expiry_year integer,initial_quantity integer,current_quantity integer,quantity_remaining text,is_open boolean,updated_at timestamptz);
create table public.seedling_batches(id uuid primary key,garden_id uuid,plant_name text,variety text,sowing_date date,quantity integer,initial_quantity integer,
  current_quantity integer,location text,source text,purchase_date date,nursery_name text,phase text,updated_at timestamptz);
create table public.fertilizer_inventory(id uuid primary key,user_id uuid,garden_id uuid,product_id text,fertilizer_name text,fertilizer_type text,quantity_unit text,
  quantity numeric,purchase_date date,expiry_date date,storage_location text,updated_at timestamptz,nitrogen_n numeric,phosphorus_p numeric,potassium_k numeric);
create table public.fertilizer_application_logs(id uuid primary key,user_id uuid,garden_id uuid,application_date date,fertilizer_product_id text,fertilizer_name text,
  fertilizer_type text,dosage numeric,dosage_unit text,application_method text,operator_name text,notes text,nitrogen_n numeric,phosphorus_p numeric,potassium_k numeric);
create table public.farm_profiles(id uuid primary key,user_id uuid);
alter table public.farm_profiles enable row level security;
create policy farm_profile_owner on public.farm_profiles for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
alter table public.farm_parcels add column farm_id uuid,add column name text;
create table public.farm_equipment(id uuid primary key,user_id uuid,name text);
create table public.farm_operators(id uuid primary key,user_id uuid,name text);
insert into public.farm_profiles select id,user_id from public.gardens;
update public.farm_parcels set farm_id=garden_id,name='Nord';
\ir ../../migrations/20261209130000_notebook_materials.sql
\ir ../../migrations/20261209140000_notebook_fertilizer_movements.sql
\ir ../../migrations/20261209150000_notebook_seed_movements.sql
\ir ../../migrations/20261209160000_notebook_seedling_movements.sql
\ir ../../migrations/20261209220000_notebook_fertilization.sql
