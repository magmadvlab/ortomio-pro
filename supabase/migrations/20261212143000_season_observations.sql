-- Append-only operator observations. No stock, execution or task side effects.
create table public.season_observations(
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  source_table text not null,
  source_id uuid not null,
  author uuid not null default auth.uid(),
  observed_at timestamptz not null default now(),
  proposal text not null check(length(proposal) between 1 and 1500),
  decision text not null check(decision in ('verificare','accettata','esclusa')),
  outcome text not null check(length(btrim(outcome)) between 1 and 500),
  unique(garden_id,source_table,source_id,author,decision,outcome)
);
alter table public.season_observations enable row level security;
revoke all on public.season_observations from public,anon,authenticated;
grant select,insert(garden_id,source_table,source_id,proposal,decision,outcome)
 on public.season_observations to authenticated;
create policy read_observation on public.season_observations for select to authenticated
using (exists(select from public.gardens g where g.id=season_observations.garden_id and g.user_id=auth.uid()));
create policy add_observation on public.season_observations for insert to authenticated
with check (author=auth.uid() and exists(select from public.gardens g where g.id=season_observations.garden_id and g.user_id=auth.uid())
and case source_table
 when 'watering_logs' then exists(select from public.watering_logs x where x.id=source_id and x.garden_id=season_observations.garden_id and x.completed)
 when 'treatment_register' then exists(select from public.treatment_register x where x.id=source_id and x.garden_id=season_observations.garden_id and x.voided_at is null)
 when 'fertilizer_application_logs' then exists(select from public.fertilizer_application_logs x where (x.id=source_id or x.notebook_operation_id=source_id) and x.garden_id=season_observations.garden_id)
 when 'notebook_operation_records' then exists(select from public.notebook_operation_records x where x.id=source_id and x.garden_id=season_observations.garden_id)
 when 'harvest_logs' then exists(select from public.harvest_logs x where x.id=source_id and x.garden_id=season_observations.garden_id)
 else false end);
