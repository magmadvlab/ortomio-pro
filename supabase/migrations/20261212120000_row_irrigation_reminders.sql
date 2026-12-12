-- A reminder is not an execution. No device actuation and no watering before confirmation.
create table public.row_irrigation_reminders (
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  field_row_id uuid not null references public.field_rows(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  started_at timestamptz not null default now(),
  planned_minutes integer not null check (planned_minutes between 1 and 1440),
  flow_lph numeric not null check (flow_lph > 0 and flow_lph <= 1000000),
  target_liters numeric not null check (target_liters > 0 and target_liters <= 1000000),
  basis text not null check (length(basis) between 1 and 600),
  actual_minutes integer check (actual_minutes between 0 and 1440),
  resolved_at timestamptz,
  log_id uuid unique,
  check ((resolved_at is null)=(actual_minutes is null)),
  check ((log_id is not null)=(coalesce(actual_minutes,0)>0))
);
create unique index row_irrigation_one_pending on public.row_irrigation_reminders(field_row_id) where resolved_at is null;
alter table public.row_irrigation_reminders enable row level security;
revoke all on public.row_irrigation_reminders from public,anon,authenticated;
grant select,insert(id,garden_id,field_row_id,planned_minutes,flow_lph,target_liters,basis)
  on public.row_irrigation_reminders to authenticated;
create policy read_own_reminders on public.row_irrigation_reminders for select to authenticated
using (user_id=auth.uid() and exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy start_own_reminders on public.row_irrigation_reminders for insert to authenticated
with check (user_id=auth.uid() and exists(
  select from public.field_rows r join public.gardens g on g.id=r.garden_id
  where r.id=row_irrigation_reminders.field_row_id and g.id=row_irrigation_reminders.garden_id
    and g.user_id=auth.uid() and r.is_active is not false
));

create function public.confirm_row_irrigation(p_id uuid,p_minutes integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  item public.row_irrigation_reminders;
  volume numeric;
begin
  if p_minutes is null or p_minutes not between 0 and 1440 then raise exception 'Durata non valida'; end if;
  select a.* into item from public.row_irrigation_reminders a
    join public.gardens g on g.id=a.garden_id
    join public.field_rows r on r.id=a.field_row_id and r.garden_id=g.id
    where a.id=p_id and g.user_id=auth.uid() and a.user_id=auth.uid() for update of a,g,r;
  if not found then raise insufficient_privilege; end if;
  if item.resolved_at is not null then
    if item.actual_minutes<>p_minutes then raise exception 'Promemoria già risolto'; end if;
    return item.log_id;
  end if;
  if p_minutes>0 then
    volume:=round(item.flow_lph*p_minutes/60,2);
    if volume<=0 then raise exception 'Volume insufficiente'; end if;
    insert into public.watering_logs(garden_id,field_row_id,date,watered_at,duration_minutes,liters_applied,
      method,completed,notes)
    values(item.garden_id,item.field_row_id,(item.started_at at time zone 'Europe/Rome')::date,
      item.started_at,p_minutes,volume,'Manual',true,
      'Irrigazione confermata. Litri stimati da '||item.flow_lph||' L/h. '||item.basis)
    returning id into item.log_id;
  end if;
  update public.row_irrigation_reminders set resolved_at=now(),actual_minutes=p_minutes,log_id=item.log_id where id=p_id;
  return item.log_id;
end $$;
revoke all on function public.confirm_row_irrigation(uuid,integer) from public,anon;
grant execute on function public.confirm_row_irrigation(uuid,integer) to authenticated;
