-- Preserve the existing reconciliation, transfer and retry checks. The garden
-- lock also serializes changes to the stock setting. A manual line's UUID is
-- only a snapshot key, never a reference to an inventory record.
do $$
declare
  body text := pg_get_functiondef('public.register_notebook_fertilization_reconciled(jsonb,jsonb)'::regprocedure);
  anchor text;
begin
  anchor := 'select * into stock from public.fertilizer_inventory';
  if strpos(body,anchor)=0 then raise exception 'Missing fertilizer lookup'; end if;
  body := replace(body,anchor,$change$if product ? 'manualName' then
      if p_labels is not null or not exists(select from public.notebook_settings where garden_id=garden and not stock_management_enabled)
        or jsonb_typeof(product->'manualName') is distinct from 'string'
        or length(btrim(product->>'manualName')) not between 1 and 200
        then raise exception 'manual_fertilizer_unavailable'; end if;
      stock := null;
      stock.id := (product->>'inventoryId')::uuid;
      stock.fertilizer_name := btrim(product->>'manualName');
      stock.quantity_unit := product->>'unit';
    else
      $change$ || anchor);
  anchor := 'product_rows := product_rows || (jsonb_build_object';
  if strpos(body,anchor)=0 then raise exception 'Missing fertilizer snapshot'; end if;
  body := replace(body,anchor,$change$end if;
    product_rows := product_rows || (case when product ? 'manualName'
      then jsonb_build_object('manualName',stock.fertilizer_name) else '{}'::jsonb end || jsonb_build_object$change$);
  anchor := 'details := jsonb_build_object(''productionUnits''';
  if strpos(body,anchor)=0 then raise exception 'Missing fertilizer details'; end if;
  body := replace(body,anchor,$change$details := jsonb_build_object('stockDebited',
    not exists(select from public.notebook_settings where garden_id=garden and not stock_management_enabled),'productionUnits'$change$);
  anchor := 'from jsonb_array_elements(product_rows) x(p) join public.fertilizer_inventory s on s.id=(p->>''inventoryId'')::uuid';
  if strpos(body,anchor)=0 or strpos(body,'::numeric,s.quantity_unit,')=0 then raise exception 'Missing fertilizer log'; end if;
  body := replace(body,anchor,$change$from jsonb_array_elements(product_rows) x(p) left join public.fertilizer_inventory s
      on not (p ? 'manualName') and s.id=(p->>'inventoryId')::uuid and s.garden_id=garden and s.user_id=owner_id$change$);
  execute replace(body,'::numeric,s.quantity_unit,','::numeric,p->>''unit'',');
end $$;

-- Only skip the reversal for operations explicitly recorded without a debit.
-- A later settings change must not generate a fictitious deposit.
do $$
declare
  body text := pg_get_functiondef('public.void_notebook_fertilization(uuid,uuid,text)'::regprocedure);
  anchor text := 'perform public.require_notebook_stock(p_garden,''fertilizzanti'');';
begin
  if strpos(body,anchor)=0 then raise exception 'Missing stock check'; end if;
  execute replace(body,anchor,$change$if head.notebook_details->>'stockDebited'='false' then
    update public.fertilizer_application_logs set voided_at=now(),void_reason=reason
      where garden_id=p_garden and notebook_operation_id=p_operation and user_id=auth.uid();
    return;
  end if;
  $change$ || anchor);
end $$;
