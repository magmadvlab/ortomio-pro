alter table public.notebook_cadastral_rotations
  drop constraint notebook_cadastral_rotations_garden_id_fkey,
  add foreign key(garden_id) references public.gardens on delete cascade,
  add column last_request jsonb;
alter table public.notebook_cadastral_rotation_cycles
  drop constraint notebook_cadastral_rotation_c_cadastral_parcel_id_cycle_id_fkey,
  drop constraint notebook_cadastral_rotation_cycles_garden_id_rotation_id_fkey,
  add foreign key(garden_id,rotation_id) references public.notebook_cadastral_rotations(garden_id,id) on delete cascade,
  drop constraint notebook_cadastral_rotation_c_garden_id_cadastral_parcel_i_fkey,
  add foreign key(garden_id,cadastral_parcel_id) references public.notebook_cadastral_parcels(garden_id,id) deferrable initially deferred,
  add foreign key(garden_id,cycle_id) references public.notebook_production_cycles(garden_id,id) deferrable initially deferred,
  add column snapshot jsonb;

create function public.notebook_rotation_phase(p public.notebook_cadastral_parcels,c public.notebook_production_cycles) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('municipality',coalesce(nullif(p.belfiore,''),upper(btrim(p.municipality))),
    'section',upper(btrim(p.section)),'sheet',public.notebook_cadastral_part(p.sheet),'number',public.notebook_cadastral_part(p.number),
    'subparcel',public.notebook_cadastral_part(p.subparcel),'id',c.id,'parcel',c.parcel_id,'year',c.campaign,
    'name',c.fields->>'name','crop',c.fields->>'crop','start',c.fields->>'start','end',c.fields->>'end');
$$;
update public.notebook_cadastral_rotation_cycles l set snapshot=public.notebook_rotation_phase(p,c)
from public.notebook_cadastral_parcels p,public.notebook_production_cycles c
where p.id=l.cadastral_parcel_id and c.id=l.cycle_id and p.garden_id=l.garden_id and c.garden_id=l.garden_id;
alter table public.notebook_cadastral_rotation_cycles alter column snapshot set not null;

create or replace function public.save_notebook_cadastral_rotation(p_garden uuid,p_id uuid,p_campaign smallint,p_scope text,
  p_ignore_parts boolean,p_filters jsonb,p_links jsonb,p_revision bigint default 0) returns bigint
language plpgsql security definer set search_path='' as $$
declare
  actual bigint; previous jsonb;
  request jsonb := jsonb_build_array(p_campaign,p_scope,p_ignore_parts,p_filters,p_links);
begin
  perform public.lock_notebook_register(p_garden,p_revision,'gardens');
  select r.revision,r.last_request into actual,previous from public.notebook_cadastral_rotations r where r.id=p_id and r.garden_id=p_garden;
  if public.notebook_revision_replay(p_revision,actual,request,previous) then return actual; end if;
  if p_scope<>'' and not exists(select from public.farm_parcels where id=p_scope::uuid and garden_id=p_garden) then raise exception 'invalid_scope'; end if;
  if jsonb_typeof(p_links) is distinct from 'array' or jsonb_array_length(p_links) not between 1 and 10000 then raise exception 'invalid_links'; end if;
  insert into public.notebook_cadastral_rotations(id,garden_id,campaign,parcel_scope,ignore_parts,filters,last_request)
  values(p_id,p_garden,p_campaign,p_scope,p_ignore_parts,p_filters,request)
  on conflict(id) do update set revision=notebook_cadastral_rotations.revision+1,filters=excluded.filters,last_request=request
    where notebook_cadastral_rotations.garden_id=p_garden and notebook_cadastral_rotations.campaign=p_campaign and
      notebook_cadastral_rotations.parcel_scope=p_scope and notebook_cadastral_rotations.ignore_parts=p_ignore_parts returning revision into actual;
  if not found then raise exception 'rotation_conflict'; end if;
  delete from public.notebook_cadastral_rotation_cycles where rotation_id=p_id;
  insert into public.notebook_cadastral_rotation_cycles(garden_id,rotation_id,cadastral_parcel_id,cycle_id,snapshot)
  select p_garden,p_id,p.id,c.id,public.notebook_rotation_phase(p,c)
    from jsonb_array_elements(p_links) item
    join public.notebook_cadastral_assignments a on a.parcel_id=(item->>'parcelId')::uuid and a.cycle_id=(item->>'cycleId')::uuid and a.garden_id=p_garden
    join public.notebook_cadastral_parcels p on p.id=a.parcel_id join public.notebook_production_cycles c on c.id=a.cycle_id
    where (p_scope='' or c.parcel_id::text=p_scope) and (c.fields->>'start')::date<=make_date(p_campaign,12,31)
      and (c.fields->>'end')::date>=make_date(p_campaign,1,1);
  if (select count(*) from public.notebook_cadastral_rotation_cycles where rotation_id=p_id)<>jsonb_array_length(p_links)
    then raise exception 'invalid_rotation_link'; end if;
  return actual;
end $$;

create view public.notebook_rotation_register with (security_invoker=true) as
select r.id,r.garden_id,r.campaign,r.revision,jsonb_build_object('year',r.campaign::text,'parcel',r.parcel_scope,
  'ignoreParts',r.ignore_parts,'filters',r.filters,'phases',coalesce((
    select jsonb_agg(l.snapshot order by l.snapshot->>'start',l.cycle_id,l.cadastral_parcel_id)
    from public.notebook_cadastral_rotation_cycles l where l.rotation_id=r.id),'[]')) as payload
from public.notebook_cadastral_rotations r;
revoke all on public.notebook_rotation_register from public,anon,authenticated;
grant select on public.notebook_rotation_register to authenticated;
