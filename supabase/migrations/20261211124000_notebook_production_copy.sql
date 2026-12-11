-- Receipts and import history belong to the same all-campaign owner backup.
alter function public.notebook_private_copy(uuid,uuid) rename to notebook_private_copy_registers;
revoke all on function public.notebook_private_copy_registers(uuid,uuid) from public,anon,authenticated,service_role;

create function public.notebook_private_copy(p_garden uuid,p_owner uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_set(base,'{shared}',(base->'shared') || jsonb_build_object(
    'notebook_production_receipts',(select coalesce(jsonb_agg(r order by r.id),'[]') from public.notebook_production_receipts r where r.garden_id=p_garden),
    'notebook_crop_plan_imports',(select coalesce(jsonb_agg(i order by i.id),'[]') from public.notebook_crop_plan_imports i where i.garden_id=p_garden),
    'notebook_settings',(select coalesce(jsonb_agg(s),'[]') from public.notebook_settings s where s.garden_id=p_garden)))
  from public.notebook_private_copy_registers(p_garden,p_owner) as base;
$$;
revoke all on function public.notebook_private_copy(uuid,uuid) from public,anon,authenticated;
grant execute on function public.notebook_private_copy(uuid,uuid) to service_role;

create function public.keep_notebook_production_history() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from auth.users where id=old.user_id) and
    (exists(select from public.notebook_production_receipts where garden_id=old.id)
    or exists(select from public.notebook_crop_plan_imports where garden_id=old.id))
  then raise exception 'garden_history_requires_archive'; end if;
  return old;
end $$;
revoke all on function public.keep_notebook_production_history() from public,anon,authenticated;
create trigger keep_notebook_production_history before delete on public.gardens
for each row execute function public.keep_notebook_production_history();
