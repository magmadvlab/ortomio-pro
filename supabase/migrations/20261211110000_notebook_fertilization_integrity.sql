alter table public.nutrition_schedules add unique(garden_id,id);
alter table public.notebook_fertilization_areas
  drop constraint notebook_fertilization_areas_garden_id_fkey,
  add foreign key(garden_id) references public.gardens on delete cascade,
  drop constraint notebook_fertilization_areas_plan_id_fkey,
  add foreign key(garden_id,plan_id) references public.nutrition_schedules(garden_id,id) deferrable initially deferred,
  add column last_request jsonb;
alter table public.notebook_fertilization_area_cycles
  drop constraint notebook_fertilization_area_cycles_cycle_id_fkey,
  add foreign key(garden_id,cycle_id) references public.notebook_production_cycles(garden_id,id) deferrable initially deferred,
  drop constraint notebook_fertilization_area_cycles_garden_id_area_id_fkey,
  add foreign key(garden_id,area_id) references public.notebook_fertilization_areas(garden_id,id) on delete cascade;

create function public.check_notebook_fertilization_area(p_id uuid) returns void
language plpgsql set search_path='' as $$
declare
  area public.notebook_fertilization_areas;
  first_day date;
  last_day date;
  crop_count integer;
  compatible boolean;
begin
  select * into strict area from public.notebook_fertilization_areas where id=p_id;
  first_day:=make_date(area.campaign,1,1);
  last_day:=make_date(area.campaign,12,31);
  perform 1 from public.nutrition_schedules s where s.garden_id=area.garden_id and s.id=area.plan_id
    and (s.start_date is null or s.start_date::date<=last_day) and (s.end_date is null or s.end_date::date>=first_day)
    and exists(select from jsonb_array_elements(to_jsonb(s.treatments)) t where t->>'treatmentType'='fertilization') for share;
  if not found then raise exception 'plan_unavailable'; end if;
  select count(distinct lower(btrim(c.fields->>'crop'))), bool_and(coalesce(
    length(btrim(c.fields->>'crop'))>0 and (c.fields->>'start')::date<=(c.fields->>'end')::date and
    (c.fields->>'start')::date<=last_day and (c.fields->>'end')::date>=first_day,false))
    into crop_count,compatible from public.notebook_fertilization_area_cycles l
    join public.notebook_production_cycles c on c.id=l.cycle_id and c.garden_id=l.garden_id where l.area_id=p_id;
  if crop_count<>1 or compatible is not true then raise exception 'invalid_cycles'; end if;
end $$;
revoke all on function public.check_notebook_fertilization_area(uuid) from public,anon,authenticated;

create or replace function public.save_notebook_fertilization_area(p_garden uuid,p_campaign smallint,p_area jsonb,p_revision bigint default 0) returns bigint
language plpgsql security definer set search_path='' as $$
declare
  area_id uuid := (p_area->>'id')::uuid; actual bigint; previous jsonb;
  request jsonb := jsonb_build_array(p_campaign,p_area);
begin
  perform public.lock_notebook_register(p_garden,p_revision,'nutrition');
  select a.revision,a.last_request into actual,previous from public.notebook_fertilization_areas a where a.id=area_id and a.garden_id=p_garden;
  if public.notebook_revision_replay(p_revision,actual,request,previous) then return actual; end if;
  if jsonb_typeof(p_area->'unitIds') is distinct from 'array' or jsonb_array_length(p_area->'unitIds') not between 1 and 500 then raise exception 'invalid_cycles'; end if;
  insert into public.notebook_fertilization_areas(id,garden_id,campaign,plan_id,name,soil,irrigation,last_request)
  values(area_id,p_garden,p_campaign,(p_area->>'planId')::uuid,btrim(p_area->>'name'),btrim(p_area->>'soil'),btrim(p_area->>'irrigation'),request)
  on conflict(id) do update set plan_id=excluded.plan_id,name=excluded.name,soil=excluded.soil,irrigation=excluded.irrigation,
    revision=notebook_fertilization_areas.revision+1,last_request=request
    where notebook_fertilization_areas.garden_id=p_garden and notebook_fertilization_areas.campaign=p_campaign returning revision into actual;
  if not found then raise exception 'area_conflict'; end if;
  delete from public.notebook_fertilization_area_cycles l where l.area_id=(p_area->>'id')::uuid;
  perform 1 from public.notebook_production_cycles c where garden_id=p_garden and id in (select value::uuid from jsonb_array_elements_text(p_area->'unitIds')) order by id for share;
  insert into public.notebook_fertilization_area_cycles(garden_id,area_id,cycle_id)
    select p_garden,area_id,value::uuid from jsonb_array_elements_text(p_area->'unitIds');
  perform public.check_notebook_fertilization_area(area_id);
  return actual;
end $$;

create function public.guard_notebook_fertilization_links() returns trigger
language plpgsql security definer set search_path='' as $$
declare area uuid;
begin
  if tg_table_name='notebook_production_cycles' then
    for area in select area_id from public.notebook_fertilization_area_cycles where cycle_id=new.id loop
      perform public.check_notebook_fertilization_area(area);
    end loop;
  else
    for area in select id from public.notebook_fertilization_areas where plan_id=new.id loop
      perform public.check_notebook_fertilization_area(area);
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.guard_notebook_fertilization_links() from public,anon,authenticated;
create trigger guard_notebook_fertilization_cycles after update of fields,garden_id on public.notebook_production_cycles
for each row execute function public.guard_notebook_fertilization_links();
create trigger guard_notebook_fertilization_plans after update of start_date,end_date,treatments,garden_id on public.nutrition_schedules
for each row execute function public.guard_notebook_fertilization_links();

create view public.notebook_fertilization_register with (security_invoker=true) as
select a.garden_id,a.campaign,a.id,a.revision,jsonb_build_object('id',a.id,'name',a.name,'soil',a.soil,
  'irrigation',a.irrigation,'planId',a.plan_id,'unitIds',coalesce((
    select jsonb_agg(l.cycle_id order by l.cycle_id) from public.notebook_fertilization_area_cycles l where l.area_id=a.id),'[]')) as payload
from public.notebook_fertilization_areas a;
revoke all on public.notebook_fertilization_register from public,anon,authenticated;
grant select on public.notebook_fertilization_register to authenticated;
