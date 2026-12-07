-- Kroger products a user picked for an ingredient, so the next grocery list
-- uses them (docs/kroger-integration.md, D2, K4). One row per user and
-- catalog ingredient; the product's name and size are kept so the app can
-- say what the pick was if the store stops selling it. Prices aren't
-- stored: they change, and come from Kroger at sync time (P6).
--
-- Owner-only, like recipes: one policy per operation, to authenticated,
-- (select auth.uid()) = user_id.

create table public.kroger_product_picks (
  user_id uuid not null references auth.users (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  product_id text not null check (char_length(product_id) between 1 and 40),
  upc text not null check (upc ~ '^[0-9]{1,40}$'),
  description text not null check (char_length(description) between 1 and 200),
  size text not null default '' check (char_length(size) <= 60),
  quantity smallint not null default 1 check (quantity between 1 and 99),
  updated_at timestamptz not null default now(),
  primary key (user_id, ingredient_id)
);

-- The primary key covers user_id; the foreign key to ingredients needs its own.
create index kroger_product_picks_ingredient_id_idx on public.kroger_product_picks (ingredient_id);

alter table public.kroger_product_picks enable row level security;

create policy "Users read own Kroger picks"
  on public.kroger_product_picks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users add own Kroger picks"
  on public.kroger_product_picks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users change own Kroger picks"
  on public.kroger_product_picks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users remove own Kroger picks"
  on public.kroger_product_picks for delete to authenticated
  using ((select auth.uid()) = user_id);
