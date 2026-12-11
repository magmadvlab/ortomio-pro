alter table public.notebook_settings
  add column use_minimum_phyto_dose boolean not null default false;

alter table public.treatment_products
  add column minimum_dosage numeric,
  add column minimum_dosage_unit text,
  add constraint treatment_products_minimum_dose_check check (
    (minimum_dosage is null and minimum_dosage_unit is null)
    or (minimum_dosage is not null and minimum_dosage > 0 and minimum_dosage < 'Infinity'::numeric
        and minimum_dosage = round(minimum_dosage, 2)
        and minimum_dosage_unit is not null and minimum_dosage_unit in ('kg_per_ha', 'l_per_ha'))
  );
