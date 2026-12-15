-- Keep search_phyto_catalog(text) compatible with older clients (20 results).
create function public.search_phyto_catalog_page(p_term text, p_offset integer)
returns setof public.phyto_catalog language sql stable security invoker set search_path='' as $$
  with input as (select upper(btrim(regexp_replace(p_term,'[[:space:]]+',' ','g'))) as term)
  select c.* from public.phyto_catalog c cross join input
  where case when term ~ '^[0-9]{1,6}$' then c.registration_number=lpad(term,6,'0')
        else length(term) between 2 and 100 and (
          strpos(upper(c.name),term)>0 or strpos(upper(c.active_ingredient),term)>0
        ) end
  order by (upper(c.name)=term) desc,
    (c.authorization_expires>=current_date and c.revoked_from is null
      and c.status ~ '^(Autorizzato|Ri-registrato|Rinnovato)( |$)' and c.active_ingredient is not null) desc nulls last,
    (strpos(upper(c.name),term)=1) desc, c.name, c.registration_number
  limit 50 offset greatest(p_offset,0)
$$;
revoke all on function public.search_phyto_catalog_page(text,integer) from public,anon;
grant execute on function public.search_phyto_catalog_page(text,integer) to authenticated;

create or replace function public.search_phyto_catalog(p_term text)
returns setof public.phyto_catalog language sql stable security invoker set search_path='' as $$
  select * from public.search_phyto_catalog_page(p_term,0) limit 20
$$;
