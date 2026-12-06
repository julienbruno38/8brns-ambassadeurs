-- Agenda de la team : les compétitions auxquelles participent les ambassadeurs,
-- visibles par toute la team (« J'y vais aussi », encouragements, résultats).

create table if not exists competitions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references influencers(id) on delete cascade,
  title text not null,
  kind text,                -- CrossFit, HYROX, ATHX, course…
  starts_on date not null,
  place text,
  link text,
  event_id uuid references events(id) on delete set null, -- si la marque la soutient
  created_at timestamptz not null default now()
);
create index if not exists competitions_starts_on on competitions (starts_on);

create table if not exists competition_entries (
  competition_id uuid not null references competitions(id) on delete cascade,
  influencer_id uuid not null references influencers(id) on delete cascade,
  category text,            -- RX, Scaled, Duo, Pro…
  result text,              -- « 3e en RX », « 1h12 »…
  created_at timestamptz not null default now(),
  primary key (competition_id, influencer_id)
);

create table if not exists competition_cheers (
  competition_id uuid not null references competitions(id) on delete cascade,
  influencer_id uuid not null references influencers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (competition_id, influencer_id)
);

alter table competitions enable row level security;
alter table competition_entries enable row level security;
alter table competition_cheers enable row level security;

-- Lecture pour toute la team (les écritures passent par le serveur de l'app).
drop policy if exists "agenda team" on competitions;
create policy "agenda team" on competitions for select to authenticated using (my_influencer_id() is not null);
drop policy if exists "agenda team participants" on competition_entries;
create policy "agenda team participants" on competition_entries for select to authenticated using (my_influencer_id() is not null);
drop policy if exists "agenda team encouragements" on competition_cheers;
create policy "agenda team encouragements" on competition_cheers for select to authenticated using (my_influencer_id() is not null);
