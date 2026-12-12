alter table public.irrigation_zones
  alter column system_id drop not null,
  alter column method drop not null,
  alter column flow_rate_lph drop not null,
  add column if not exists description text,
  add column if not exists is_active boolean not null default true;

drop policy if exists "Users can only access irrigation zones in their systems" on public.irrigation_zones;
create policy owned_irrigation_zone on public.irrigation_zones for all to authenticated
using (exists (select 1 from public.gardens g where g.id = irrigation_zones.garden_id and g.user_id = auth.uid())
  and (system_id is null or exists (select 1 from public.irrigation_systems s
    where s.id = irrigation_zones.system_id and s.garden_id = irrigation_zones.garden_id)));

drop policy if exists "Users can only access watering logs in their zones" on public.watering_logs;
create policy owned_zone_watering on public.watering_logs for all to authenticated
using (exists (select 1 from public.irrigation_zones z join public.gardens g on g.id=z.garden_id
  where z.id=watering_logs.zone_id and g.id=watering_logs.garden_id and g.user_id=auth.uid()));

create table public.manual_irrigation_plans (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.irrigation_zones(id) on delete cascade,
  planned_at timestamptz not null,
  liters numeric(12,2) not null check (liters > 0 and liters < 'Infinity'),
  minutes integer not null check (minutes > 0),
  unique (id,zone_id)
);
alter table public.manual_irrigation_plans enable row level security;
revoke all on public.manual_irrigation_plans from anon, authenticated;
grant select,insert on public.manual_irrigation_plans to authenticated;
create policy own_plans on public.manual_irrigation_plans for all to authenticated
using (exists (select 1 from public.irrigation_zones z join public.gardens g on g.id=z.garden_id
  where z.id=manual_irrigation_plans.zone_id and g.user_id=auth.uid()));

-- A single insert records execution. Concurrent confirmations cannot double count.
alter table public.watering_logs
  add column manual_plan_id uuid unique,
  add constraint watering_plan_zone foreign key (manual_plan_id,zone_id)
    references public.manual_irrigation_plans(id,zone_id) on delete cascade,
  add constraint manual_execution_values check (manual_plan_id is null or
    (zone_id is not null and completed is true and method='Manual'
      and liters_applied > 0 and liters_applied < 'Infinity' and duration_minutes > 0));
notify pgrst, 'reload schema';
