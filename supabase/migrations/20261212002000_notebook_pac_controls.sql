alter table public.notebook_settings
  add column sra_control_enabled boolean not null default true,
  add column eco_control_enabled boolean not null default true;
