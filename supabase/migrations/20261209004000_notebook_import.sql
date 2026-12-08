-- Origine immutabile degli interventi pregressi. L'importazione non scarica le scorte di oggi.
create table public.notebook_imports(
  garden_id uuid not null references public.gardens on delete cascade,
  external_id text not null check(length(external_id) between 1 and 100),
  treatment_id uuid not null unique references public.treatment_register,
  original jsonb not null, file_sha256 text not null check(file_sha256~'^[a-f0-9]{64}$'),
  imported_by uuid not null, imported_at timestamptz not null default clock_timestamp(),
  primary key(garden_id,external_id)
);
alter table public.notebook_imports enable row level security;
revoke all on public.notebook_imports from public,anon,authenticated;
grant select on public.notebook_imports to authenticated, service_role;
create policy book_import_owner on public.notebook_imports for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.import_notebook_treatment(p_garden uuid,p_sha text,p_row jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare previous public.notebook_imports%rowtype; tid uuid; ver bigint; d date; amount numeric; area numeric; detail jsonb;
begin
  perform from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise insufficient_privilege; end if;
  if jsonb_typeof(p_row) is distinct from 'object' or length(p_row::text)>4096 or
    p_row-array['id','date','product','crop','dose','area','unit','authorization','operator','pest','medium','firstNote','converted','reference']<>'{}'::jsonb or
    nullif(trim(p_row->>'id'),'') is null or nullif(trim(p_row->>'product'),'') is null or
    nullif(trim(p_row->>'crop'),'') is null or coalesce(p_row->>'date','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or
    coalesce(p_row->>'unit','') not in ('kg','L','g','ml','kg_per_ha','l_per_ha','g_per_sqm')
    then raise exception 'invalid_import'; end if;
  d:=(p_row->>'date')::date; amount:=(p_row->>'dose')::numeric; area:=(p_row->>'area')::numeric;
  if d>(now() at time zone 'Europe/Rome')::date or amount is null or amount<=0 or area is null or area<=0
    or amount::text in ('Infinity','NaN') or area::text in ('Infinity','NaN') then raise exception 'invalid_import'; end if;
  select * into previous from public.notebook_imports where garden_id=p_garden and external_id=p_row->>'id';
  if found then
    if previous.original=p_row then return 'duplicate'; end if;
    return 'conflict';
  end if;
  if exists(select from public.treatment_register where garden_id=p_garden and treatment_date=d
    and lower(trim(product_name))=lower(trim(p_row->>'product')) and lower(trim(crop_name))=lower(trim(p_row->>'crop'))
    and dosage=amount and dosage_unit=p_row->>'unit' and area_treated=area)
    then return 'conflict'; end if;
  insert into public.treatment_register(garden_id,user_id,treatment_date,crop_name,product_name,
    registration_number,dosage,dosage_unit,area_treated,target_pest,operator_name,use_type,surface_type)
  values(p_garden,auth.uid(),d,p_row->>'crop',p_row->>'product',p_row->>'authorization',
    amount,p_row->>'unit',area,p_row->>'pest',p_row->>'operator','superfici','agricola')
  returning id into tid;
  if not exists(select from public.treatment_register where id=tid and dosage=amount and area_treated=area)
    then raise exception 'import_precision_loss'; end if;
  insert into public.notebook_imports(garden_id,external_id,treatment_id,original,file_sha256,imported_by)
    values(p_garden,p_row->>'id',tid,p_row,p_sha,auth.uid());
  select max(seq) into ver from public.notebook_history where garden_id=p_garden and source_table='treatment_register' and source_id=tid;
  detail:=jsonb_strip_nulls(jsonb_build_object('medium',coalesce(p_row->>'medium','ignoto'),
    'firstNote',p_row->>'firstNote','converted',p_row->>'converted','reference',p_row->>'reference'));
  perform public.save_notebook_detail(p_garden,'treatment_register',tid,ver,gen_random_uuid(),'Importazione '||(p_row->>'id'),detail);
  return 'inserted';
end $$;
revoke all on function public.import_notebook_treatment(uuid,text,jsonb) from public,anon;
grant execute on function public.import_notebook_treatment(uuid,text,jsonb) to authenticated;
