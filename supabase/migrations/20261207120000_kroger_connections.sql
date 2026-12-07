-- Kroger sign-ins: one row per user who connected their Kroger account,
-- holding their Kroger refresh token, encrypted by the kroger edge function
-- (AES-256-GCM, key in a function secret). Anyone holding the token could
-- add to that user's Kroger cart, so no browser may read it, not even the
-- user's own row. This is a server-only table (principles/supabase-postgres.md
-- §1; docs/kroger-integration.md, D1):
-- - no grants to anon or authenticated, so the Data API can't reach it;
-- - RLS on, with an explicit deny policy per operation (Supabase lint 0008
--   asks for the intent to be explicit);
-- - only the kroger function touches it, with the project's secret key,
--   filtering every query by the caller's verified user id.

create table public.kroger_connections (
  -- One connection per user; deleting the user removes it.
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- "v1.<iv>.<ciphertext>" (base64). Kroger tokens are short; this leaves room.
  refresh_token_encrypted text not null
    check (char_length(refresh_token_encrypted) between 1 and 8192),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.kroger_connections enable row level security;

revoke all on table public.kroger_connections from anon, authenticated;

create policy "No client reads Kroger connections"
  on public.kroger_connections for select to authenticated using (false);
create policy "No client inserts Kroger connections"
  on public.kroger_connections for insert to authenticated with check (false);
create policy "No client updates Kroger connections"
  on public.kroger_connections for update to authenticated using (false) with check (false);
create policy "No client deletes Kroger connections"
  on public.kroger_connections for delete to authenticated using (false);
