-- The user's Kroger store and how they get their groceries, on their profile
-- row (docs/kroger-integration.md, D2). The existing owner policies on
-- profiles already cover these columns. A user with no store sees no Kroger
-- features; the grocery page suggests setting one up.

alter table public.profiles
  -- Kroger's id for the store (8 characters today; room to spare).
  add column kroger_location_id text
    check (kroger_location_id ~ '^[A-Za-z0-9]{1,20}$'),
  -- The store's name as Kroger gives it ("Kroger Hyde Park"), so pages can
  -- show it without asking Kroger.
  add column kroger_store_name text
    check (char_length(kroger_store_name) between 1 and 120),
  -- Pickup or delivery, sent with items added to the Kroger cart.
  add column kroger_fulfillment text not null default 'pickup'
    check (kroger_fulfillment in ('pickup', 'delivery')),
  -- A store has both an id and a name, or neither.
  add constraint profiles_kroger_store_complete
    check ((kroger_location_id is null) = (kroger_store_name is null));
