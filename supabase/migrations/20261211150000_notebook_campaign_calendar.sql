alter table public.notebook_settings add column campaign_start text not null default '01-01'
  check (campaign_start in ('01-01','11-01','11-11','05-15'));
