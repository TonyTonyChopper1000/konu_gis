-- The history of a piece of land, one row per registered document, oldest to newest.
-- Rows come only from papers someone obtained: encumbrance certificates, certified deed copies, pahani extracts.
create table if not exists konu.land_documents (
  id text primary key,                                 -- made from the office, number, year and land, so loading a file twice changes nothing
  project_id text,                                     -- the project it belongs to, or
  gis_id text,                                         -- the parcel on the survey map (TG-.....-....)
  survey text not null, village text not null, mandal text, district text,
  kind text not null check (kind in ('sale', 'gift', 'partition', 'settlement', 'release', 'inheritance', 'development', 'agreement', 'mortgage', 'mortgage_release', 'lease', 'conversion', 'court', 'pahani', 'certificate', 'other')),
  doc_no text, office text, dated date, year int not null check (year between 1850 and 2100),
  from_party text, to_party text, extent text, amount numeric,
  earlier_doc text,                                    -- the document this one names as its own source of title, as number/year
  covers_from int, covers_to int,                      -- for a certificate: the years that were searched
  source text not null, obtained date not null,        -- which paper this was read from, and when it was obtained
  note text, loaded_at timestamptz not null default now(),
  check (project_id is not null or gis_id is not null),
  check (kind <> 'certificate' or (covers_from is not null and covers_to is not null and covers_from <= covers_to))
);
create index if not exists land_documents_project on konu.land_documents (project_id);
create index if not exists land_documents_parcel on konu.land_documents (gis_id);
-- Names and amounts of private people are in here. No policy is added on purpose: only the server can read it.
alter table konu.land_documents enable row level security;
