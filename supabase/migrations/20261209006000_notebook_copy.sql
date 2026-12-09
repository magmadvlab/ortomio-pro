-- La copia privata include tutte le campagne dell'orto. Riservata al server autenticato.
create function public.notebook_private_copy(p_garden uuid,p_owner uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'data',public.notebook_snapshot(p_garden,p_owner,false),
    'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.seq) from public.notebook_history h where h.garden_id=g.id),'[]'),
    'revisions',coalesce((select jsonb_agg(to_jsonb(r) order by r.treatment_id,r.revision)
      from public.treatment_register_revisions r join public.treatment_register t on t.id=r.treatment_id
      where t.garden_id=g.id and t.user_id=p_owner),'[]'),
    'imports',coalesce((select jsonb_agg(to_jsonb(i) order by i.external_id) from public.notebook_imports i where i.garden_id=g.id),'[]'),
    'cases',coalesce((select jsonb_agg(to_jsonb(c) order by c.case_id,c.version) from public.notebook_cases c where c.garden_id=g.id),'[]'),
    'documents',coalesce((select jsonb_agg(to_jsonb(d)-'path' order by d.id) from public.notebook_documents d where d.garden_id=g.id),'[]'))
  from public.gardens g where g.id=p_garden and g.user_id=p_owner
$$;
revoke all on function public.notebook_private_copy(uuid,uuid) from public,authenticated,anon;
grant execute on function public.notebook_private_copy(uuid,uuid) to service_role;
alter table public.export_audit_log drop constraint if exists export_audit_log_format_check,
  add constraint export_audit_log_format_check check (format in ('csv','pdf','json','zip'));
-- Anche eventuali policy permissive di altri moduli devono escludere questo bucket.
create policy notebook_server_only on storage.objects as restrictive for all to authenticated,anon
  using(bucket_id<>'notebook-private') with check(bucket_id<>'notebook-private');
