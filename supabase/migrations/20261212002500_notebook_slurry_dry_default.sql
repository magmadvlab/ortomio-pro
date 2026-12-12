alter table public.notebook_settings
  add column default_slurry_dry boolean not null default false;

create or replace function public.notebook_slurry_snapshot(product jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare analysis jsonb := product->'slurryDryAnalysis'; field text; val jsonb;
begin
  if product ? 'liquidSlurry' and jsonb_typeof(product->'liquidSlurry') <> 'boolean' then
    raise exception 'invalid_slurry_analysis';
  end if;
  if analysis is null then
    if product->'liquidSlurry' = 'true'::jsonb then return '{"liquidSlurry":true}'::jsonb; end if;
    return '{}'::jsonb;
  end if;
  if jsonb_typeof(analysis) <> 'object' then raise exception 'invalid_slurry_analysis'; end if;
  for field,val in select * from jsonb_each(analysis) loop
    if field not in ('dryPercent','densityKgL','nitrogen','phosphorus','potassium')
      or jsonb_typeof(val)<>'number' then raise exception 'invalid_slurry_analysis'; end if;
    if (field='densityKgL' and (val::text)::numeric<=0) or
      (field<>'densityKgL' and (val::text)::numeric not between 0 and 100)
      then raise exception 'invalid_slurry_analysis'; end if;
  end loop;
  return jsonb_build_object('slurryDryAnalysis',analysis);
end $$;
