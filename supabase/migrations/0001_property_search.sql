-- KONU property search. Runs on Supabase Postgres and on the embedded PGlite database.
create extension if not exists postgis;
-- Everything lives in its own schema, so a database shared with another app is never touched outside it.
create schema if not exists konu;

create table if not exists konu.areas (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('city', 'locality')),
  mandal text not null default '',
  source text not null,
  geom geometry(Geometry, 4326) not null
);
create index if not exists areas_geom on konu.areas using gist (geom);

create table if not exists konu.listings (
  id text primary key,
  is_demo boolean not null default true,
  mode text not null check (mode in ('buy', 'rent')),
  type text not null check (type in ('flat', 'villa', 'house', 'plot', 'farmland', 'commercial')),
  title text not null,
  description text not null,
  status text not null check (status in ('new', 'ready', 'under_construction')),
  price bigint not null check (price > 0),            -- rupees; monthly for rent
  bhk smallint, baths smallint,
  carpet_sqft integer, builtup_sqft integer, super_sqft integer, land_sqyd integer,
  size_sqft integer not null,                          -- one comparable size, used only for sorting and filters
  facing text, floor smallint, total_floors smallint, age_years smallint, parking smallint,
  furnishing text check (furnishing in ('unfurnished', 'semi', 'full')),
  gated boolean, rera_registered boolean, approval text check (approval in ('HMDA', 'GHMC', 'DTCP')),
  possession_date date,
  address text not null, locality text not null, area_id text references konu.areas(id),
  building_id text, building_name text,
  photos jsonb not null default '[]',
  score_schools numeric(3,1), score_commute numeric(3,1), score_sunlight numeric(3,1), score_flood numeric(3,1), score_walk numeric(3,1),
  scores jsonb not null default '[]',                  -- value, method, source, updated_at for each score
  price_history jsonb not null default '[]',
  listed_at timestamptz not null,
  geom geometry(Point, 4326) not null
);
create index if not exists listings_geom on konu.listings using gist (geom);
create index if not exists listings_mode_price on konu.listings (mode, price);
create index if not exists listings_building on konu.listings (building_id) where building_id is not null;

-- Loan and tax assumptions. The newest effective_date that is not in the future is used.
create table if not exists konu.cost_config (
  effective_date date primary key,
  interest_rate numeric(5,2) not null,
  loan_years smallint not null,
  down_payment_pct numeric(5,2) not null,
  stamp_duty_pct numeric(5,2) not null,
  transfer_duty_pct numeric(5,2) not null,
  registration_pct numeric(5,2) not null,
  source_name text not null,
  source_url text not null
);

create table if not exists konu.enquiries (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  subject_kind text not null check (subject_kind in ('property', 'project', 'parcel')),
  subject_id text not null,
  kind text not null check (kind in ('enquiry', 'visit', 'video')),
  name text not null, phone text not null, email text,
  message text, slot timestamptz,
  consent_text text not null,
  ip_hash text not null,
  webhook_status text not null default 'pending'
);
create index if not exists enquiries_rate on konu.enquiries (ip_hash, created_at);

-- Row-level security: anyone may read public reference data. Nobody reaches enquiries through
-- the public API; only the server's own database connection writes and reads them.
alter table konu.areas enable row level security;
alter table konu.listings enable row level security;
alter table konu.cost_config enable row level security;
alter table konu.enquiries enable row level security;
drop policy if exists "areas are public" on konu.areas;
create policy "areas are public" on konu.areas for select using (true);
drop policy if exists "listings are public" on konu.listings;
create policy "listings are public" on konu.listings for select using (true);
drop policy if exists "cost config is public" on konu.cost_config;
create policy "cost config is public" on konu.cost_config for select using (true);
