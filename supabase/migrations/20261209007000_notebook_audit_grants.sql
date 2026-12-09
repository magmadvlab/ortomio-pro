-- Ripristina i privilegi minimi P7 anche dopo un ripristino con i default Supabase.
-- Le policy RLS da sole non disciplinano TRUNCATE o la creazione di trigger.
revoke all on public.certification_evidence_events, public.export_audit_log, public.admin_audit_log
  from public, anon, authenticated;
grant select,insert on public.certification_evidence_events, public.export_audit_log to authenticated;
grant select on public.admin_audit_log to authenticated;

-- Storico e importazioni vengono scritti esclusivamente dalle funzioni proprietarie.
revoke all on public.notebook_history, public.notebook_imports, public.notebook_cases,
  public.notebook_documents from service_role;
grant select on public.notebook_history, public.notebook_imports, public.notebook_cases,
  public.notebook_documents to service_role;
grant insert on public.notebook_documents to service_role;

-- Una versione ammette una sola sostituzione. Il secondo client deve rileggere il fascicolo.
create unique index notebook_documents_one_successor on public.notebook_documents(supersedes)
  where supersedes is not null;
