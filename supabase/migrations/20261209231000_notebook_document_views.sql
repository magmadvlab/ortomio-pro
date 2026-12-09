alter table public.notebook_documents
  add column company_document boolean not null default false,
  add column valid_from date,
  add check (valid_from is null or valid_until is null or valid_from <= valid_until);
