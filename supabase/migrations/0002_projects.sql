-- Real projects: the builder's published facts and TG RERA's public register. Never mixed with listings.
create table if not exists konu.projects (
  id text primary key,                                 -- 'my-home-bhooja', or the RERA number
  name text not null,
  builder text, locality text, village text, mandal text, district text,
  status text, rera text, survey text,
  position text not null check (position in ('builder', 'parcel', 'filed', 'none')),
  has_plan boolean not null default false,
  record jsonb not null,                               -- everything shown on the project page, with sources
  search text not null,
  loaded_at timestamptz not null default now(),
  geom geometry(Point, 4326)                           -- null when no dependable position is known
);
create index if not exists projects_geom on konu.projects using gist (geom);
alter table konu.projects enable row level security;
drop policy if exists "projects are public" on konu.projects;
create policy "projects are public" on konu.projects for select using (true);
