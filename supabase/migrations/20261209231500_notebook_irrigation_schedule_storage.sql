-- Restore only the schedule relation on installations with the original irrigation schema.
-- Installations that already provide schedules retain their existing table and policies.
do $$
begin
  if to_regclass('public.irrigation_schedules') is not null then return; end if;
CREATE TABLE IF NOT EXISTS public.irrigation_schedules (
  id UUID DEFAULT pg_catalog.gen_random_uuid() PRIMARY KEY,
  zone_id UUID NOT NULL REFERENCES public.irrigation_zones(id) ON DELETE CASCADE,
  system_id UUID REFERENCES public.irrigation_systems(id) ON DELETE SET NULL,

  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,

  -- Schedule type and timing
  schedule_type TEXT CHECK (schedule_type IN ('daily', 'weekly', 'interval', 'conditional')) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,

  -- Daily/Weekly scheduling
  days_of_week INTEGER[], -- 0=Sunday, 1=Monday, etc.
  time_slots TIME[], -- array of start times
  duration_minutes INTEGER NOT NULL,

  -- Interval scheduling
  frequency_days INTEGER,
  last_execution_date DATE,
  next_execution_date DATE,

  -- Conditional triggers
  weather_conditions TEXT[], -- conditions that enable/disable
  soil_moisture_threshold_min DECIMAL(5,2),
  soil_moisture_threshold_max DECIMAL(5,2),
  temperature_threshold_min DECIMAL(4,1),
  temperature_threshold_max DECIMAL(4,1),

  -- Rain delay settings
  rain_delay_hours INTEGER DEFAULT 24,
  rain_threshold_mm DECIMAL(5,2) DEFAULT 5,

  -- Override settings
  allow_manual_override BOOLEAN DEFAULT TRUE,
  priority_level INTEGER DEFAULT 1, -- 1=low, 5=high

  -- Seasonal adjustments
  seasonal_adjustment_percentage DECIMAL(5,2) DEFAULT 100,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

  alter table public.irrigation_schedules enable row level security;
  revoke all on public.irrigation_schedules from public, anon, authenticated;
  grant select,insert,update,delete on public.irrigation_schedules to authenticated;
  create index notebook_irrigation_schedule_zone on public.irrigation_schedules(zone_id);

  create policy notebook_schedule_read on public.irrigation_schedules for select to authenticated
    using (exists(select 1 from public.irrigation_zones z join public.gardens g on g.id=z.garden_id
      where z.id=irrigation_schedules.zone_id and g.user_id=auth.uid()));
  create policy notebook_schedule_insert on public.irrigation_schedules for insert to authenticated
    with check (exists(select 1 from public.irrigation_zones z join public.gardens g on g.id=z.garden_id
      where z.id=irrigation_schedules.zone_id and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null
      and (irrigation_schedules.system_id is null or z.system_id=irrigation_schedules.system_id)));
  create policy notebook_schedule_update on public.irrigation_schedules for update to authenticated
    using (exists(select 1 from public.irrigation_zones z join public.gardens g on g.id=z.garden_id
      where z.id=irrigation_schedules.zone_id and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null))
    with check (exists(select 1 from public.irrigation_zones z join public.gardens g on g.id=z.garden_id
      where z.id=irrigation_schedules.zone_id and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null
      and (irrigation_schedules.system_id is null or z.system_id=irrigation_schedules.system_id)));
  create policy notebook_schedule_delete on public.irrigation_schedules for delete to authenticated
    using (exists(select 1 from public.irrigation_zones z join public.gardens g on g.id=z.garden_id
      where z.id=irrigation_schedules.zone_id and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null));
end $$;
