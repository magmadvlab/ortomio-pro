-- Preserve the actual geometry and emitter configuration. Never project
-- current geometry back into undated history.
alter table public.season_presence add column field_context jsonb;
create function public.capture_season_field_context() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.source='field_rows' and new.reason<>'DELETE' then
    select jsonb_build_object('length',length_meters,'width',row_width_meters,
      'count',plant_count,'spacing',coalesce(plant_spacing_cm,plant_spacing),
      'line',irrigation_line,'zone',zone_id) into new.field_context
    from public.field_rows where garden_id=new.garden_id and id=new.entity;
  end if;
  return new;
end $$;
revoke all on function public.capture_season_field_context() from public,anon,authenticated;
create trigger snapshot_geometry before insert on public.season_presence
 for each row execute function public.capture_season_field_context();

create function public.season_geometry_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if (old.length_meters,old.row_width_meters,old.plant_count,old.plant_spacing_cm,
      old.plant_spacing,old.irrigation_line::text,old.zone_id)
     is distinct from
     (new.length_meters,new.row_width_meters,new.plant_count,new.plant_spacing_cm,
      new.plant_spacing,new.irrigation_line::text,new.zone_id) then
    perform public.note_presence('field_rows',to_jsonb(new),'GEOMETRY');
  end if;
  return null;
end $$;
revoke all on function public.season_geometry_changed() from public,anon,authenticated;
create trigger season_geometry after update on public.field_rows
 for each row execute function public.season_geometry_changed();
do $$ begin
  perform public.note_presence('field_rows',to_jsonb(f),'GEOMETRY') from public.field_rows f;
end $$;

-- Existing rows are linked through a view so repeated reconciliation cannot
-- add a second share. Missing historical evidence remains visible.
create view public.season_coverage with (security_invoker=true) as
with sources as (
 select garden_id,id,'watering_logs' as kind,date as day,field_row_id,liters_applied as amount,'L' as unit
 from public.watering_logs where completed
 union all select garden_id,id,'fertilizer_application_logs',application_date,field_row_id,
   case dosage_unit when 'g' then dosage/1000 when 'ml' then dosage/1000
    when 'kg' then dosage when 'L' then dosage when 'kg/ha' then dosage*area_applied/10000
    when 'L/ha' then dosage*area_applied/10000 end,
   case when dosage_unit in ('g','kg','kg/ha') then 'kg' else 'L' end from public.fertilizer_application_logs
 union all select garden_id,id,'treatment_register',treatment_date,field_row_id,
   case dosage_unit when 'g_per_sqm' then dosage*area_treated/1000
    when 'kg_per_ha' then dosage*area_treated/10000 when 'l_per_ha' then dosage*area_treated/10000
    when 'ml_per_liter' then dosage*mixture_liters/1000 when 'g_per_liter' then dosage*mixture_liters/1000
    when 'kg' then dosage when 'L' then dosage end,
   case when dosage_unit in ('g_per_sqm','kg_per_ha','g_per_liter','kg') then 'kg' else 'L' end
 from public.treatment_register where voided_at is null
)
select s.*, r.recipients,r.assigned,
 case when r.recipients=0 then 'nessuna quota'
      when r.uncertain then 'presenza da verificare'
      when s.amount is null or r.assigned is null then 'base di calcolo incompleta'
      when abs(s.amount-r.assigned)>0.000001 then 'quantità da riconciliare'
      else 'riconciliata' end as state
from sources s cross join lateral (
 select count(*) as recipients,
   case when bool_and(v.unit=s.unit and v.quantity is not null) then sum(v.quantity) end as assigned,
   bool_or(v.evidence<>'presenza documentata' or v.operation_date<>s.day) as uncertain
 from public.season_share_review v where v.garden_id=s.garden_id and v.parent_operation_id=s.id and v.parent_operation_table=s.kind
) r;
revoke all on public.season_coverage from public,anon;
grant select on public.season_coverage to authenticated;
