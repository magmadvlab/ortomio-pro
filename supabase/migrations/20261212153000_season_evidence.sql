-- Only explicit references. Never infer an episode by proximity or expose file URLs.
-- linked_operation_id on plant_photos references the legacy plant_operations.
-- Link a modern share separately and require explicit confirmation.
create table public.season_photo_links(
  garden_id uuid not null references public.gardens(id) on delete cascade,
  photo_id uuid not null references public.plant_photos(id) on delete cascade,
  share_id uuid not null references public.individual_plant_operations(id) on delete cascade,
  author uuid not null default auth.uid(),
  recorded_at timestamptz not null default now(),
  primary key(photo_id,share_id)
);
alter table public.season_photo_links enable row level security;
revoke all on public.season_photo_links from public,anon,authenticated;
grant select,insert(garden_id,photo_id,share_id),delete on public.season_photo_links to authenticated;
create policy manage_season_links on public.season_photo_links for all to authenticated
using (exists(select from public.gardens g where g.id=season_photo_links.garden_id and g.user_id=auth.uid()))
with check (author=auth.uid() and exists(
  select from public.gardens g join public.individual_plant_operations o on o.garden_id=g.id
  join public.plant_photos p on p.garden_id=g.id and p.plant_id::text=o.plant_id
  where g.user_id=auth.uid() and g.id=season_photo_links.garden_id and p.id=photo_id and o.id=share_id
    and o.parent_operation_table in ('watering_logs','fertilizer_application_logs','treatment_register')
    and (p.field_row_id is null or p.field_row_id=o.recorded_field_row_id)
));
create or replace view public.season_evidence with (security_invoker=true) as
with acts as (
 select garden_id,id,'treatment_register' as source_table,task_id from public.treatment_register where voided_at is null
 union all select garden_id,id,'watering_logs',task_id from public.watering_logs where completed
 union all select garden_id,id,'fertilizer_application_logs',task_id from public.fertilizer_application_logs
)
select a.garden_id,a.source_table,a.id as source_id,c.id as evidence_id,'Consulto' as label,c.date::date as event_day
from acts a join public.agronomist_consultations c on c.garden_id=a.garden_id and c.task_id=a.task_id and c.user_id=auth.uid()
union all
select a.garden_id,a.source_table,a.id,p.id,'Foto della pianta',p.captured_at::date
from acts a join public.individual_plant_operations o on o.garden_id=a.garden_id and o.parent_operation_id=a.id
  and o.parent_operation_table=a.source_table
join public.season_photo_links l on l.garden_id=a.garden_id and l.share_id=o.id
join public.plant_photos p on p.garden_id=a.garden_id and p.id=l.photo_id and p.plant_id::text=o.plant_id
where exists(select from public.gardens g where g.id=a.garden_id and g.user_id=auth.uid());
revoke all on public.season_evidence from public,anon;
grant select on public.season_evidence to authenticated;
create view public.season_photo_choices with (security_invoker=true) as
select o.garden_id,o.parent_operation_table,o.parent_operation_id,o.id as share_id,
 p.id as photo_id,p.plant_id,p.plant_code,p.captured_at,p.photo_type,(l.photo_id is not null) as linked
from public.individual_plant_operations o join public.plant_photos p
  on p.garden_id=o.garden_id and p.plant_id::text=o.plant_id
  and (p.field_row_id is null or p.field_row_id=o.recorded_field_row_id)
left join public.season_photo_links l on l.garden_id=o.garden_id and l.share_id=o.id and l.photo_id=p.id
where o.parent_operation_table in ('watering_logs','fertilizer_application_logs','treatment_register')
and exists(select from public.gardens g where g.id=o.garden_id and g.user_id=auth.uid());
revoke all on public.season_photo_choices from public,anon;
grant select on public.season_photo_choices to authenticated;
