-- Run on the isolated test DB with an existing garden. No permanent writes.
begin;
select set_config('request.jwt.claim.sub',user_id::text,true),id as garden
from public.gardens where user_id is not null limit 1 \gset
set local role authenticated;
insert into public.irrigation_zones(garden_id,name,area_sqm,description,is_active)
values (:'garden','QA manual',100,'test',true) returning id as zone \gset
insert into public.manual_irrigation_plans(zone_id,planned_at,liters,minutes)
values (:'zone',now(),120,30) returning id as plan \gset
insert into public.watering_logs(garden_id,zone_id,manual_plan_id,watered_at,date,duration_minutes,liters_applied,method,completed)
values (:'garden',:'zone',:'plan',now(),current_date,27,108,'Manual',true);
select set_config('test.plan',:'plan',true);
do $$
begin
  insert into public.watering_logs(garden_id,zone_id,manual_plan_id,watered_at,date,duration_minutes,liters_applied,method,completed)
  select garden_id,zone_id,manual_plan_id,now(),current_date,27,108,'Manual',true
  from public.watering_logs where manual_plan_id=current_setting('test.plan')::uuid;
  raise exception 'Duplicate confirmation accepted or execution missing';
exception when unique_violation then null;
end $$;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
do $$
begin
  if exists (select from public.manual_irrigation_plans where id=current_setting('test.plan')::uuid)
    or exists (select from public.watering_logs where manual_plan_id=current_setting('test.plan')::uuid)
  then raise exception 'Cross-account read'; end if;
end $$;
rollback;
