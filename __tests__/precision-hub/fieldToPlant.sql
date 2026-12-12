-- Isolated Supabase only. All synthetic business records roll back.
begin;
do $$
declare
  owner_id uuid:='00000000-0000-4000-8000-000000000001';
  other_owner uuid:='00000000-0000-4000-8000-000000000002';
  garden uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  plant uuid:=gen_random_uuid(); tree uuid:=gen_random_uuid(); vine uuid:=gen_random_uuid();
  olive uuid:=gen_random_uuid(); orchard uuid:=gen_random_uuid(); vineyard uuid:=gen_random_uuid();
  day date:='2026-12-10';
begin
  insert into public.gardens(id,user_id,name) values(garden,owner_id,'Test storico');
  insert into public.field_rows(id,garden_id,name,row_number,length_meters) values(a,garden,'A',1,10),(b,garden,'B',2,10);
  insert into public.garden_plants(id,garden_id,field_row_id,position_in_row,plant_code,plant_name)
    values(plant,garden,a,1,'P1','Pomodoro');
  insert into public.orchard_configurations(id,garden_id,name) values(orchard,garden,'Campo');
  insert into public.vineyard_configurations(id,garden_id,name) values(vineyard,garden,'Vigneto');
  insert into public.orchard_trees(id,orchard_id,garden_id,field_row_id,tree_number,variety)
    values(tree,orchard,garden,a,1,'Fuji'),(olive,orchard,garden,a,2,'Leccino');
  insert into public.vineyard_vines(id,vineyard_id,garden_id,field_row_id,vine_number,variety)
    values(vine,vineyard,garden,a,1,'Sangiovese');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  insert into public.individual_plant_operations(garden_id,plant_id,operation_date,operation_type,unit,quantity)
    select garden,id::text,day,'watering','L',5 from unnest(array[plant,tree,olive,vine]) id;
  insert into public.individual_plant_operations(garden_id,plant_id,operation_date,operation_type,unit,quantity,parent_operation_id)
    values(garden,plant::text,day,'watering','L',100,gen_random_uuid());
  reset role;
  update public.garden_plants set field_row_id=b where id=plant;
  update public.orchard_trees set field_row_id=b where garden_id=garden;
  update public.vineyard_vines set field_row_id=b where garden_id=garden;
  set local role authenticated;
  assert (select coalesce(sum(total),0)=20 from public.field_operation_totals(garden,day,day) where field_row_id=a),'historical field lost';
  assert (select sum(executions)=4 from public.field_operation_totals(garden,day,day)),'derived amount counted twice';
  perform set_config('request.jwt.claim.sub',other_owner::text,true);
  assert not exists(select from public.field_operation_totals(garden,day,day)),'cross-tenant read';
  begin
    insert into public.individual_plant_operations(garden_id,plant_id,operation_date,operation_type)
      values(garden,plant::text,day,'work');
    raise exception 'cross-tenant write';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
