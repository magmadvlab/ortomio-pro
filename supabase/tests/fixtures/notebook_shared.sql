\ir p1_security_fixture.sql
alter table public.gardens add column archived_at timestamptz;
alter table public.roles add column permissions jsonb not null default '[]';
alter table public.garden_assignments drop constraint garden_assignments_garden_id_fkey,
  add foreign key(garden_id) references public.gardens on delete cascade;
alter table public.garden_assignments add column access_level text not null default 'ReadOnly';
create table public.farm_parcels(id uuid primary key,garden_id uuid not null references public.gardens on delete cascade);
create table public.nutrition_schedules(id uuid primary key,garden_id uuid not null references public.gardens on delete cascade,
  start_date date,end_date date,treatments jsonb not null);
grant select on public.farm_parcels to authenticated;

\ir ../../migrations/20261209232000_notebook_production_cycles.sql
\ir ../../migrations/20261209234000_notebook_delivery_sites.sql
\ir ../../migrations/20261211100000_notebook_cadastre.sql
\ir ../../migrations/20261211101000_notebook_cadastral_rotations.sql
\ir ../../migrations/20261211102000_notebook_fertilization_areas.sql

insert into auth.users(id) select ('00000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid from generate_series(1,5) i;
insert into public.gardens(id,user_id,name) select id,id,'Prova' from auth.users where right(id::text,1) in ('1','2');
insert into public.organizations select id,'Prova','Farm',id from public.gardens;
insert into public.roles(id,organization_id,name,permissions) select id,id,'Quaderno','[{"resource":"*","actions":["manage"]}]' from public.gardens;
insert into public.organization_members(id,organization_id,user_id,role_id,status)
select u.id,g.id,u.id,g.id,'Active' from auth.users u cross join public.gardens g
where right(u.id::text,1) in ('3','4') and right(g.id::text,1)='1';
insert into public.garden_assignments(organization_id,garden_id,member_id,access_level)
select organization_id,organization_id,id,case when right(id::text,1)='3' then 'ReadWrite' else 'ReadOnly' end from public.organization_members;
insert into public.farm_parcels select id,id from public.gardens;
insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields)
select id,id,id,2027,2,'{"name":"Nord","start":"2027-01-01","end":"2027-05-01","crop":"Mais"}' from public.gardens;
insert into public.nutrition_schedules select id,id,'2027-01-01','2027-12-31','[{"treatmentType":"fertilization"}]' from public.gardens;
