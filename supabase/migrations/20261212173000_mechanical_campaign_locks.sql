-- Freeze the original boundaries even if the notebook calendar later changes.
create table public.mechanical_campaign_locks (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  primary key (garden_id,starts_on),
  check (ends_on>=starts_on)
);
alter table public.mechanical_campaign_locks enable row level security;
revoke all on public.mechanical_campaign_locks from anon,authenticated;
grant select on public.mechanical_campaign_locks to authenticated;
create policy read_own_locks on public.mechanical_campaign_locks for select to authenticated
using (exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.set_mechanical_campaign_lock(p_garden uuid,p_start date,p_closed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare calendar text; last_day date;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found or p_closed is null or p_start is null then raise exception 'garden_unavailable'; end if;
  if not p_closed then
    delete from public.mechanical_campaign_locks where garden_id=p_garden and starts_on=p_start;
    return;
  end if;
  select campaign_start into calendar from public.notebook_settings where garden_id=p_garden;
  if to_char(p_start,'MM-DD')<>coalesce(calendar,'01-01') then raise exception 'calendar_changed'; end if;
  last_day := (p_start+interval '1 year')::date-1;
  if exists(select from public.mechanical_campaign_locks where garden_id=p_garden
    and starts_on<>p_start and starts_on<=last_day and ends_on>=p_start)
    then raise exception 'overlapping_campaign'; end if;
  insert into public.mechanical_campaign_locks values(p_garden,p_start,last_day) on conflict do nothing;
end $$;
revoke all on function public.set_mechanical_campaign_lock(uuid,date,boolean) from public,anon;
grant execute on function public.set_mechanical_campaign_lock(uuid,date,boolean) to authenticated;

create function public.guard_mechanical_campaign() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Same ordering as the closure RPC. Check both dates to prevent moving a locked row.
  perform 1 from public.gardens where id in (old.garden_id,new.garden_id) order by id for share;
  if exists(select from public.mechanical_campaign_locks where
    (garden_id=old.garden_id and old.work_date between starts_on and ends_on)
    or (garden_id=new.garden_id and new.work_date between starts_on and ends_on))
    then raise exception 'mechanical_campaign_closed'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger guard_mechanical_campaign before insert or update or delete on public.mechanical_work_register
for each row execute function public.guard_mechanical_campaign();
notify pgrst,'reload schema';
