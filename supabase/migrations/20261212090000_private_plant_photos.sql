-- Storage objects are verified by the server before this transaction.
alter table public.notebook_documents
  add column photo_bytes integer check (photo_bytes between 1 and 4194304),
  add column photo_report jsonb;
grant update(photo_report) on public.notebook_documents to service_role;
create unique index notebook_photo_content on public.notebook_documents(garden_id,sha256)
  where photo_bytes is not null;
create index plant_photo_lookup on public.plant_photos(garden_id,plant_id,md5(url));

create function public.archive_field_photo(owner_id uuid, garden uuid, plant uuid, digest_hex text,
  byte_count integer, legacy uuid default null, field_title text default null, field_date date default null, field_campaign integer default null)
returns uuid language plpgsql set search_path='' as $$
declare
  doc uuid;
  link text;
  taken timestamptz:=now();
  start_day text;
  local_day date;
  old_url text;
begin
  perform from public.gardens where id=garden and user_id=owner_id and archived_at is null for share;
  if not found or digest_hex !~ '^[0-9a-f]{64}$' or byte_count is null then raise insufficient_privilege; end if;
  if plant is not null then
    perform from public.garden_plants where garden_id=garden and id=plant for share;
    if not found then raise insufficient_privilege; end if;
  end if;
  if legacy is not null then
    select url,captured_at into strict old_url,taken from public.plant_photos
      where garden_id=garden and plant_id=plant and id=legacy for update;
  end if;
  select campaign_start into start_day from public.notebook_settings where garden_id=garden;
  local_day:=coalesce(field_date,(taken at time zone 'Europe/Rome')::date);
  if field_date is not null and field_campaign is distinct from
      (extract(year from local_day)::integer + case when start_day<>'01-01' and to_char(local_day,'MM-DD')>=start_day then 1 else 0 end)
    then raise exception 'campaign_changed'; end if;
  insert into public.notebook_documents(id,garden_id,created_by,category,title,campaign,reference,path,sha256,photo_bytes)
    values(gen_random_uuid(),garden,owner_id,'Fotografia di campo',coalesce(field_title,'Osservazione '||local_day||' · '||left(digest_hex,8)),
      extract(year from local_day)::integer + case when start_day<>'01-01' and to_char(local_day,'MM-DD')>=start_day then 1 else 0 end,
      coalesce(field_date::text,''),garden::text||'/photos/'||digest_hex,digest_hex,byte_count)
    -- Either the path or the content index can win a race. Check both on reread.
    on conflict do nothing;
  select id into strict doc from public.notebook_documents
    where garden_id=garden and sha256=digest_hex and photo_bytes=byte_count
      and path=garden::text||'/photos/'||digest_hex for update;
  if field_date is not null and not exists(select from public.notebook_documents
    where id=doc and campaign=field_campaign and title=field_title and reference=field_date::text)
    then raise exception 'photo_already_archived'; end if;
  link:='/api/quaderno/documents?garden='||garden||'&id='||doc;
  if legacy is not null and old_url is distinct from link then
    if old_url is null or old_url !~ '^data:image/(jpeg|png);base64,' or
      encode(pg_catalog.sha256(decode(split_part(old_url,',',2),'base64')),'hex') is distinct from digest_hex
      then raise exception 'photo_changed'; end if;
    update public.plant_photos set url=link where id=legacy and garden_id=garden and plant_id=plant;
  elsif plant is not null and not exists(select from public.plant_photos
      where garden_id=garden and plant_id=plant and md5(url)=md5(link) and url=link) then
    insert into public.plant_photos(garden_id,plant_id,url,captured_at,photo_type)
      values(garden,plant,link,taken,'health_issue');
  end if;
  return doc;
end $$;
revoke all on function public.archive_field_photo(uuid,uuid,uuid,text,integer,uuid,text,date,integer) from public,anon,authenticated;
grant execute on function public.archive_field_photo(uuid,uuid,uuid,text,integer,uuid,text,date,integer) to service_role;
notify pgrst,'reload schema';
