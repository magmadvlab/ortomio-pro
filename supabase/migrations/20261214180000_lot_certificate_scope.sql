-- Separate manual document verification from the declaration. No changes to past DDTs.
create table public.notebook_certificate_checks(
 document_id uuid not null references public.notebook_documents(id),
 garden_id uuid not null references public.gardens(id) on delete cascade,
 revision integer not null check(revision>0),
 source_key text not null, product text not null,
 mark text not null check(mark in ('DOP','IGP','STG')),
 denomination text not null, issuer text not null, external_lot text not null,
 digest text not null, active boolean not null, checked_by uuid not null,
 checked_at timestamptz not null default now(),primary key(document_id,revision)
);
alter table public.notebook_certificate_checks enable row level security;
revoke all on public.notebook_certificate_checks from public,anon,authenticated;
grant select on public.notebook_certificate_checks to authenticated;
create policy certificate_owner on public.notebook_certificate_checks for select to authenticated using (
 exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.check_notebook_certificate(p_garden uuid,p_doc uuid,p_previous int,p_key text,
 p_product text,p_mark text,p_name text,p_issuer text,p_lot text,p_active boolean)
returns integer language plpgsql security definer set search_path='' as $$
declare prev public.notebook_certificate_checks; d public.notebook_documents;
begin
 perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
 if not found then raise exception 'invalid_scope';end if;
 select * into d from public.notebook_documents where garden_id=p_garden and id=p_doc and category='Altra prova';
 if not found or p_active is null then raise exception 'invalid_document';end if;
 select * into prev from public.notebook_certificate_checks where document_id=p_doc order by revision desc limit 1;
 if prev.revision is not null and (prev.source_key,prev.product,prev.mark,prev.denomination,prev.issuer,prev.external_lot,prev.digest)
   is distinct from (p_key,p_product,p_mark,p_name,p_issuer,p_lot,d.sha256::text)
 then raise exception 'certificate_scope_conflict';end if;
 if prev.active=p_active then return prev.revision;end if;
 if p_previous is distinct from coalesce(prev.revision,0) or (prev.revision is null and not p_active)
 then raise exception 'stale_certificate';end if;
 if p_active and (
   exists(select from unnest(array[p_name,p_issuer,p_lot,d.reference]) v where coalesce(length(trim(v)),0) not between 1 and 200)
   or exists(select from public.notebook_documents where supersedes=d.id and garden_id=p_garden)
   or not exists(select from public.notebook_production_dispatch_lines l join public.notebook_production_dispatches h on h.id=l.dispatch_id
     where l.garden_id=p_garden and h.garden_id=p_garden and l.source_key=p_key and l.product=p_product
     and h.dispatched_on between d.valid_from and d.valid_until)
 ) then raise exception 'invalid_certificate';end if;
 insert into public.notebook_certificate_checks(document_id,garden_id,revision,source_key,product,mark,denomination,issuer,external_lot,digest,active,checked_by)
 values(p_doc,p_garden,p_previous+1,p_key,p_product,p_mark,p_name,p_issuer,p_lot,d.sha256,p_active,auth.uid());
 return p_previous+1;
end $$;
revoke all on function public.check_notebook_certificate(uuid,uuid,int,text,text,text,text,text,text,boolean) from public,anon;
grant execute on function public.check_notebook_certificate(uuid,uuid,int,text,text,text,text,text,text,boolean) to authenticated;

create function public.require_checked_certificate() returns trigger language plpgsql set search_path='' as $$
declare c public.notebook_certificate_checks;
begin
 if new.source_table='notebook_production_dispatch_lines' and nullif(new.details->>'mark','') is not null then
   select * into c from public.notebook_certificate_checks where document_id=(new.details->>'proof')::uuid and garden_id=new.garden_id
     order by revision desc limit 1;
   if not found or not c.active or c.source_key<>new.item or c.product<>new.details->>'certifiedProduct'
     or c.mark<>new.details->>'mark' or c.denomination<>new.details->>'name'
     or not exists(select from public.notebook_documents d where d.garden_id=new.garden_id and d.id=c.document_id and d.sha256=c.digest)
   then raise exception 'unchecked_certificate';end if;
 end if;
 return new;
end $$;
create trigger verify_certificate_scope before insert on public.notebook_supplements
 for each row execute function public.require_checked_certificate();
