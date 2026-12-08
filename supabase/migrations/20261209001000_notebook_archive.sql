-- Conserva gli ID e le FK dell'intero Quaderno, anche dopo l'ultimo orto attivo.
alter table public.gardens add column if not exists archived_at timestamptz;

create or replace function public.archive_garden(p_garden_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare archived timestamptz;
begin
  select archived_at into archived from public.gardens
    where id=p_garden_id and user_id=auth.uid() for update;
  if not found then raise insufficient_privilege using message='garden_unavailable'; end if;
  if archived is not null then return; end if;
  update public.gardens set archived_at=clock_timestamp() where id=p_garden_id;
  update public.notebook_shares set revoked_at=clock_timestamp()
    where garden_id=p_garden_id and revoked_at is null;
end $$;
revoke all on function public.archive_garden(uuid) from public, anon, service_role;
grant execute on function public.archive_garden(uuid) to authenticated;

-- L'RPC esegue l'aggiornamento come proprietario della funzione. Il client
-- non può forzare lo stato né cambiare intestatario a un archivio.
create or replace function public.guard_garden_state()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' and old.archived_at is not null then
    raise exception 'archived_garden_read_only';
  end if;
  if new.archived_at is not null and current_user in ('authenticated','anon','service_role') then
    raise insufficient_privilege using message='use_archive_garden';
  end if;
  return new;
end $$;
drop trigger if exists guard_garden_state on public.gardens;
create trigger guard_garden_state before insert or update on public.gardens
  for each row execute function public.guard_garden_state();

-- L'accesso diretto via API non deve avviare le cancellazioni a cascata.
create or replace function public.guard_garden_history()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- In caso di chiusura account restano in vigore i vincoli preesistenti.
  if not exists(select from auth.users where id=old.user_id) then return old; end if;
  if old.archived_at is not null
    or exists(select from public.treatment_register where garden_id=old.id)
    or exists(select from public.fertilizer_application_logs where garden_id=old.id)
    or exists(select from public.watering_logs where garden_id=old.id)
    or exists(select from public.mechanical_work_register where garden_id=old.id)
    or exists(select from public.harvest_logs where garden_id=old.id)
    or exists(select from public.planting_batches where garden_id=old.id)
    or exists(select from public.garden_tasks where garden_id=old.id and completed and task_type in ('Sowing','Transplant'))
    then raise exception 'garden_history_requires_archive'; end if;
  return old;
end $$;
drop trigger if exists guard_garden_history on public.gardens;
create trigger guard_garden_history before delete on public.gardens
  for each row execute function public.guard_garden_history();

-- Le scritture sulle fonti prendono il lock prima di modificare lo storico.
-- FOR SHARE serializza anche con UPDATE che non cambia la chiave dell'orto.
create or replace function public.guard_notebook_archive()
returns trigger language plpgsql security definer set search_path='' as $$
declare source_id uuid; target_id uuid; g record;
begin
  if tg_op <> 'INSERT' then source_id := old.garden_id; end if;
  if tg_op <> 'DELETE' then target_id := new.garden_id; end if;
  for g in select id,archived_at from public.gardens where id in (source_id,target_id) order by id for share loop
    if g.archived_at is not null then raise exception 'archived_garden_read_only'; end if;
  end loop;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
do $$
declare src text;
begin
  foreach src in array array['treatment_register','fertilizer_application_logs','watering_logs',
    'mechanical_work_register','harvest_logs','planting_batches','garden_tasks','farm_parcels',
    'field_rows','nutrition_treatments','phyto_inventory'] loop
    execute format('drop trigger if exists guard_notebook_archive on public.%I',src);
    execute format('create trigger guard_notebook_archive before insert or update or delete on public.%I
      for each row execute function public.guard_notebook_archive()',src);
  end loop;
end $$;
drop trigger if exists guard_notebook_archive on public.notebook_shares;
create trigger guard_notebook_archive before insert on public.notebook_shares
  for each row execute function public.guard_notebook_archive();

create or replace function public.guard_registration_timestamp()
returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then new.created_at:=clock_timestamp();
  elsif new.created_at is distinct from old.created_at then raise exception 'immutable_registration_timestamp';
  end if;
  return new;
end $$;
drop trigger if exists enforce_registration_timestamp on public.treatment_register;
create trigger enforce_registration_timestamp before insert or update on public.treatment_register
  for each row execute function public.guard_registration_timestamp();

-- Le funzioni preesistenti usano nomi senza schema durante le rettifiche.
do $$
begin
  if to_regprocedure('public.check_treatment_certification_compliance()') is not null then
    alter function public.check_treatment_certification_compliance() set search_path=pg_catalog,public,pg_temp;
  end if;
  if to_regprocedure('public.validate_treatment_certification_compatibility(uuid,text,boolean)') is not null then
    alter function public.validate_treatment_certification_compatibility(uuid,text,boolean) set search_path=pg_catalog,public,pg_temp;
  end if;
end $$;
