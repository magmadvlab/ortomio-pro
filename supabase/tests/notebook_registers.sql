begin;
do $$
declare
  garden uuid := '00000000-0000-4000-8000-000000000001'; other uuid := '00000000-0000-4000-8000-000000000002';
  parcel uuid:=gen_random_uuid(); rotation uuid:=gen_random_uuid(); area_id uuid:=gen_random_uuid();
  row jsonb:=jsonb_build_object('id',parcel,'municipality',' Roma ','sheet','0009','number','020','area',1,'allocations',jsonb_build_array(jsonb_build_object('cycleId',garden,'area',1)));
  links jsonb:=jsonb_build_array(jsonb_build_object('parcelId',parcel,'cycleId',garden));
  area jsonb:=jsonb_build_object('id',area_id,'name','Nord','soil','Argilla','irrigation','Goccia','planId',garden,'unitIds',jsonb_build_array(garden));
  n integer;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
  for n in 1..3 loop
    assert public.save_notebook_cadastre(garden,row,0)=1;
    assert public.save_notebook_cadastral_rotation(garden,rotation,2027::smallint,'',false,'{}',links,0)=1;
    assert public.save_notebook_fertilization_area(garden,2027::smallint,area,0)=1;
  end loop;
  begin
    perform public.save_notebook_cadastre(garden,row||jsonb_build_object('sheet','3'),null);
    raise exception 'expected invalid_revision';
  exception when raise_exception then if sqlerrm<>'invalid_revision' then raise; end if; end;
  begin
    perform public.save_notebook_cadastre(garden,row||jsonb_build_object('id',gen_random_uuid(),'sheet','9','number','20'),0);
    raise exception 'expected duplicate';
  exception when unique_violation then null; end;
  begin
    perform public.save_notebook_fertilization_area(garden,2027::smallint,area||jsonb_build_object('planId',other),1);
    raise exception 'expected plan_unavailable';
  exception when raise_exception then if sqlerrm<>'plan_unavailable' then raise; end if; end;
  begin
    perform public.save_notebook_cadastre(garden,row||jsonb_build_object('allocations',jsonb_build_array(jsonb_build_object('cycleId',other,'area',1))),1);
    raise exception 'expected invalid_cycle';
  exception when raise_exception then if sqlerrm<>'invalid_cycle' then raise; end if; end;
  assert public.save_notebook_cadastre(garden,row||'{"allocations":[]}',1)=2;
  assert (select count(*)=1 from public.notebook_cadastral_rotation_cycles where snapshot->>'crop'='Mais');
  set constraints all immediate;
  set constraints all deferred;
  perform set_config('request.jwt.claim.sub',other::text,true);
  assert (select count(*)=0 from public.notebook_cadastral_parcels);
  assert (select count(*)=0 from public.notebook_fertilization_areas);
  execute 'reset role';
  set constraints notebook_fertilization_plan_crops immediate;
  update public.nutrition_schedules set crop_type='Mais' where id=garden;
  begin
    update public.nutrition_schedules set crop_type='Sorgo' where id=garden;
    raise exception 'expected plan crop mismatch';
  exception when raise_exception then if sqlerrm<>'invalid_cycles' then raise; end if; end;
  begin
    delete from public.gardens where id=garden;
    raise exception 'deleted populated garden';
  exception when raise_exception then if sqlerrm<>'garden_history_requires_archive' then raise; end if; end;
  assert exists(select from public.notebook_cadastral_rotation_cycles where rotation_id=rotation);
end $$;
rollback;
