begin;
do $$
declare
  g uuid:='00000000-0000-4000-8000-000000000001'; snap uuid; raw text; k text; canonical uuid; n integer;
begin
  insert into public.irrigation_systems(id,user_id,garden_id,name) values(g,g,g,'Impianto test');
  insert into public.irrigation_zones(id,system_id,garden_id,name,area_sqm,method,flow_rate_lph) values(g,g,g,'Zona',100,'Drippers',30);
  insert into public.irrigation_schedules(id,zone_id,name,schedule_type,duration_minutes,start_date,end_date)
    values(g,g,'Programma locale','weekly',30,'2027-01-01','2027-12-31');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',g::text,true);
  k:='ortomio:qdc:cycles:v1:["'||g||'","'||g||'"]';
  raw:=jsonb_build_array(jsonb_build_object('id','prima-scheda','year',2027,'area',1,'parcel',g,'flags','[]'::jsonb,
    'fields','{"name":"Est","crop":"Orzo","start":"2027-01-01","end":"2027-02-01"}'::jsonb))::text;
  snap:=public.capture_notebook_legacy(g,k,raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  assert public.reconcile_notebook_item(snap,0,false)->>'outcome'='ready';
  canonical:=public.notebook_legacy_id(g,'cycles','prima-scheda');
  assert not exists(select from public.notebook_production_cycles c where c.id=canonical);
  for n in 1..3 loop
    assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified';
    assert (select count(*)=1 from public.notebook_production_cycles c where c.id=canonical and c.revision=1);
  end loop;
  raw:=replace(raw,'Orzo','Riso');
  snap:=public.capture_notebook_legacy(g,k,raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='conflict';
  raw:=jsonb_build_array(jsonb_build_object('year','2027','parcel','','filters','{}'::jsonb,'ignoreParts',false,
    'rotations',jsonb_build_array(jsonb_build_object('label','Foglio 7','key','f7','phases',jsonb_build_array(
      jsonb_build_object('id','prima-scheda','parcel',g,'name','Est','crop','Orzo','year',2027,'start','2027-01-01','end','2027-02-01'))))))::text;
  snap:=public.capture_notebook_legacy(g,k||':cadastral-rotations',raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified';
  assert (select payload#>>'{rotations,0,phases,0,id}'=canonical::text from public.notebook_rotation_register where payload->>'legacy'='true');
  assert (select original=raw from public.notebook_legacy_snapshots where id=snap);
  raw:=jsonb_build_array(jsonb_build_object('id','ct-1','municipality','Parma','belfiore','','section','','sheet','1','number','23',
    'subparcel','','area',1,'allocations',jsonb_build_array(jsonb_build_object('cycleId','prima-scheda','area',0.5))))::text;
  snap:=public.capture_notebook_legacy(g,k||':cadastre',raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  assert (select count(*)=1 from public.notebook_cadastral_assignments where cycle_id=canonical);
  raw:=jsonb_build_array(jsonb_build_object('id','area-1','name','Est','unitIds',jsonb_build_array('prima-scheda'),'soil','Argilla','irrigation','Goccia','planId',g))::text;
  snap:=public.capture_notebook_legacy(g,k||':fertilization-areas:2027',raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  raw:=jsonb_build_array((raw::jsonb->0)||jsonb_build_object('soil','','effectiveOn','2027-01-01','maximumWater',25,'waterPeriod','campagna'))::text;
  snap:=public.capture_notebook_legacy(g,k||':irrigation-areas:2027',raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  for n in 1..3 loop assert public.reconcile_notebook_item(snap,0,true)->>'outcome'='verified'; end loop;
  assert exists(select from public.notebook_irrigation_areas where id=public.notebook_legacy_id(g,'irrigation-areas','area-1') and revision=1);
  raw:='malformed';
  snap:=public.capture_notebook_legacy(g,k,raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  assert public.reconcile_notebook_item(snap,-1,true)->>'outcome'='quarantine';
  assert (select original=raw from public.notebook_legacy_snapshots where id=snap);
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  assert not exists(select from public.notebook_legacy_snapshots);
end $$;
rollback;
