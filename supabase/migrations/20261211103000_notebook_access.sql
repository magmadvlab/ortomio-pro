-- Only a garden owner can delegate its notebook through their own organization.
create function public.notebook_access(p_garden uuid, p_action text, p_resource text default 'gardens')
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.gardens g
    where g.id = p_garden and auth.uid() is not null
      and p_action in ('read','create','update')
      and (p_action = 'read' or g.archived_at is null)
      and (g.user_id = auth.uid() or exists (
        select from public.garden_assignments a
        join public.organizations o on o.id = a.organization_id and o.owner_id = g.user_id
        join public.organization_members m on m.id = a.member_id and m.organization_id = o.id
        join public.roles r on r.id = m.role_id and r.organization_id = o.id
        cross join lateral jsonb_array_elements(r.permissions) p
        where a.garden_id = g.id and m.user_id = auth.uid() and m.status = 'Active'
          and (p_action = 'read' or a.access_level in ('Full','ReadWrite'))
          and p->>'resource' in ('*',p_resource)
          and (p->'actions' ? 'manage' or p->'actions' ? p_action)
          and (p->'scope' is null or p#>>'{scope,type}' in ('All','Assigned')
            or (p#>>'{scope,type}' = 'Specific' and (p#>'{scope,gardenIds}') ? g.id::text))
          and not coalesce(p->'scope' ? 'fieldIds',false)
      ))
  );
$$;
revoke all on function public.notebook_access(uuid,text,text) from public, anon;
grant execute on function public.notebook_access(uuid,text,text) to authenticated;

-- Reads on these registries expose only data specific to the authorized garden.
alter policy cadastral_read on public.notebook_cadastral_parcels using(public.notebook_access(garden_id,'read'));
alter policy cadastral_assignment_read on public.notebook_cadastral_assignments using(public.notebook_access(garden_id,'read'));
alter policy cadastral_rotation_read on public.notebook_cadastral_rotations using(public.notebook_access(garden_id,'read'));
alter policy cadastral_rotation_cycle_read on public.notebook_cadastral_rotation_cycles using(public.notebook_access(garden_id,'read'));
alter policy fertilization_area_read on public.notebook_fertilization_areas using(public.notebook_access(garden_id,'read','nutrition'));
alter policy fertilization_area_cycle_read on public.notebook_fertilization_area_cycles using(public.notebook_access(garden_id,'read','nutrition'));
alter policy production_cycles_read on public.notebook_production_cycles using(public.notebook_access(garden_id,'read'));
alter policy delivery_sites_read on public.notebook_delivery_sites using(public.notebook_access(garden_id,'read'));
