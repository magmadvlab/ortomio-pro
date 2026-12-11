alter table public.farm_parcels add column area_ha numeric default 2, add column source text,add column cadastral_municipality text,add column sheet text,add column parcel text,add column subparcel text;
alter table public.farm_parcels alter column id set default gen_random_uuid();
alter table public.nutrition_schedules add column name text default 'Piano',add column crop_type text;
create table public.irrigation_systems(id uuid primary key,user_id uuid,garden_id uuid,name text);
create table public.irrigation_zones(id uuid primary key,system_id uuid,name text,area_sqm numeric,method text,flow_rate_lph numeric,garden_id uuid references public.gardens on delete cascade);
create table public.irrigation_schedules(id uuid primary key,schedule_type text,duration_minutes integer,zone_id uuid references public.irrigation_zones on delete cascade,name text,start_date date,end_date date);
\ir ../../migrations/20261209233000_notebook_irrigation_areas.sql
create table public.notebook_documents(id uuid primary key,garden_id uuid references public.gardens on delete cascade,campaign integer,title text,category text,reference text,valid_from date,
  valid_until date,sha256 text,supersedes uuid,reason text,created_at timestamptz,path text,created_by uuid,company_document boolean);
create table public.notebook_document_links(garden_id uuid,document_id uuid references public.notebook_documents on delete cascade,target_table text,target_id uuid,label text);
grant select on public.farm_profiles,public.notebook_documents,public.notebook_document_links,public.nutrition_schedules to authenticated;
grant insert on public.notebook_document_links to authenticated;

create table public.notebook_monitoring_register(garden_id uuid,id uuid,sequence bigint,payload jsonb);
create function public.notebook_private_copy(uuid,uuid) returns jsonb language sql as $$select '{}'::jsonb$$;
