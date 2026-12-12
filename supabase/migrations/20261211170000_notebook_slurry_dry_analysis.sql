-- Capture the laboratory analysis on each product in the existing immutable
-- operation snapshot, within the same transaction as stock and application.
create function public.notebook_slurry_snapshot(product jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare analysis jsonb := product->'slurryDryAnalysis'; field text; val jsonb;
begin
  if analysis is null then return '{}'::jsonb; end if;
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
revoke all on function public.notebook_slurry_snapshot(jsonb) from public,anon,authenticated;

do $$
declare
  definition text:=pg_get_functiondef('public.register_notebook_fertilization_reconciled(jsonb,jsonb)'::regprocedure);
  original text:=$old$'quantity',product->'quantity','unit',stock.quantity_unit);$old$;
begin
  if strpos(definition,original)=0 then raise exception 'unexpected_fertilization_definition'; end if;
  definition := replace(definition,'product_rows || jsonb_build_object(','product_rows || (jsonb_build_object(');
  execute replace(definition,original,$new$'quantity',product->'quantity','unit',stock.quantity_unit)
    || public.notebook_slurry_snapshot(product));$new$);
end $$;
