-- Associazioni storiche tra revisioni del trattamento e rilievi dello stesso orto.
alter table public.treatment_register
  add constraint notebook_treatment_garden_id_key unique (garden_id, id);
alter table public.notebook_monitoring_readings
  add constraint notebook_reading_garden_id_day_key unique (garden_id, id, observed_on);

create table public.notebook_treatment_readings (
  id uuid primary key,
  garden_id uuid not null,
  treatment_id uuid not null,
  treatment_revision integer not null check (treatment_revision >= 0),
  treated_on date not null,
  reading_id uuid not null,
  observed_on date not null check (observed_on <= treated_on),
  unique (treatment_id, treatment_revision, reading_id),
  foreign key (garden_id, treatment_id) references public.treatment_register(garden_id, id) on delete cascade,
  foreign key (garden_id, reading_id, observed_on)
    references public.notebook_monitoring_readings(garden_id, id, observed_on) on delete cascade
);
alter table public.notebook_treatment_readings enable row level security;
create policy read_treatment_readings on public.notebook_treatment_readings for select to authenticated
  using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
revoke all on public.notebook_treatment_readings from public, anon, authenticated;
grant select on public.notebook_treatment_readings to authenticated;
