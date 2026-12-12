alter table public.mechanical_work_register add column if not exists updated_at timestamptz not null default now();
