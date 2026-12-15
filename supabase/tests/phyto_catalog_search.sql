begin;
do $$
begin
  assert (select count(*) >= 15000 from public.phyto_catalog), 'Catalogo non precaricato';
  assert not has_function_privilege('anon','public.search_phyto_catalog(text)','execute');
  set local role authenticated;
  assert exists(select from public.search_phyto_catalog('Spintor Fly') where registration_number='012768');
  assert exists(select from public.search_phyto_catalog('12768') where active_ingredient ilike '%spinosad%');
  assert exists(select from public.search_phyto_catalog('sPiNoSaD') where active_ingredient ilike '%spinosad%'), 'Principio attivo assente';
  assert exists(select from public.search_phyto_catalog_page('  Spintor   Fly ',0) where registration_number='012768');
  assert exists(select from public.search_phyto_catalog_page('spinosad',0) where registration_number='012768');
  assert not exists(select from public.search_phyto_catalog_page('x',0));
  assert not exists(select from public.search_phyto_catalog_page('rame',0) a join public.search_phyto_catalog_page('rame',50) b using(registration_number));
  assert not has_function_privilege('anon','public.search_phyto_catalog_page(text,integer)','execute');
end $$;
rollback;
