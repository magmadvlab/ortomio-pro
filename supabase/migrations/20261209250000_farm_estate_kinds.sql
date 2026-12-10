alter table public.farm_estates
  add column kind text not null default 'podere'
  check (kind in ('isola_aziendale', 'podere', 'lotto'));

grant insert(kind), update(kind) on public.farm_estates to authenticated;
