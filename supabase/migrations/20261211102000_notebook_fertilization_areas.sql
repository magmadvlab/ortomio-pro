create table public.notebook_fertilization_areas (
 id uuid primary key, garden_id uuid not null references public.gardens(id),
 campaign smallint not null check(campaign between 1900 and 2200),
 plan_id uuid not null references public.nutrition_schedules(id),
 name text not null check(length(btrim(name)) between 1 and 160),
 soil text not null check(length(btrim(soil)) between 1 and 500),
 irrigation text not null check(length(btrim(irrigation)) between 1 and 200),
 revision bigint not null default 1, unique(garden_id,id)
);
create unique index notebook_fertilization_area_name on public.notebook_fertilization_areas(garden_id,campaign,lower(btrim(name)));
create table public.notebook_fertilization_area_cycles (
 garden_id uuid not null, area_id uuid not null, cycle_id uuid not null references public.notebook_production_cycles(id),
 primary key(area_id,cycle_id), foreign key(garden_id,area_id) references public.notebook_fertilization_areas(garden_id,id)
);
alter table public.notebook_fertilization_areas enable row level security;
alter table public.notebook_fertilization_area_cycles enable row level security;
revoke all on public.notebook_fertilization_areas,public.notebook_fertilization_area_cycles from public,anon,authenticated;
grant select on public.notebook_fertilization_areas,public.notebook_fertilization_area_cycles to authenticated;
create policy fertilization_area_read on public.notebook_fertilization_areas for select to authenticated using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy fertilization_area_cycle_read on public.notebook_fertilization_area_cycles for select to authenticated using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create function public.save_notebook_fertilization_area(p_garden uuid,p_campaign smallint,p_area jsonb,p_revision bigint default 0) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_id uuid := (p_area->>'id')::uuid; v_plan uuid := (p_area->>'planId')::uuid; v_revision bigint; v_cycle uuid; c public.notebook_production_cycles; v_crop text; expected_crop text;
begin
 perform 1 from public.gardens g where g.id=p_garden and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null for update;
 if not found then raise exception 'garden_unavailable'; end if;
 perform 1 from public.nutrition_schedules s where s.id=v_plan and s.garden_id=p_garden and (s.start_date is null or s.start_date<=make_date(p_campaign,12,31)) and (s.end_date is null or s.end_date>=make_date(p_campaign,1,1)) and exists(select 1 from jsonb_array_elements(to_jsonb(s.treatments)) t where t->>'treatmentType'='fertilization');
 if not found then raise exception 'plan_unavailable'; end if;
 if jsonb_typeof(p_area->'unitIds') is distinct from 'array' or jsonb_array_length(p_area->'unitIds') not between 1 and 500 then raise exception 'invalid_cycles'; end if;
 select revision into v_revision from public.notebook_fertilization_areas where id=v_id and garden_id=p_garden and campaign=p_campaign;
 if coalesce(v_revision,0)<>p_revision then raise exception 'revision_conflict'; end if;
 insert into public.notebook_fertilization_areas(id,garden_id,campaign,plan_id,name,soil,irrigation)
 values(v_id,p_garden,p_campaign,v_plan,btrim(p_area->>'name'),btrim(p_area->>'soil'),btrim(p_area->>'irrigation'))
 on conflict(id) do update set plan_id=excluded.plan_id,name=excluded.name,soil=excluded.soil,irrigation=excluded.irrigation,revision=notebook_fertilization_areas.revision+1
 where notebook_fertilization_areas.garden_id=p_garden and notebook_fertilization_areas.campaign=p_campaign returning revision into v_revision;
 if not found then raise exception 'area_conflict'; end if;
 delete from public.notebook_fertilization_area_cycles where garden_id=p_garden and area_id=v_id;
 for v_cycle in select value::uuid from jsonb_array_elements_text(p_area->'unitIds') loop
 select * into c from public.notebook_production_cycles where id=v_cycle and garden_id=p_garden for update;
 if not found then raise exception 'invalid_cycle'; end if;
 v_crop:=lower(btrim(c.fields->>'crop'));
 if coalesce(v_crop,'')='' or (expected_crop is not null and expected_crop<>v_crop) or (c.fields->>'start')::date is null or (c.fields->>'end')::date is null or (c.fields->>'start')::date>(c.fields->>'end')::date or (c.fields->>'start')::date>make_date(p_campaign,12,31) or (c.fields->>'end')::date<make_date(p_campaign,1,1) then raise exception 'invalid_cycle'; end if;
 expected_crop:=v_crop;
 insert into public.notebook_fertilization_area_cycles values(p_garden,v_id,v_cycle);
 end loop;
 return v_revision;
end $$;
revoke all on function public.save_notebook_fertilization_area(uuid,smallint,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.save_notebook_fertilization_area(uuid,smallint,jsonb,bigint) to authenticated;
