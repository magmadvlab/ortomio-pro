-- Keep all original lines and the corresponding withdrawals for audit.
alter table public.fertilizer_application_logs
  add column voided_at timestamptz,
  add column void_reason text;

create function public.void_notebook_fertilization(p_garden uuid,p_operation uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare
  head public.fertilizer_application_logs;
  moves jsonb;
  reason text := btrim(p_reason);
begin
  if coalesce(length(reason),0) not between 1 and 150 then raise exception 'invalid_reason'; end if;
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'garden_unavailable'; end if;
  select * into head from public.fertilizer_application_logs
    where garden_id=p_garden and user_id=auth.uid() and id=p_operation and notebook_operation_id=p_operation for update;
  if not found or head.notebook_request is null then raise exception 'operation_unavailable'; end if;
  if head.voided_at is not null then return; end if;
  perform public.require_notebook_stock(p_garden,'fertilizzanti');
  select jsonb_agg(m.payload || jsonb_build_object('id',gen_random_uuid(),'reason','Carico',
    'notes','Storno fertilizzazione · '||reason,'reference',p_operation))
  into moves from public.fertilizer_application_logs l
  join public.notebook_fertilizer_movements m on m.id=l.id and m.garden_id=l.garden_id
  where l.garden_id=p_garden and l.notebook_operation_id=p_operation and l.user_id=auth.uid()
    and m.payload->>'reason'='Impiego' and m.payload->>'reference'=p_operation::text;
  if moves is null or jsonb_array_length(moves) is distinct from jsonb_array_length(head.notebook_request->'products')
    then raise exception 'incomplete_movements'; end if;
  perform public.post_notebook_fertilizers_reconciled(p_garden,moves);
  update public.fertilizer_application_logs set voided_at=now(),void_reason=reason
    where garden_id=p_garden and notebook_operation_id=p_operation and user_id=auth.uid();
end $$;
revoke all on function public.void_notebook_fertilization(uuid,uuid,text) from public,anon;
grant execute on function public.void_notebook_fertilization(uuid,uuid,text) to authenticated;

create function public.guard_fertilization_void() returns trigger language plpgsql set search_path='' as $$
begin
  if (new.voided_at is not null or new.void_reason is not null or
      (tg_op='UPDATE' and old.voided_at is not null))
    and current_user <> pg_get_userbyid((select proowner from pg_proc
      where oid='public.void_notebook_fertilization(uuid,uuid,text)'::regprocedure))
    then raise exception 'use_void_notebook_fertilization'; end if;
  return new;
end $$;
create trigger guard_fertilization_void before insert or update of voided_at,void_reason
on public.fertilizer_application_logs for each row execute function public.guard_fertilization_void();
create policy active_fertilizations on public.fertilizer_application_logs
  as restrictive for select to authenticated using (voided_at is null);
