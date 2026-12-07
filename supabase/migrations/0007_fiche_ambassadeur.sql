-- Fiche ambassadeur : taille de T-shirt oversize, T-shirt floqué offert, note interne
alter table influencers add column if not exists size_tshirt text;
alter table influencers add column if not exists tshirt_gift boolean not null default false;
alter table influencers add column if not exists tshirt_sent_at timestamptz;
alter table influencers add column if not exists admin_note text;
