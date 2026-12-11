begin;
do $$
declare
  g uuid:='00000000-0000-4000-8000-000000000001'; sibling uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid(); parcel uuid:=gen_random_uuid();
  area uuid:=gen_random_uuid(); report jsonb;
begin
  insert into public.gardens(id,name,user_id) values(sibling,'Sud',g);
  insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source) values(sibling,g,'Sud',2,'manual');
  perform set_config('request.jwt.claim.sub',g::text,true);
  insert into public.notebook_documents(id,garden_id,category,title,campaign,path,sha256,company_document,created_by)
  values(doc,g,'Altro','PDF azienda',2027,g::text||'/'||doc,repeat('0',64),true,g);
  execute 'set local role authenticated';
  assert not exists(select from public.notebook_company_documents where garden_id=sibling);
  insert into public.notebook_document_links(garden_id,document_id,target_table,target_id,label) values(g,doc,'farm_profiles',g,'Azienda Nord');
  assert exists(select from public.notebook_company_documents where garden_id=sibling and source_garden=g and id=doc);
  perform public.save_notebook_cadastre(g,jsonb_build_object('id',parcel,'municipality','Roma','sheet','3','number','2','area',1,
    'allocations',jsonb_build_array(jsonb_build_object('cycleId',g,'area',1))),0);
  perform public.save_notebook_fertilization_area(g,2027::smallint,jsonb_build_object('id',area,'name','Nord','planId',g,'soil','Argilla','irrigation','Goccia','unitIds',jsonb_build_array(g)),0);
  report:=public.notebook_register_report(g,'2027-01-01','2027-12-31');
  assert report @> '[{"title":"Aree omogenee di fertilizzazione"},{"title":"Assegnazioni catastali"}]';
  assert not public.notebook_register_report(g,'2020-01-01','2020-12-31') @> '[{"title":"Assegnazioni catastali"}]';
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  assert not exists(select from public.notebook_company_documents where id=doc);
  assert public.notebook_register_report(g,'2027-01-01','2027-12-31')='[]';
end $$;
rollback;
