-- Solo su un database di prova Supabase isolato, con lo schema applicativo già installato.
-- Le asserzioni P7 usano le identità definite in p7_sql_base.sql per il database sintetico.
\set ON_ERROR_STOP on
begin;
do $$
declare t text;
begin
  foreach t in array array['certification_evidence_events','admin_audit_log','export_audit_log'] loop
    if has_table_privilege('authenticated','public.'||t,'UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
       or has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
       then raise exception 'excessive audit grants on %', t; end if;
  end loop;
  foreach t in array array['notebook_history','notebook_documents','notebook_imports','notebook_cases'] loop
    if has_table_privilege('service_role','public.'||t,'UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
       then raise exception 'excessive notebook grants on %', t; end if;
  end loop;
end $$;
insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
select id, id::text || '@example.invalid', '{"first_name":"Test","last_name":"P7"}', '{}'
from (values ('00000000-0000-0000-0000-000000000001'::uuid),
             ('00000000-0000-0000-0000-000000000002'::uuid)) as u(id);
insert into public.gardens(id,user_id,name) values
  ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Test P7 A'),
  ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','Test P7 B');
\ir p7_sql_assertions.sql
rollback;
