-- Run with psql as an authorized reviewer on an isolated copy. Scope to one
-- garden and date interval. No names, documents or credentials in the report.
-- psql -v garden_id=... -v first_day=2026-01-01 -v last_day=2026-12-31 -f ...
begin transaction isolation level repeatable read read only;
with entries as (
  select t.id,t.treatment_date,t.reason,t.inventory_id,t.inventory_used,t.operator_name,
    t.dosage_unit,t.mixture_liters,t.planner_execution_id,t.registration_number,
    p.id as plan,p.operator_name as planned_operator,p.treatment_type,p.catalog_registration_number
  from public.treatment_register t
  left join public.nutrition_treatments p on p.garden_id=t.garden_id and p.id::text=t.planner_execution_id
  where t.garden_id=:'garden_id'::uuid and t.voided_at is null
    and t.treatment_date between :'first_day'::date and :'last_day'::date
), findings as (
  select id,treatment_date as day,issue from entries
  cross join lateral unnest(array[
    case when planner_execution_id is not null and plan is null then 'piano non trovato' end,
    case when reason='preventive' and treatment_type in ('weed_control','growth_regulation') then 'categoria discordante' end,
    case when nullif(btrim(planned_operator),'') is not null and
      btrim(planned_operator) is distinct from btrim(operator_name) then 'esecutore discordante' end,
    case when catalog_registration_number is not null and
      ltrim(catalog_registration_number,'0') is distinct from ltrim(registration_number,'0') then 'numero discordante' end,
    case when dosage_unit in ('g_per_liter','ml_per_liter') and coalesce(mixture_liters,0)<=0 then 'volume mancante' end,
    case when inventory_id is not null and inventory_used is null then 'scarico da controllare' end
  ]) as flags(issue)
  where issue is not null
  union all
  select o.id,o.occurred_on,'ciclo assente o ambiguo'
  from public.notebook_operation_records o
  where o.garden_id=:'garden_id'::uuid and o.occurred_on between :'first_day'::date and :'last_day'::date
    and exists(select from unnest(o.parcel_ids) as u(id) where
      (select count(*) from public.notebook_production_cycles c where c.garden_id=o.garden_id and c.parcel_id=u.id
        and c.fields->>'start'<=o.occurred_on::text and c.fields->>'end'>=o.occurred_on::text)<>1)
)
select day,id,issue from findings order by day,id,issue;
rollback;
