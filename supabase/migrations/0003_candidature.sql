-- Candidature = demande de collaboration : présentation, âge, réseaux.
-- Le code promo n'est plus choisi à la candidature mais après acceptation (1re connexion).
alter table influencers alter column code drop not null;
alter table influencers add column if not exists birth_date date;
alter table influencers add column if not exists socials jsonb not null default '{}'::jsonb;
alter table influencers add column if not exists palmares text;
alter table influencers add column if not exists project text;
alter table influencers add column if not exists presentation text;
