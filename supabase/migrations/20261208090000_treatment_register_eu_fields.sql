-- Registro trattamenti: campi richiesti dal registro elettronico (Reg. UE 2023/564).
-- 1) unità di dose del modulo (rate) accanto ai totali; 2) ora, operatore, avversità; 3) n. autorizzazione prodotto.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.treatment_register'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%dosage_unit%'
  loop
    execute format('alter table public.treatment_register drop constraint %I', c);
  end loop;
end $$;

alter table public.treatment_register
  add constraint treatment_register_dosage_unit_check
  check (dosage_unit is null or dosage_unit in
    ('ml','g','kg','L','ml_per_liter','g_per_liter','g_per_sqm','kg_per_ha','l_per_ha'));

alter table public.treatment_register
  add column if not exists application_time time,
  add column if not exists target_pest text,
  add column if not exists operator_id text;

alter table public.treatment_products
  add column if not exists registration_number text;
