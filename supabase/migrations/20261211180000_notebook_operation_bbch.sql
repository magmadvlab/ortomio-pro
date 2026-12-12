create function public.notebook_valid_bbch(code jsonb) returns boolean
language sql immutable set search_path='' as $$
  select case when jsonb_typeof(code)='number' then
    (code::text)::numeric between 0 and 99 and trunc((code::text)::numeric)=(code::text)::numeric
    else false end;
$$;

alter table public.notebook_operation_records add constraint notebook_operation_bbch_valid
  check (not(details ? 'bbchStage') or (cardinality(parcel_ids)>0 and public.notebook_valid_bbch(details->'bbchStage')));

create function public.notebook_capture_fertilization_bbch() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.notebook_request ? 'bbchStage' then
    if not public.notebook_valid_bbch(new.notebook_request->'bbchStage') then raise exception 'invalid_bbch'; end if;
    new.notebook_details := new.notebook_details || jsonb_build_object('bbchStage',new.notebook_request->'bbchStage');
  end if;
  return new;
end $$;
create trigger notebook_capture_fertilization_bbch before insert on public.fertilizer_application_logs
for each row execute function public.notebook_capture_fertilization_bbch();
revoke all on function public.notebook_capture_fertilization_bbch() from public,anon,authenticated;
