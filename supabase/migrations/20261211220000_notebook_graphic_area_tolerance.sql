alter table public.notebook_settings
  add column graphic_area_tolerance numeric not null default 10
  check (graphic_area_tolerance between 0 and 100 and graphic_area_tolerance=round(graphic_area_tolerance,2));
