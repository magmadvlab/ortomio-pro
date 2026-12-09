-- Eseguire solo su un database PostgreSQL vuoto. La transazione annulla anche le fixture.
begin;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('request.jwt.claim.sub')::uuid
$$;
grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key);
create table public.gardens(id uuid primary key, user_id uuid);
create table public.garden_zones(id uuid primary key, garden_id uuid);
create table public.garden_rows(id uuid primary key, garden_zone_id uuid);
create table public.field_rows(id uuid primary key, garden_id uuid, zone_id uuid);
create table public.treatment_register(id int primary key,user_id uuid default auth.uid(),garden_id uuid,field_row_id uuid,bed_row_id uuid,zone_id uuid);
grant select on all tables in schema public to authenticated;
grant insert,update on public.treatment_register to authenticated;
\ir ../../supabase/migrations/20261208180000_farm_registry.sql
\ir ../../supabase/migrations/20261208180000_farm_registry.sql

insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.gardens select id,id from auth.users;
insert into public.garden_zones select id,id from auth.users;
insert into public.field_rows select id,id,id from auth.users;
insert into public.garden_rows select id,id from auth.users;
insert into farm_profiles(user_id,cuaa,legal_name) values ('00000000-0000-0000-0000-000000000002','00743110157','Preesistente');
\ir ../../supabase/migrations/20261209110000_farm_profile_details.sql
do $$ begin
  assert exists(select from farm_profiles where legal_name='Preesistente' and logo_png='' and production_sectors='{}');
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
declare
  a uuid := auth.uid();
  b uuid := '00000000-0000-0000-0000-000000000002';
  f uuid;
  p uuid;
begin
  assert public.farm_valid_cuaa('RSSMRA85T10A562S') and public.farm_valid_cuaa('RSSMRA85T10A56NH');
  assert not public.farm_valid_cuaa('RSSMRA85T10A562A') and not public.farm_valid_cuaa('00000000000');
  insert into farm_profiles(cuaa,legal_name) values ('00743110157','Test') returning id into f;
  update farm_profiles set production_sectors=array['Orticolo','Frutticolo'], organic_operator_code='BIO-01',
    certification_body='Organismo prova',website='https://example.org',notes='Controllo annuale' where id=f;
  assert exists(select from farm_profiles where id=f and notes='Controllo annuale' and cardinality(production_sectors)=2);
  assert not exists(select from farm_profiles where legal_name='Preesistente');
  begin
    update farm_profiles set website='javascript:void(0)' where id=f;
    raise exception 'Protocollo non ammesso';
  exception when check_violation then null; end;
  insert into farm_parcels(garden_id,farm_id,name,area_ha,source,zone_id) values(a,f,'Zona',1,'manual',a);
  insert into farm_parcels(garden_id,farm_id,name,area_ha,source,field_row_id) values(a,f,'Filare',1,'manual',a) returning id into p;
  begin
    update farm_parcels set field_row_id=b where id=p;
    raise exception 'Collegamento tra orti consentito';
  exception when insufficient_privilege then null; end;
  begin
    insert into farm_parcels(garden_id,farm_id,name,area_ha,source,zone_id) values(a,f,'Duplicato',1,'manual',a);
    raise exception 'Zona duplicata';
  exception when unique_violation then null; end;
  begin
    insert into farm_parcels(garden_id,farm_id,name,area_ha,source) values(a,f,'A',1,'import'),(a,f,'B',-1,'import');
    raise exception 'Area negativa accettata';
  exception when check_violation then null; end;
  assert (select count(*)=2 from farm_parcels);
  insert into treatment_register(id,garden_id,field_row_id) values(1,a,a);
  insert into treatment_register(id,garden_id,bed_row_id) values(2,a,a);
  insert into treatment_register(id,garden_id,parcel_id,parcel_label) values(3,a,p,'Falso');
  update farm_parcels set name='Nuovo',field_row_id=null where id=p;
  insert into treatment_register(id,garden_id,field_row_id) values(4,a,a);
  assert (select parcel_id=p and parcel_label='Filare' from treatment_register where id=1);
  assert (select count(*)=2 from treatment_register where id in (2,4) and parcel_label='Zona');
  assert (select parcel_id is null and parcel_label is null from treatment_register where id=3);
  begin
    update treatment_register set parcel_label='Altro' where id=1;
    raise exception 'Aggiornamento storico consentito';
  exception when raise_exception then
    if sqlerrm not like 'Il riferimento storico%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', b::text, true);
  assert (select count(*)=1 and bool_and(legal_name='Preesistente') from farm_profiles) and not exists(select from farm_parcels);
  begin
    insert into farm_parcels(garden_id,farm_id,name,area_ha,source) values (b,f,'Attacco',1,'manual');
    raise exception 'Accesso azienda altrui';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
