alter table public.notebook_settings
  add column stock_residue_threshold numeric not null default 0
  check (stock_residue_threshold >= 0 and stock_residue_threshold < 'Infinity'::numeric);
