alter table public.notebook_settings
  add column suggest_phyto_dose boolean not null default true;

alter table public.treatment_products
  alter column recommended_dosage drop not null;
