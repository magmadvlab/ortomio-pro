alter table public.notebook_irrigation_areas add column revision bigint not null default 1,add column last_request jsonb;
alter function public.save_notebook_irrigation_area(uuid,smallint,jsonb,jsonb) rename to save_notebook_irrigation_area_checked;
revoke all on function public.save_notebook_irrigation_area_checked(uuid,smallint,jsonb,jsonb) from public,anon,authenticated;

create function public.save_notebook_irrigation_area(p_garden uuid,p_campaign smallint,p_area jsonb,p_cycles jsonb,p_revision bigint default 0)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  target uuid:=(p_area->>'id')::uuid; actual bigint; previous jsonb;
  request jsonb:=jsonb_build_array(p_campaign,p_area); canonical jsonb;
begin
  perform public.lock_notebook_register(p_garden,p_revision,'irrigation');
  select a.revision,a.last_request into actual,previous from public.notebook_irrigation_areas a where a.garden_id=p_garden and a.id=target;
  if public.notebook_revision_replay(p_revision,actual,request,previous) then return target; end if;
  if jsonb_typeof(p_area->'unitIds') is distinct from 'array' or jsonb_typeof(p_cycles) is distinct from 'array' then raise exception 'invalid_cycles'; end if;
  perform 1 from public.notebook_production_cycles where garden_id=p_garden and id in (select value::uuid from jsonb_array_elements_text(p_area->'unitIds')) order by id for share;
  select jsonb_agg(public.notebook_cycle_payload(c) order by c.id) into canonical from public.notebook_production_cycles c
    where c.garden_id=p_garden and c.id in (select value::uuid from jsonb_array_elements_text(p_area->'unitIds'));
  if jsonb_array_length(canonical) is distinct from jsonb_array_length(p_area->'unitIds') then raise exception 'invalid_cycles'; end if;
  perform public.save_notebook_irrigation_area_checked(p_garden,p_campaign,p_area,canonical);
  update public.notebook_irrigation_areas set revision=coalesce(actual,0)+1,last_request=request where id=target and garden_id=p_garden;
  return target;
end $$;
revoke all on function public.save_notebook_irrigation_area(uuid,smallint,jsonb,jsonb,bigint) from public,anon;
grant execute on function public.save_notebook_irrigation_area(uuid,smallint,jsonb,jsonb,bigint) to authenticated;
