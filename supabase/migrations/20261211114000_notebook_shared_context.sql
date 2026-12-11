create function public.notebook_assigned_gardens() returns table(id uuid,name text,archived_at timestamptz)
language sql stable security definer set search_path='' as $$
  select g.id,g.name,g.archived_at from public.gardens g where g.user_id<>auth.uid() and public.notebook_access(g.id,'read') order by g.name,g.id;
$$;
create function public.notebook_planning_context(p_garden uuid,p_campaign smallint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.notebook_access(p_garden,'read') then raise exception 'garden_unavailable'; end if;
  return jsonb_build_object('plots',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'area_ha',p.area_ha,
      'cadastral_municipality',p.cadastral_municipality,'sheet',p.sheet,'parcel',p.parcel,'subparcel',p.subparcel) order by p.id)
      from public.farm_parcels p where p.garden_id=p_garden),'[]'),
    'canCreate',public.notebook_access(p_garden,'create'),'canEdit',public.notebook_access(p_garden,'update'),
    'nutritionRead',public.notebook_access(p_garden,'read','nutrition'),
    'nutritionCreate',public.notebook_access(p_garden,'create','nutrition'),'nutritionEdit',public.notebook_access(p_garden,'update','nutrition'),
    'plans',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.id) from public.nutrition_schedules s
      where s.garden_id=p_garden and public.notebook_access(p_garden,'read','nutrition')
      and (s.start_date is null or s.start_date::date<=make_date(p_campaign,12,31))
      and (s.end_date is null or s.end_date::date>=make_date(p_campaign,1,1))
      and exists(select from jsonb_array_elements(to_jsonb(s.treatments)) t where t->>'treatmentType'='fertilization')),'[]'));
end $$;
revoke all on function public.notebook_assigned_gardens(),public.notebook_planning_context(uuid,smallint) from public,anon;
grant execute on function public.notebook_assigned_gardens(),public.notebook_planning_context(uuid,smallint) to authenticated;

-- Only an explicit farm-profile link can make a company document visible in a second garden.
-- Authorize both gardens using the existing owner policies for document downloads.
create view public.notebook_company_documents with (security_invoker=true) as
select distinct target.garden_id,d.garden_id as source_garden,d.id,d.campaign,d.title,d.category,d.reference,
  d.valid_from,d.valid_until,d.sha256,d.supersedes,d.reason,d.created_at,d.company_document
from public.notebook_documents d join public.notebook_document_links l on l.document_id=d.id and l.garden_id=d.garden_id
join public.farm_profiles f on f.id=l.target_id and f.user_id=auth.uid()
join public.farm_parcels target on target.farm_id=f.id
where d.company_document and l.target_table='farm_profiles' and target.garden_id<>d.garden_id
and exists(select from public.farm_parcels source where source.farm_id=f.id and source.garden_id=d.garden_id)
and exists(select from public.gardens g where g.id=target.garden_id and g.user_id=auth.uid())
and exists(select from public.gardens g where g.id=d.garden_id and g.user_id=auth.uid());
revoke all on public.notebook_company_documents from public,anon,authenticated;
grant select on public.notebook_company_documents to authenticated;
