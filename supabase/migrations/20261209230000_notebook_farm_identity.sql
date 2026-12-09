alter table public.farm_profiles add column notebook_identity jsonb
  check (notebook_identity is null or (
    jsonb_typeof(notebook_identity) = 'object'
    and octet_length(notebook_identity::text) <= 800000
  ));

grant update(notebook_identity) on public.farm_profiles to authenticated;
