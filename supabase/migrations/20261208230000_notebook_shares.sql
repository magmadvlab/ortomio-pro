-- Art. 4 Reg. (UE) 2023/564: il contoterzista dà alla persona contraente accesso al registro.
-- Link di sola lettura, revocabile, con scadenza opzionale. Si salva solo l'hash SHA-256 del token.
create table if not exists public.notebook_shares (
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text check (label is null or length(btrim(label)) between 1 and 80),
  token_hash text not null unique check (char_length(token_hash)=64),
  expires_at timestamptz,
  revoked_at timestamptz,
  last_read_at timestamptz,
  read_count integer not null default 0 check (read_count>=0),
  created_at timestamptz not null default now()
);
create index if not exists idx_notebook_shares_owner on public.notebook_shares(user_id, garden_id);
alter table public.notebook_shares enable row level security;
revoke all on public.notebook_shares from public, anon, authenticated;
grant select on public.notebook_shares to authenticated;
drop policy if exists notebook_shares_owner on public.notebook_shares;
create policy notebook_shares_owner on public.notebook_shares for select to authenticated
  using (user_id=(select auth.uid()));
-- Scritture solo dal server (service role), che verifica la proprietà dell'orto.

alter table public.export_audit_log
  add column if not exists share_id uuid references public.notebook_shares(id) on delete set null;

-- Contatore di lettura, eseguibile solo dal server.
create or replace function public.touch_notebook_share(p_id uuid) returns void
language sql security definer set search_path='' as $$
  update public.notebook_shares set last_read_at=now(), read_count=read_count+1 where id=p_id;
$$;
revoke all on function public.touch_notebook_share(uuid) from public, anon, authenticated;
grant execute on function public.touch_notebook_share(uuid) to service_role;
