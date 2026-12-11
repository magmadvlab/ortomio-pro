-- Run with the isolated notebook_browser.sql fixtures.
begin;
do $$
declare
  owner_id uuid:='00000000-0000-4000-8000-000000000001';
  other_owner uuid:='00000000-0000-4000-8000-000000000002';
  second_garden uuid:=gen_random_uuid();
  before_ddts jsonb;
begin
  insert into public.gardens(id,user_id,name) values(second_garden,owner_id,'Secondo orto prova');
  insert into public.farm_parcels(id,farm_id,garden_id,name,area_ha,source)
    values(gen_random_uuid(),owner_id,second_garden,'Appezzamento seconda sede',1,'manual');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  select jsonb_agg(d order by d.id) into before_ddts from public.notebook_production_dispatches d where d.garden_id=owner_id;
  update public.farm_profiles set ddt_default_note='Prova transazionale' where id=owner_id;
  assert (select count(distinct p.garden_id)=2 from public.farm_profiles f join public.farm_parcels p on p.farm_id=f.id
    where p.garden_id in (owner_id,second_garden) and f.ddt_default_note='Prova transazionale');
  assert before_ddts is not distinct from (select jsonb_agg(d order by d.id) from public.notebook_production_dispatches d where d.garden_id=owner_id);
  perform set_config('request.jwt.claim.sub',other_owner::text,true);
  assert not exists(select from public.farm_profiles where id=owner_id);
  update public.farm_profiles set ddt_default_note='Accesso non consentito' where id=owner_id;
  assert not found;
end $$;
rollback;
