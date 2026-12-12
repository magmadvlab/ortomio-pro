-- Only explicit references. Never infer an episode by proximity or expose file URLs.
create view public.season_evidence with (security_invoker=true) as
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
join public.plant_photos p on p.garden_id=a.garden_id and p.linked_operation_id=o.id and p.plant_id::text=o.plant_id
where exists(select from public.gardens g where g.id=a.garden_id and g.user_id=auth.uid());
revoke all on public.season_evidence from public,anon;
grant select on public.season_evidence to authenticated;
