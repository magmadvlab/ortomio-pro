begin;
do $$
declare garden uuid := '00000000-0000-4000-8000-000000000001'; second_garden uuid := '00000000-0000-4000-8000-000000000002';
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
  assert public.notebook_access(garden,'update') and not public.notebook_access(second_garden,'read');
  assert (select count(*)=1 from public.notebook_production_cycles);
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
  assert public.notebook_access(garden,'read') and not public.notebook_access(garden,'update');
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000005',true);
  assert not public.notebook_access(garden,'read');
  execute 'reset role';
  update public.gardens set archived_at=now() where id=garden;
  assert public.notebook_access(garden,'read') is false;
  perform set_config('request.jwt.claim.sub',garden::text,true);
  assert public.notebook_access(garden,'read') and not public.notebook_access(garden,'create');
  assert not has_table_privilege('authenticated','public.notebook_cadastral_parcels','INSERT');
  assert not has_function_privilege('anon','public.notebook_access(uuid,text,text)','EXECUTE');
end $$;
rollback;
