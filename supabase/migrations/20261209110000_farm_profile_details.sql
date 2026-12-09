alter table public.farm_profiles
  add column organic_operator_code text not null default '' check (length(organic_operator_code) <= 80),
  add column certification_body text not null default '' check (length(certification_body) <= 200),
  add column production_sectors text[] not null default '{}' check (
    cardinality(production_sectors) <= 6 and
    production_sectors <@ array['Frutticolo','Orticolo','Cerealicolo','Viticolo','Floricolo','Zootecnico']::text[]),
  add column logo_png text not null default '' check (
    logo_png = '' or (length(logo_png) <= 65536 and logo_png ~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$')),
  add column company_history text not null default '' check (length(company_history) <= 8000),
  add column notes text not null default '' check (length(notes) <= 8000),
  add column website text not null default '' check (website = '' or (length(website) <= 2048 and website ~* '^https?://[^[:space:]]+$')),
  add column facebook text not null default '' check (facebook = '' or (length(facebook) <= 2048 and facebook ~* '^https?://[^[:space:]]+$')),
  add column twitter text not null default '' check (twitter = '' or (length(twitter) <= 2048 and twitter ~* '^https?://[^[:space:]]+$')),
  add column youtube text not null default '' check (youtube = '' or (length(youtube) <= 2048 and youtube ~* '^https?://[^[:space:]]+$')),
  add column google_plus text not null default '' check (google_plus = '' or (length(google_plus) <= 2048 and google_plus ~* '^https?://[^[:space:]]+$'));

grant update (organic_operator_code, certification_body, production_sectors, logo_png,
  company_history, notes, website, facebook, twitter, youtube, google_plus)
  on public.farm_profiles to authenticated;
