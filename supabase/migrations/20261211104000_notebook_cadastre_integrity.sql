alter table public.notebook_production_cycles add unique (garden_id,id);
alter table public.farm_parcels add unique (garden_id,id);
alter table public.notebook_production_cycles add foreign key(garden_id,parcel_id)
  references public.farm_parcels(garden_id,id) deferrable initially deferred;

alter table public.notebook_cadastral_parcels
  drop constraint notebook_cadastral_parcels_garden_id_fkey,
  add foreign key(garden_id) references public.gardens on delete cascade,
  add column last_request jsonb;
alter table public.notebook_cadastral_assignments
  drop constraint notebook_cadastral_assignments_cycle_id_fkey,
  add foreign key(garden_id,cycle_id) references public.notebook_production_cycles(garden_id,id) deferrable initially deferred,
  drop constraint notebook_cadastral_assignments_garden_id_parcel_id_fkey,
  add foreign key(garden_id,parcel_id) references public.notebook_cadastral_parcels(garden_id,id) on delete cascade;

create function public.notebook_cadastral_part(value text) returns text
language sql immutable strict set search_path='' as $$
  select case when btrim(value) ~ '^[0-9]+$' then coalesce(nullif(ltrim(btrim(value),'0'),''),'0') else upper(btrim(value)) end;
$$;
drop index public.notebook_cadastral_identity;
create unique index notebook_cadastral_identity on public.notebook_cadastral_parcels
(garden_id,upper(btrim(municipality)),upper(btrim(section)),public.notebook_cadastral_part(sheet),public.notebook_cadastral_part(number),public.notebook_cadastral_part(subparcel));
create unique index notebook_cadastral_belfiore on public.notebook_cadastral_parcels
(garden_id,belfiore,upper(btrim(section)),public.notebook_cadastral_part(sheet),public.notebook_cadastral_part(number),public.notebook_cadastral_part(subparcel)) where belfiore<>'';

create function public.lock_notebook_register(p_garden uuid,p_revision bigint,p_resource text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_revision is null or p_revision < 0 then raise exception 'invalid_revision'; end if;
  perform 1 from public.gardens where id=p_garden for update;
  if not found or not public.notebook_access(p_garden,case when p_revision=0 then 'create' else 'update' end,p_resource)
    or not public.notebook_access(p_garden,'read',p_resource) then raise exception 'garden_unavailable'; end if;
end $$;
revoke all on function public.lock_notebook_register(uuid,bigint,text) from public,anon,authenticated;

create function public.notebook_revision_replay(expected bigint, actual bigint, request jsonb, previous jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
  if expected = coalesce(actual,0) then return false; end if;
  if expected = actual-1 and request = previous then return true; end if;
  raise exception 'revision_conflict';
end $$;

create function public.check_notebook_parcel_capacity(p_parcel uuid) returns void
language plpgsql set search_path='' as $$
begin
  if exists (
    with dates as (
      select a.area,(c.fields->>'start')::date as first_day,(c.fields->>'end')::date as last_day
      from public.notebook_cadastral_assignments a join public.notebook_production_cycles c on c.id=a.cycle_id
      where a.parcel_id=p_parcel
    )
    select from dates d where (select sum(active.area) from dates active where d.first_day between active.first_day and active.last_day)
      > (select area from public.notebook_cadastral_parcels where id=p_parcel)
  ) then raise exception 'parcel_area_exceeded'; end if;
end $$;
revoke all on function public.check_notebook_parcel_capacity(uuid) from public,anon,authenticated;

create or replace function public.save_notebook_cadastre(p_garden uuid,p_row jsonb,p_revision bigint default 0) returns bigint
language plpgsql security definer set search_path='' as $$
declare
  parcel uuid := (p_row->>'id')::uuid;
  actual bigint;
  previous jsonb;
  item jsonb;
  unit public.notebook_production_cycles;
begin
  perform public.lock_notebook_register(p_garden,p_revision,'gardens');
  select p.revision,p.last_request into actual,previous from public.notebook_cadastral_parcels p where p.id=parcel and p.garden_id=p_garden;
  if public.notebook_revision_replay(p_revision,actual,p_row,previous) then return actual; end if;
  if jsonb_typeof(p_row->'allocations') is distinct from 'array' then raise exception 'invalid_allocations'; end if;
  insert into public.notebook_cadastral_parcels(id,garden_id,municipality,belfiore,section,sheet,number,subparcel,area,last_request)
  values(parcel,p_garden,btrim(p_row->>'municipality'),upper(btrim(coalesce(p_row->>'belfiore',''))),
    btrim(coalesce(p_row->>'section','')),btrim(p_row->>'sheet'),btrim(p_row->>'number'),btrim(coalesce(p_row->>'subparcel','')),
    (p_row->>'area')::numeric,p_row)
  on conflict(id) do update set municipality=excluded.municipality,belfiore=excluded.belfiore,section=excluded.section,
    sheet=excluded.sheet,number=excluded.number,subparcel=excluded.subparcel,area=excluded.area,last_request=excluded.last_request,
    revision=notebook_cadastral_parcels.revision+1
  where notebook_cadastral_parcels.garden_id=p_garden returning revision into actual;
  if not found then raise exception 'parcel_conflict'; end if;
  delete from public.notebook_cadastral_assignments where parcel_id=parcel;
  for item in select value from jsonb_array_elements(p_row->'allocations') loop
    select * into unit from public.notebook_production_cycles where garden_id=p_garden and id=(item->>'cycleId')::uuid for update;
    if not found or (unit.fields->>'start')::date is null or (unit.fields->>'end')::date is null or
      (unit.fields->>'start')::date>(unit.fields->>'end')::date then raise exception 'invalid_cycle'; end if;
    insert into public.notebook_cadastral_assignments(garden_id,parcel_id,cycle_id,area)
      values(p_garden,parcel,unit.id,(item->>'area')::numeric);
    if (select sum(area) from public.notebook_cadastral_assignments where cycle_id=unit.id)>unit.cultivated_ha
      then raise exception 'cycle_area_exceeded'; end if;
  end loop;
  perform public.check_notebook_parcel_capacity(parcel);
  return actual;
end $$;

create function public.guard_notebook_cycle_allocation() returns trigger
language plpgsql security definer set search_path='' as $$
declare parcel uuid;
begin
  if new.garden_id<>old.garden_id or new.id<>old.id then raise exception 'cycle_identity_changed'; end if;
  if exists(select from public.notebook_cadastral_assignments where cycle_id=new.id) then
    perform 1 from public.gardens where id=new.garden_id for update;
    if (new.fields->>'start')::date is null or (new.fields->>'end')::date is null or (new.fields->>'start')::date>(new.fields->>'end')::date
      then raise exception 'invalid_cycle'; end if;
    if (select sum(area) from public.notebook_cadastral_assignments where cycle_id=new.id)>new.cultivated_ha
      then raise exception 'cycle_area_exceeded'; end if;
    for parcel in select parcel_id from public.notebook_cadastral_assignments where cycle_id=new.id loop
      perform public.check_notebook_parcel_capacity(parcel);
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.guard_notebook_cycle_allocation() from public,anon,authenticated;
create trigger guard_notebook_cycle_allocation after update on public.notebook_production_cycles
for each row execute function public.guard_notebook_cycle_allocation();

create view public.notebook_cadastre_register with (security_invoker=true) as
select p.garden_id,p.id,p.revision,jsonb_build_object('id',p.id,'municipality',p.municipality,'belfiore',p.belfiore,
  'section',p.section,'sheet',p.sheet,'number',p.number,'subparcel',p.subparcel,'area',p.area,
  'allocations',coalesce((select jsonb_agg(jsonb_build_object('cycleId',a.cycle_id,'area',a.area) order by a.cycle_id)
    from public.notebook_cadastral_assignments a where a.parcel_id=p.id),'[]')) as payload
from public.notebook_cadastral_parcels p;
revoke all on public.notebook_cadastre_register from public,anon,authenticated;
grant select on public.notebook_cadastre_register to authenticated;
