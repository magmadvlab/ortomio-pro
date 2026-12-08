-- Reg. (UE) 2023/564, allegato: metodo di identificazione dell'area e tipo di superficie.
-- Migrazione additiva: le righe esistenti restano valide (colonne null) e il registro le segnala come incomplete.
alter table public.treatment_register
  add column if not exists area_identification_method text,
  add column if not exists surface_type text;

alter table public.treatment_register
  drop constraint if exists treatment_register_area_identification_method_check,
  add constraint treatment_register_area_identification_method_check
    check (area_identification_method is null
      or area_identification_method in ('catastale','geospaziale_pac','gps','altro')),
  drop constraint if exists treatment_register_surface_type_check,
  add constraint treatment_register_surface_type_check
    check (surface_type is null
      or surface_type in ('agricola','ricreativa','ferroviaria','non_coltivata','serra'));

comment on column public.treatment_register.area_identification_method is
  'Art. 1 par. 2 Reg. UE 2023/564: metodo con cui è identificata l''area trattata';
comment on column public.treatment_register.surface_type is
  'Allegato Reg. UE 2023/564: tipo di superficie trattata';
