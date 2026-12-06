-- Ambassadeurs importés depuis des codes promo Shopify existants :
-- leurs ventes passées comptent pour le niveau (Bronze / Argent / Or).
alter table influencers add column if not exists imported_sales numeric not null default 0;
alter table influencers add column if not exists imported_orders int not null default 0;
