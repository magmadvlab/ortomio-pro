-- Apply only to the isolated, synthetic database used by test-notebook-browser.mjs.
begin;
create temporary table browser_users(id uuid primary key,n integer) on commit drop;
insert into browser_users select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,i from generate_series(1,5)i;
do $$ begin
  if (select count(*) from auth.users)<>5 or exists(select from browser_users b where not exists(
    select from auth.users u where u.id=b.id and u.email='qdc'||b.n||'@example.invalid')) or exists(select from public.gardens)
    then raise exception 'Expected five synthetic accounts and no gardens'; end if;
end $$;
insert into public.profiles(id) select id from auth.users on conflict(id) do nothing;
insert into public.gardens(id,name,user_id) select id,case right(id::text,1) when '1' then 'Azienda Nord' else 'Azienda Sud' end,id from auth.users where right(id::text,1) in ('1','2');
insert into public.organizations(id,name,type,owner_id) select id,name,'Farm',id from public.gardens;
insert into public.roles(id,organization_id,name,permissions) select id,id,'Quaderno','[{"resource":"*","actions":["manage"]}]' from public.gardens;
insert into public.organization_members(id,organization_id,user_id,role_id,status)
select u.id,g.id,u.id,g.id,'Active' from auth.users u cross join public.gardens g where right(u.id::text,1) in ('3','4') and right(g.id::text,1)='1';
insert into public.garden_assignments(organization_id,garden_id,member_id,assigned_by,access_level)
select organization_id,organization_id,id,organization_id,case right(id::text,1) when '3' then 'ReadWrite' else 'ReadOnly' end from public.organization_members where right(id::text,1) in ('3','4');
insert into public.farm_profiles(id,user_id,cuaa,legal_name) select id,id,'00743110157',name from public.gardens;
insert into public.farm_parcels(id,garden_id,farm_id,name,area_ha,source) select id,id,id,'Nord',2,'manual' from public.gardens;
insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields)
select id,id,id,2027,2,'{"name":"Ciclo Mais","crop":"Mais","start":"2027-01-01","end":"2027-05-01"}' from public.gardens;
insert into public.nutrition_schedules(id,garden_id,name,schedule_type,start_date,end_date,treatments)
select id,id,'Piano comune','seasonal','2027-01-01','2027-12-31','[{"treatmentType":"fertilization"}]' from public.gardens;
insert into public.gardens(id,name,user_id) values('10000000-0000-4000-8000-000000000001','Nord · secondo orto','00000000-0000-4000-8000-000000000001');
insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source)
values('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Sud',3,'manual');
insert into public.farm_parcels(id,garden_id,farm_id,name,area_ha,source)
select '53333333-0000-4000-8000-000000000001',id,id,'Campo prova 186',2,'manual' from public.gardens where id='00000000-0000-4000-8000-000000000001';
notify pgrst,'reload schema';
commit;
