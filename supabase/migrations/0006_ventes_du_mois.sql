-- Ventes du mois passées avant l'arrivée dans l'app (rattrapage depuis Shopify).
-- Elles comptent seulement dans le classement « Ce mois », sans points ni défis.
alter table influencers add column if not exists month_backfill_orders int not null default 0;
alter table influencers add column if not exists month_backfill_key text; -- ex. « 2026-12 »
