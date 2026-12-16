-- Keep the existing revision, author, reason and idempotency checks. The head
-- movement owns the evidence for its products, keyed by immutable movement ID.
do $$
declare
  body text:=pg_get_functiondef('public.save_notebook_detail(uuid,text,uuid,bigint,uuid,text,jsonb)'::regprocedure);
  anchor text:='then raise exception ''unknown_detail''; end if;';
begin
  if position('invalid_nitrate_review' in body)>0 then return; end if;
  if position(anchor in body)=0 or position('work_area_key' in body)=0 then
    raise exception 'missing_detail_validation';
  end if;
  execute replace(body,anchor,$rule$
    and (p_table='harvest_logs' and k='harvestParcel' and entry->>'field_row_id' is null
      and entry->>'zone_id' is null and prev.context->>'parcel_id' is null
      and exists(select from public.farm_parcels f where f.garden_id=p_garden and f.id::text=v)) is not true
    and (p_table='fertilizer_application_logs' and k ~ '^n(Class|Origin|Source|Date)_[a-f0-9-]{36}$'
      and coalesce(entry->>'notebook_operation_id',p_id::text)=p_id::text
      and (split_part(k,'_',2)=p_id::text or exists(
        select from public.fertilizer_application_logs m where m.garden_id=p_garden
          and m.notebook_operation_id=p_id and m.id::text=split_part(k,'_',2) and m.voided_at is null
      ))) is not true
    then raise exception 'unknown_detail'; end if;
    if k ~ '^n(Class|Origin|Source|Date)_' then
      if coalesce(p_detail->>('nClass_'||split_part(k,'_',2)),'') not in ('Refluo','Escluso','Da classificare')
        or not (p_detail ?& array['nOrigin_'||split_part(k,'_',2),'nSource_'||split_part(k,'_',2),'nDate_'||split_part(k,'_',2)])
        or (left(k,6)='nDate_' and (v!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or v::date::text<>v
          or v<entry->>'application_date' or v>(now() at time zone 'Europe/Rome')::date::text))
        then raise exception 'invalid_nitrate_review'; end if;
    end if;
  $rule$);
end $$;
