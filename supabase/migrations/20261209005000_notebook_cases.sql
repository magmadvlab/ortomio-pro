-- Una pratica per comunicazione e intervento. Le modifiche aggiungono versioni.
create table public.notebook_cases(
  id uuid primary key default gen_random_uuid(), garden_id uuid not null references public.gardens on delete cascade,
  campaign int not null check(campaign between 1900 and 2200), actor uuid not null default auth.uid(),
  case_id uuid not null, version int not null check(version>0), recorded_at timestamptz not null default clock_timestamp(),
  profile jsonb not null check(jsonb_typeof(profile)='object' and length(profile::text)<12000),
  assessment jsonb not null check(jsonb_typeof(assessment)='object' and length(assessment::text)<8000),
  unique(garden_id,campaign,case_id,version)
);
alter table public.notebook_cases enable row level security;
revoke all on public.notebook_cases from public,anon,authenticated;
grant select on public.notebook_cases to authenticated;
grant insert(garden_id,campaign,case_id,version,profile,assessment) on public.notebook_cases to authenticated;
create policy book_cases_owner on public.notebook_cases for all to authenticated
using (exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()))
with check (actor=auth.uid() and exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid() and archived_at is null));
create trigger case_archive_guard before insert on public.notebook_cases for each row execute function public.guard_notebook_archive();

create or replace function public.keep_notebook_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from auth.users where id=old.user_id) and
    (exists(select from public.notebook_history where garden_id=old.id)
      or exists(select from public.notebook_documents where garden_id=old.id)
      or exists(select from public.notebook_cases where garden_id=old.id))
    then raise exception 'garden_history_requires_archive'; end if;
  return old;
end $$;
