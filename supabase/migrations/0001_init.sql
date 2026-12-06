-- App ambassadeurs 8BRNS : schéma initial
-- À exécuter dans Supabase > SQL Editor (ou `supabase db push`).

create extension if not exists pgcrypto;

-- Réglages du programme (une seule ligne)
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  rate_bronze numeric not null default 8,
  rate_argent numeric not null default 10,
  rate_or numeric not null default 12,
  threshold_argent numeric not null default 1000,
  threshold_or numeric not null default 5000,
  points_per_euro int not null default 10,          -- 10 points = 1 €
  welcome_points int not null default 1000,          -- bon de bienvenue de 100 €
  customer_discount numeric not null default 10,     -- remise client en %
  pending_days int not null default 30,
  referral_points int not null default 500,
  referral_sales int not null default 10,
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict do nothing;

-- Liens d'invitation envoyés par la marque
create table if not exists invites (
  id uuid primary key default gen_random_uuid(),
  token text unique not null default encode(gen_random_bytes(8), 'hex'),
  name text,
  instagram text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_at timestamptz
);

-- Ambassadeurs
create table if not exists influencers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text unique not null,
  full_name text not null,
  instagram text,
  tiktok text,
  followers int,
  size_top text,
  size_bottom text,
  size_shoes text,
  phone text,
  address1 text,
  zip text,
  city text,
  relay_point text,
  code text unique not null,
  status text not null default 'pending' check (status in ('pending','active','refused','paused')),
  level text not null default 'bronze' check (level in ('bronze','argent','or')),
  total_sales numeric not null default 0,
  referred_by uuid references influencers(id),
  referral_rewarded boolean not null default false,
  invite_id uuid references invites(id),
  source text not null default 'invitation',
  shopify_discount_id text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
create index if not exists influencers_user_idx on influencers(user_id);

-- Ventes réalisées avec un code ambassadeur (une ligne par commande Shopify)
create table if not exists orders (
  id bigint primary key,                 -- id de commande Shopify
  influencer_id uuid not null references influencers(id) on delete cascade,
  order_name text,
  code text,
  amount numeric not null,               -- montant pris en compte (après remise, hors livraison)
  refunded numeric not null default 0,
  customer_key text,                     -- empreinte de l'e-mail client (clients différents)
  status text not null default 'pending' check (status in ('pending','available','cancelled')),
  created_at timestamptz not null default now(),
  available_at timestamptz not null
);
create index if not exists orders_influencer_idx on orders(influencer_id, created_at);

-- Journal des points : toute variation de points passe par ici
create table if not exists points_ledger (
  id bigserial primary key,
  influencer_id uuid not null references influencers(id) on delete cascade,
  delta int not null,
  kind text not null check (kind in ('sale','refund','welcome','challenge','event','manual','redeem','referral')),
  status text not null default 'available' check (status in ('pending','available','cancelled')),
  label text not null,
  order_id bigint references orders(id) on delete set null,
  available_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ledger_influencer_idx on points_ledger(influencer_id, created_at desc);

-- Défis (petits et grands)
create table if not exists challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  size text not null default 'petit' check (size in ('petit','grand')),
  metric text not null check (metric in ('profile_complete','first_sale','sales_count','weekend_sale','basket_over','distinct_customers','referrals','sales_amount','rank_top','events','manual')),
  target numeric not null default 1,
  period text not null default 'once' check (period in ('once','week','month','cumul')),
  reward_points int not null default 0,
  reward_text text,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists challenge_completions (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references challenges(id) on delete cascade,
  influencer_id uuid not null references influencers(id) on delete cascade,
  period_key text not null,
  status text not null default 'done' check (status in ('submitted','done','refused')),
  proof_url text,
  created_at timestamptz not null default now(),
  unique (challenge_id, influencer_id, period_key)
);

-- Événements
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text,
  starts_on date not null,
  place text,
  link text,
  spots int,
  offer text,
  instructions text,
  status text not null default 'open' check (status in ('open','closed')),
  proposed_by uuid references influencers(id),
  created_at timestamptz not null default now()
);

create table if not exists event_applications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  influencer_id uuid not null references influencers(id) on delete cascade,
  ask text,
  already_going boolean not null default false,
  status text not null default 'pending' check (status in ('pending','accepted','refused','attended')),
  support text,
  support_cost numeric not null default 0,
  points int not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, influencer_id)
);

create table if not exists event_proposals (
  id uuid primary key default gen_random_uuid(),
  influencer_id uuid not null references influencers(id) on delete cascade,
  title text not null,
  starts_on date not null,
  place text,
  link text,
  ask text,
  why text,
  cost_estimate numeric,
  status text not null default 'pending' check (status in ('pending','accepted','refused')),
  event_id uuid references events(id),
  created_at timestamptz not null default now()
);

-- Commandes payées en points
create table if not exists redemptions (
  id uuid primary key default gen_random_uuid(),
  influencer_id uuid not null references influencers(id) on delete cascade,
  points int not null,
  amount numeric not null,
  shopify_order_name text,
  items jsonb,
  created_at timestamptz not null default now()
);

-- Soldes de points
create or replace view influencer_balances with (security_invoker = true) as
select i.id as influencer_id,
  coalesce(sum(l.delta) filter (where l.status = 'available'), 0)::int as available,
  coalesce(sum(l.delta) filter (where l.status = 'pending'), 0)::int as pending
from influencers i
left join points_ledger l on l.influencer_id = i.id
group by i.id;

-- Classement : nombre de ventes et points, jamais d'euros
create or replace function leaderboard(p_period text default 'month')
returns table (rank bigint, influencer_id uuid, handle text, level text, sales bigint, points bigint)
language sql security definer set search_path = public as $$
  with s as (
    select i.id, coalesce(nullif(i.instagram, ''), split_part(i.full_name, ' ', 1)) as handle, i.level,
      count(o.id) filter (where o.status <> 'cancelled') as sales,
      coalesce((select sum(l.delta) from points_ledger l
        where l.influencer_id = i.id and l.status <> 'cancelled' and l.delta > 0 and l.kind <> 'welcome'
          and (p_period = 'all' or l.created_at >= date_trunc('month', now()))), 0) as points
    from influencers i
    left join orders o on o.influencer_id = i.id
      and (p_period = 'all' or o.created_at >= date_trunc('month', now()))
    where i.status = 'active'
    group by i.id
  )
  select rank() over (order by sales desc, points desc), id, handle, level, sales, points::bigint from s
  order by 1, handle;
$$;

-- Sécurité : chaque ambassadeur ne lit que ses propres données.
-- Toutes les écritures passent par le serveur (clé service_role).
create or replace function my_influencer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from influencers where user_id = auth.uid()
$$;

alter table settings enable row level security;
alter table invites enable row level security;
alter table influencers enable row level security;
alter table orders enable row level security;
alter table points_ledger enable row level security;
alter table challenges enable row level security;
alter table challenge_completions enable row level security;
alter table events enable row level security;
alter table event_applications enable row level security;
alter table event_proposals enable row level security;
alter table redemptions enable row level security;

create policy "settings lisibles" on settings for select to authenticated using (true);
create policy "mon profil" on influencers for select to authenticated using (user_id = auth.uid());
create policy "mes ventes" on orders for select to authenticated using (influencer_id = my_influencer_id());
create policy "mes points" on points_ledger for select to authenticated using (influencer_id = my_influencer_id());
create policy "défis actifs" on challenges for select to authenticated using (active);
create policy "mes défis" on challenge_completions for select to authenticated using (influencer_id = my_influencer_id());
create policy "événements ouverts" on events for select to authenticated using (true);
create policy "mes candidatures" on event_applications for select to authenticated using (influencer_id = my_influencer_id());
create policy "mes propositions" on event_proposals for select to authenticated using (influencer_id = my_influencer_id());
create policy "mes commandes en points" on redemptions for select to authenticated using (influencer_id = my_influencer_id());

grant execute on function leaderboard(text) to authenticated;
revoke all on influencer_balances from anon;

-- Temps réel : l'app de l'ambassadeur écoute ses nouveaux points
alter publication supabase_realtime add table points_ledger;

-- Défis de lancement
insert into challenges (title, description, size, metric, target, period, reward_points, reward_text, sort) values
  ('Compléter ton profil', 'Tailles, adresse et point relais', 'petit', 'profile_complete', 1, 'once', 20, null, 1),
  ('Mettre ton code dans ta bio', 'Envoie une capture, la marque valide', 'petit', 'manual', 1, 'once', 30, null, 2),
  ('Première vente', null, 'petit', 'first_sale', 1, 'once', 50, null, 3),
  ('3 ventes dans la semaine', null, 'petit', 'sales_count', 3, 'week', 50, null, 4),
  ('5 ventes dans le mois', null, 'petit', 'sales_count', 5, 'month', 75, null, 5),
  ('Une vente un week-end', null, 'petit', 'weekend_sale', 1, 'week', 20, null, 6),
  ('Un panier client de plus de 100 €', null, 'petit', 'basket_over', 100, 'once', 50, null, 7),
  ('Publier une photo en tenue 8BRNS', 'Envoie le lien de la publication', 'petit', 'manual', 1, 'month', 50, null, 8),
  ('3 stories avec ton code cette semaine', 'Envoie les captures', 'petit', 'manual', 3, 'week', 40, null, 9),
  ('Premier filleul accepté', null, 'petit', 'referrals', 1, 'once', 50, null, 10),
  ('10 clients différents', null, 'petit', 'distinct_customers', 10, 'cumul', 100, null, 11),
  ('Participer à un événement', null, 'petit', 'events', 1, 'once', 100, null, 12),
  ('Niveau Or', '5 000 € de ventes cumulées', 'grand', 'sales_amount', 5000, 'cumul', 0, 'Taux 12 % au lieu de 10 %', 20),
  ('Défi du mois : 30 ventes', null, 'grand', 'sales_count', 30, 'month', 0, 'Hoodie exclusif ambassadeur', 21),
  ('Top 5 du mois', null, 'grand', 'rank_top', 5, 'month', 0, 'Un événement tous frais payés', 22)
on conflict do nothing;
