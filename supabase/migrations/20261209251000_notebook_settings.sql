create table public.notebook_settings (
  garden_id uuid primary key references public.gardens(id) on delete cascade,
  print_water boolean not null default true,
  sqnpi_sra01_heading boolean not null default false
);

alter table public.notebook_settings enable row level security;
revoke all on public.notebook_settings from public, anon, authenticated;
grant select, insert, update on public.notebook_settings to authenticated;
grant select on public.notebook_settings to service_role;
create policy notebook_settings_owner on public.notebook_settings to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()))
  with check(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid() and g.archived_at is null));
