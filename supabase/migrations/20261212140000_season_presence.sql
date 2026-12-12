-- Only observations from this migration onwards attest to actual occupancy.
create table public.season_presence (
  event_id bigint generated always as identity primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  source text not null,
  entity uuid not null,
  field_id uuid,
  bed_id uuid,
  position_no text,
  crop text,
  planted date,
  active boolean not null,
  observed_at timestamptz not null default clock_timestamp(),
  reason text not null,
  actor uuid default auth.uid()
);
create index season_presence_history on public.season_presence(garden_id,entity,event_id desc);
alter table public.season_presence enable row level security;
revoke all on public.season_presence from public,anon,authenticated;
grant select on public.season_presence to authenticated;
create policy presence_owner on public.season_presence for select to authenticated
using (exists(select from public.gardens g where g.id=season_presence.garden_id and g.user_id=auth.uid()));

create function public.note_presence(src text, j jsonb, why text) returns void
language sql security invoker set search_path='' as $$
 insert into public.season_presence(garden_id,source,entity,field_id,bed_id,position_no,crop,planted,active,reason)
 select (j->>'garden_id')::uuid,src,(j->>'id')::uuid,
   (case when src='field_rows' then j->>'id' else j->>'field_row_id' end)::uuid,
   coalesce(j->>'garden_row_id',j->>'row_id')::uuid,j->>'position_in_row',
   coalesce(j->>'cultivar',j->>'plant_name',j->>'variety'),
   greatest((j->>'planted_date')::date,(j->>'planting_date')::date,(j->>'transplant_date')::date),
   why not in ('DELETE','EXIT') and coalesce((j->>'is_active')::boolean,true)
     and coalesce(j->>'status','') not in ('harvested','dead'),why
 where exists(select from public.gardens where id=(j->>'garden_id')::uuid)
$$;
revoke all on function public.note_presence(text,jsonb,text) from public,anon,authenticated;

create function public.track_presence() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    perform public.note_presence(tg_table_name,to_jsonb(old),'DELETE');
  else
    if tg_op='UPDATE' then
      if not exists (select from unnest(array['garden_id','field_row_id','garden_row_id','row_id','position_in_row',
        'cultivar','plant_name','variety','planted_date','planting_date','transplant_date','is_active','status']) k
        where to_jsonb(old)->k is distinct from to_jsonb(new)->k) then return null; end if;
      if old.garden_id is distinct from new.garden_id then
        perform public.note_presence(tg_table_name,to_jsonb(old),'EXIT');
      end if;
    end if;
    perform public.note_presence(tg_table_name,to_jsonb(new),tg_op);
  end if;
  return null;
end $$;
revoke all on function public.track_presence() from public,anon,authenticated;

do $$ declare t text;
begin
  foreach t in array array['garden_plants','orchard_trees','vineyard_vines','field_rows'] loop
    execute format('create trigger season_track after insert or update or delete on public.%I for each row execute function public.track_presence()',t);
    execute format('select public.note_presence(%L,to_jsonb(p),''BASELINE'') from public.%I p',t,t);
  end loop;
end $$;

-- Runs after capture_plant_operation_scope (alphabetic trigger order).
create function public.guard_season_share() returns trigger language plpgsql security invoker set search_path='' as $$
declare
  d date;
  f uuid;
  b uuid;
  z uuid;
  p public.season_presence;
  today date:=(now() at time zone 'Europe/Rome')::date;
begin
  if tg_op='UPDATE' and old.parent_operation_table is not null and
    (new.parent_operation_table,new.parent_operation_id) is distinct from
    (old.parent_operation_table,old.parent_operation_id) then raise insufficient_privilege; end if;
  if new.parent_operation_table is null then return new; end if;
  case new.parent_operation_table
    when 'watering_logs' then
      select date,field_row_id,bed_row_id,zone_id into d,f,b,z from public.watering_logs
        where id=new.parent_operation_id and garden_id=new.garden_id and completed for update;
    when 'fertilizer_application_logs' then
      select application_date,field_row_id,bed_row_id,zone_id into d,f,b,z from public.fertilizer_application_logs
        where id=new.parent_operation_id and garden_id=new.garden_id for update;
    when 'treatment_register' then
      select treatment_date,field_row_id,bed_row_id,zone_id into d,f,b,z from public.treatment_register
        where id=new.parent_operation_id and garden_id=new.garden_id and voided_at is null for update;
    else return new;
  end case;
  if d is null or d>today or d is distinct from new.operation_date or
     (f is not null and f is distinct from new.recorded_field_row_id) or
     (b is not null and b is distinct from new.recorded_bed_row_id) or
     (f is null and b is null and not exists(select from public.field_rows r
        where r.garden_id=new.garden_id and r.id=new.recorded_field_row_id and r.zone_id=z))
    then raise exception 'Data o ambito della fonte non verificabili'; end if;

  select * into p from public.season_presence
    where garden_id=new.garden_id and entity=new.plant_id::uuid and source<>'field_rows'
    order by event_id desc limit 1;
  if p.event_id is null or not p.active or p.planted>d
    or p.field_id is distinct from new.recorded_field_row_id or p.bed_id is distinct from new.recorded_bed_row_id
    or (p.observed_at at time zone 'Europe/Rome')::date>d
    or (p.reason='UPDATE' and (p.observed_at at time zone 'Europe/Rome')::date=d)
    then raise exception 'Presenza storica incerta. Riconciliare prima di ripartire'; end if;
  return new;
end $$;
revoke all on function public.guard_season_share() from public,anon,authenticated;
create trigger season_share before insert or update on public.individual_plant_operations
  for each row execute function public.guard_season_share();

-- Preserve prior values only when a share actually changes.
create table public.season_share_versions (
  version_id bigint generated always as identity primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  share_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  actor uuid default auth.uid(),
  previous_value jsonb not null,
  reason text not null
);
alter table public.season_share_versions enable row level security;
revoke all on public.season_share_versions from public,anon,authenticated;
grant select on public.season_share_versions to authenticated;
create policy share_versions_owner on public.season_share_versions for select to authenticated
using (exists(select from public.gardens g where g.id=season_share_versions.garden_id and g.user_id=auth.uid()));
create function public.version_season_share() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.parent_operation_table is not null and
     (tg_op='DELETE' or (to_jsonb(old)-'updated_at') is distinct from (to_jsonb(new)-'updated_at'))
     and exists(select from public.gardens where id=old.garden_id) then
    insert into public.season_share_versions(garden_id,share_id,previous_value,reason)
      values(old.garden_id,old.id,to_jsonb(old),tg_op);
  end if;
  return null;
end $$;
revoke all on function public.version_season_share() from public,anon,authenticated;
create trigger season_versions after update or delete on public.individual_plant_operations
for each row execute function public.version_season_share();

create view public.season_share_review with (security_invoker=true) as
select o.garden_id,o.id,o.operation_date,o.parent_operation_table,o.parent_operation_id,o.plant_id,
 o.recorded_field_row_id,o.quantity,o.unit,
 case when p.event_id is null then 'presenza non documentata'
      when p.planted>o.operation_date or not p.active or p.field_id is distinct from o.recorded_field_row_id
        or p.bed_id is distinct from o.recorded_bed_row_id then 'posizione incoerente'
      when p.reason='UPDATE' and (p.observed_at at time zone 'Europe/Rome')::date=o.operation_date then 'passaggio nella stessa giornata'
      else 'presenza documentata' end as evidence
from public.individual_plant_operations o
left join lateral (
  select e.* from public.season_presence e where e.garden_id=o.garden_id and e.entity::text=o.plant_id
    and e.source<>'field_rows' and (e.observed_at at time zone 'Europe/Rome')::date<=o.operation_date
    order by e.event_id desc limit 1
) p on true
where o.parent_operation_table in ('watering_logs','fertilizer_application_logs','treatment_register');
revoke all on public.season_share_review from public,anon;
grant select on public.season_share_review to authenticated;
