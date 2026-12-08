-- I collegamenti precedenti senza perimetro non sono convertibili automaticamente.
alter table public.notebook_shares
  add column if not exists treatment_ids uuid[],
  add column if not exists period_from date,
  add column if not exists period_to date,
  add column if not exists read_window timestamptz,
  add column if not exists window_count integer not null default 0;
update public.notebook_shares set revoked_at=clock_timestamp()
  where revoked_at is null and (treatment_ids is null or period_from is null or period_to is null or expires_at is null);
alter table public.notebook_shares drop constraint if exists notebook_share_scope,
  add constraint notebook_share_scope check (revoked_at is not null or
    (period_from is not null and period_to is not null and period_from <= period_to
     and treatment_ids is not null and cardinality(treatment_ids) between 1 and 100
     and expires_at is not null and isfinite(expires_at) and expires_at <= created_at + interval '365 days 1 minute'));

-- Limite atomico per link, condiviso da tutte le istanze del server.
create or replace function public.allow_notebook_share_read(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare at_time timestamptz := clock_timestamp();
begin
  update public.notebook_shares
  set window_count = case when read_window > at_time - interval '1 minute' then window_count+1 else 1 end,
      read_window = case when read_window > at_time - interval '1 minute' then read_window else at_time end
  where id=p_id and revoked_at is null and expires_at > at_time and
    (read_window is null or read_window <= at_time - interval '1 minute' or window_count < 20);
  return found;
end $$;
revoke all on function public.allow_notebook_share_read(uuid) from public, anon, authenticated;
grant execute on function public.allow_notebook_share_read(uuid) to service_role;
