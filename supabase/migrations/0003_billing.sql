-- 0003_billing.sql — Pro subscriptions + the current_user_is_pro() helper (F9).
-- Source of truth: docs/05-BACKEND-SCHEMA.md §7 and docs/02-TRD.md §6.
--
-- This fills the 0003 gap: the migration files skipped from 0002 → 0004 because
-- this billing slice was always meant to be 0003. It SHIPS after 0004/0005 in
-- wall-clock order, but the number keeps the intended sequence. Apply it in the
-- Supabase SQL editor (the project has no migration runner wired yet).
--
-- The `notifications` table is NOT created here — it already exists from
-- 0002_channels.sql (import needed it first). Payment / renewal notifications are
-- inserted by the server (service role) because notifications has no INSERT grant
-- for `authenticated`.
--
-- The 0004 OCR route and the WhatsApp Pro gate already call current_user_is_pro()
-- and treat a missing function as "free" — so applying this migration simply turns
-- Pro on; nothing breaks if it is applied late.

-- ─────────────────────────────────────────────────────────────────────────────
-- Enums — guarded so a re-run is idempotent (create type has no `if not exists`).
-- ─────────────────────────────────────────────────────────────────────────────
do $$ begin
  create type plan_type as enum ('monthly', 'annual');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type sub_status as enum ('pending', 'active', 'expired');
exception when duplicate_object then null;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- subscriptions — one row per Razorpay order (docs/05 §7). A row is created
-- 'pending' when an order is placed and flipped to 'active' only by the server
-- (service role) after the checkout signature is verified. period_end gates Pro.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists subscriptions (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users(id) on delete cascade,
  plan                plan_type,
  status              sub_status not null default 'pending',
  razorpay_order_id   text,
  razorpay_payment_id text,
  period_start        timestamptz,
  period_end          timestamptz,
  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

-- Active-row lookups for current_user_is_pro() and the Settings status read.
create index if not exists subscriptions_owner_status_idx
  on subscriptions (owner_id, status);

-- One subscription row per Razorpay order — makes the verify lookup unambiguous
-- and idempotent (a replayed verify finds the same row, never a duplicate).
create unique index if not exists subscriptions_order_id_key
  on subscriptions (razorpay_order_id)
  where (razorpay_order_id is not null);

-- ─────────────────────────────────────────────────────────────────────────────
-- current_user_is_pro() — the single Pro check used everywhere (OCR cap, booking
-- cap, room cap, WhatsApp gate, paywall). SECURITY DEFINER so it ignores the
-- read policy, but it scopes to the CALLER (auth.uid()), so a user can only ask
-- about themselves. STABLE: same answer within a statement.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.current_user_is_pro()
returns boolean
language sql security definer set search_path = public stable as $$
  select exists (
    select 1
    from subscriptions
    where owner_id = auth.uid()
      and status = 'active'
      and period_end > now()
  );
$$;

grant execute on function public.current_user_is_pro() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security (THE money crux, docs/05 §8). An owner may only SELECT their
-- own subscription rows. There is NO insert/update/delete policy and NO write
-- grant for `authenticated` — so a user CANNOT self-grant Pro by hitting the API
-- (e.g. inserting status='active' or flipping their own row). Only the service
-- role (which bypasses RLS) writes subscriptions, and it does so solely after the
-- Razorpay signature is verified server-side.
-- ─────────────────────────────────────────────────────────────────────────────
alter table subscriptions enable row level security;

drop policy if exists subscriptions_owner_select on subscriptions;
create policy subscriptions_owner_select on subscriptions
  for select
  using (owner_id = auth.uid());

-- SELECT only. No insert/update/delete grant on purpose (see RLS comment above).
grant select on subscriptions to authenticated;
