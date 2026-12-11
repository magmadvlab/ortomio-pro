create function public.capture_notebook_cadastre_archive(p_garden uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare rows jsonb; raw text; source_key text; snap uuid;
begin
  if to_regclass('public.notebook_cadastre_legacy_archive') is null then return null; end if;
  perform public.lock_notebook_register(p_garden,0,'gardens');
  if not exists(select from public.gardens where id=p_garden and user_id=auth.uid()) then raise exception 'source_owner_required'; end if;
  select jsonb_agg(parcel_data order by id) into rows from public.notebook_cadastre_legacy_archive where garden_id=p_garden;
  if rows is null then return null; end if;
  raw:=rows::text;
  source_key:='ortomio:qdc:cycles:v1:["'||auth.uid()::text||'","'||p_garden::text||'"]:cadastre';
  snap:=public.capture_notebook_legacy(p_garden,source_key,raw,encode(sha256(convert_to(raw,'UTF8')),'hex'));
  return jsonb_build_object('snapshot',snap,'count',jsonb_array_length(rows));
end $$;
revoke all on function public.capture_notebook_cadastre_archive(uuid) from public,anon;
grant execute on function public.capture_notebook_cadastre_archive(uuid) to authenticated;
