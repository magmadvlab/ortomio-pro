create table public.notebook_irrigation_areas (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  campaign smallint not null check (campaign between 1900 and 2200),
  effective_on date not null,
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  schedule_id uuid references public.irrigation_schedules(id) on delete set null,
  schedule_name text not null,
  name text not null check (length(btrim(name)) between 1 and 160),
  irrigation_method text not null check (length(btrim(irrigation_method)) between 1 and 200),
  maximum_water numeric not null check (maximum_water > 0 and maximum_water <= 100000000),
  water_period text not null check (water_period in ('intervento','campagna')),
  units jsonb not null check (jsonb_typeof(units) = 'array' and jsonb_array_length(units)>0),
  check (extract(year from effective_on) = campaign)
);
create unique index notebook_irrigation_area_name
  on public.notebook_irrigation_areas (garden_id,campaign,lower(btrim(name)));
alter table public.notebook_irrigation_areas enable row level security;
revoke all on public.notebook_irrigation_areas from public, anon, authenticated;
grant select on public.notebook_irrigation_areas to authenticated;
create policy notebook_irrigation_area_owner on public.notebook_irrigation_areas for select to authenticated
  using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.save_notebook_irrigation_area(
  p_garden uuid, p_campaign smallint, p_area jsonb, p_cycles jsonb
) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  area_id uuid := (p_area->>'id')::uuid;
  plan_id uuid := (p_area->>'planId')::uuid;
  effective date := (p_area->>'effectiveOn')::date;
  plan_name text;
  picked jsonb := '[]'::jsonb;
  item jsonb;
  cycle_id uuid;
  parcel_id uuid;
  crop text;
  expected_crop text;
  found_cycle public.notebook_production_cycles;
begin
  perform 1 from public.gardens g where g.id=p_garden and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null for update;
  if not found then raise exception 'garden_unavailable'; end if;
  select s.name into plan_name from public.irrigation_schedules s
  join public.irrigation_zones z on z.id=s.zone_id
  where s.id=plan_id and z.garden_id=p_garden
    and s.start_date<=make_date(p_campaign,12,31)
    and (s.end_date is null or s.end_date>=make_date(p_campaign,1,1));
  if not found then raise exception 'irrigation_schedule_unavailable'; end if;
  if jsonb_typeof(p_cycles) is distinct from 'array' or jsonb_array_length(p_cycles) not between 1 and 500 then
    raise exception 'invalid_irrigation_cycles';
  end if;
  for item in select value from jsonb_array_elements(p_cycles) loop
    cycle_id := (item->>'id')::uuid;
    parcel_id := (item->>'parcel')::uuid;
    perform 1 from public.farm_parcels p where p.id=parcel_id and p.garden_id=p_garden;
    if not found then raise exception 'invalid_irrigation_parcel'; end if;
    insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields,protocol_changes,flags)
    values (cycle_id,p_garden,parcel_id,(item->>'year')::smallint,(item->>'area')::numeric,
      item->'fields',coalesce(item->'protocolChanges','[]'::jsonb),
      array(select jsonb_array_elements_text(coalesce(item->'flags','[]'::jsonb))))
    on conflict(id) do nothing;
    select * into found_cycle from public.notebook_production_cycles c where c.id=cycle_id and c.garden_id=p_garden;
    crop:=lower(btrim(found_cycle.fields->>'crop'));
    if not found or found_cycle.parcel_id<>parcel_id or coalesce(crop,'')=''
      or nullif(btrim(found_cycle.fields->>'name'),'') is null
      or (found_cycle.fields->>'start')::date is null or (found_cycle.fields->>'end')::date is null
      or (found_cycle.fields->>'start')::date>make_date(p_campaign,12,31)
      or (found_cycle.fields->>'end')::date<make_date(p_campaign,1,1)
      or (found_cycle.fields->>'start')::date>(found_cycle.fields->>'end')::date
      or (expected_crop is not null and expected_crop<>crop)
      or exists(select 1 from jsonb_array_elements(picked) v where v->>'id'=cycle_id::text)
    then raise exception 'invalid_irrigation_cycles'; end if;
    expected_crop:=crop;
    picked:=picked||jsonb_build_object('id',cycle_id,'parcel',parcel_id,'year',found_cycle.campaign,
      'name',found_cycle.fields->>'name','crop',found_cycle.fields->>'crop');
  end loop;
  insert into public.notebook_irrigation_areas(id,garden_id,campaign,effective_on,schedule_id,schedule_name,name,
    irrigation_method,maximum_water,water_period,units)
  values(area_id,p_garden,p_campaign,effective,plan_id,plan_name,btrim(p_area->>'name'),
    btrim(p_area->>'irrigation'),(p_area->>'maximumWater')::numeric,p_area->>'waterPeriod',picked)
  on conflict(id) do update set effective_on=excluded.effective_on,schedule_id=excluded.schedule_id,
    schedule_name=excluded.schedule_name,name=excluded.name,irrigation_method=excluded.irrigation_method,
    maximum_water=excluded.maximum_water,water_period=excluded.water_period,units=excluded.units,updated_at=now()
  where notebook_irrigation_areas.garden_id=p_garden and notebook_irrigation_areas.campaign=p_campaign;
  if not found then raise exception 'irrigation_area_conflict'; end if;
  return area_id;
end $$;
revoke all on function public.save_notebook_irrigation_area(uuid,smallint,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_notebook_irrigation_area(uuid,smallint,jsonb,jsonb) to authenticated;
