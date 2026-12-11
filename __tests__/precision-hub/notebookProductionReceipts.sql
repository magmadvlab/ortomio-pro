-- Run on a disposable database before applying the migration.
\set ON_ERROR_STOP on
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated;
create table public.gardens (id uuid primary key, user_id uuid not null, archived_at timestamptz);
grant select on public.gardens to authenticated;
insert into public.gardens values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', null);

\ir ../../supabase/migrations/20261209243000_notebook_production_receipts.sql

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
declare
  garden constant uuid := '00000000-0000-0000-0000-000000000001';
  receipt constant uuid := '00000000-0000-0000-0000-000000000003';
  payload constant jsonb := '{"date":"2026-01-03","supplier":"Azienda di prova","product":"Mais","lot_code":"LOT-10","document":"DDT 12","quantity":"22.5","unit":"kg"}';
begin
  if public.save_notebook_production_receipt(garden, receipt, payload) <> receipt
    or public.save_notebook_production_receipt(garden, receipt, payload) <> receipt
    then raise exception 'Salvataggio o ritentativo non riuscito'; end if;
  begin
    perform public.save_notebook_production_receipt(garden, '00000000-0000-0000-0000-000000000004',
      payload || '{"quantity":"0"}');
    raise exception 'Quantità nulla accettata';
  exception when check_violation then null;
  end;
end;
$$;

\connect :DBNAME
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from public.notebook_production_receipts) <> 1
    or not exists (select from public.notebook_production_receipts
      where received_on = '2026-01-03' and supplier = 'Azienda di prova' and product = 'Mais'
        and lot_code = 'LOT-10' and document = 'DDT 12' and quantity = 22.5 and unit = 'kg')
  then raise exception 'Seconda sessione: dati mancanti o duplicati'; end if;
end;
$$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000009';
do $$
begin
  if exists (select from public.notebook_production_receipts)
    then raise exception 'Partita visibile a un altro utente'; end if;
end;
$$;
