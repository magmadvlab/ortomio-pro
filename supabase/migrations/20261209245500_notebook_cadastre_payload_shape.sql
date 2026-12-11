-- The normalized register already exists on installations upgraded from the persistence branch.
do $cadastre_migration$
begin
  if to_regclass('public.notebook_cadastre_register') is not null then return; end if;
alter table public.notebook_cadastral_parcels
  add constraint notebook_cadastre_payload_shape check ((
    jsonb_typeof(parcel_data) = 'object'
    and parcel_data->>'id' = id::text
    and jsonb_typeof(parcel_data->'area') = 'number'
    and jsonb_typeof(parcel_data->'municipality') = 'string'
    and char_length(parcel_data->>'municipality') <= 100
    and jsonb_typeof(parcel_data->'belfiore') = 'string'
    and jsonb_typeof(parcel_data->'section') = 'string'
    and jsonb_typeof(parcel_data->'sheet') = 'string'
    and char_length(parcel_data->>'sheet') <= 20
    and jsonb_typeof(parcel_data->'number') = 'string'
    and char_length(parcel_data->>'number') <= 20
    and jsonb_typeof(parcel_data->'subparcel') = 'string'
    and jsonb_typeof(parcel_data->'allocations') = 'array'
    and not jsonb_path_exists(parcel_data,
      '$.allocations[*] ? (@.type() != "object" || @.area.type() != "number" || @.cycleId.type() != "string")')
  ) is true);
end;
$cadastre_migration$;
