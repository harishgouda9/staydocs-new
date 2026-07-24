-- 0007_per_property_plans.sql — per-property subscriptions (docs/12 P1).
-- Source of truth: docs/12-MULTI-PROPERTY-BUILD-PROMPTS.md (the plan table + P1).
--
-- ── RUN ORDER (Supabase SQL editor — the project has no migration runner) ──────
-- STEP 1 (run this ONE line ALONE first, NOT inside this file / not in a txn):
--
--     alter type plan_type add value if not exists 'half_yearly';
--
-- Postgres forbids USING a newly-added enum value in the same transaction that
-- adds it, and the SQL editor wraps a multi-statement paste in one transaction —
-- so the enum-add must be executed on its own before anything references
-- 'half_yearly'. Nothing in STEP 2 references it, but keep them separate to be safe.
--
-- STEP 2: run the rest of this file. It opens with a guard that RAISES if STEP 1
-- was skipped, so a forgotten enum-add fails here rather than at first checkout.
--
-- DEPLOY ORDER: apply this migration BEFORE deploying the app build that ships
-- with it. The app calls increment_ocr_usage(p_property_id) and reads
-- ocr_usage.property_id, neither of which exists until this runs.
--
-- Prereqs already shipped in 0006_channex.sql: the plan_tier enum, the
-- subscriptions.tier column (default 'pro', active rows backfilled), and
-- current_user_tier(). This migration is ADDITIVE and leaves existing rows intact
-- apart from the property_id backfills below. It does NOT touch bookings, the
-- no_double_booking exclusion constraint, or lib/availability.ts.

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 1 pre-check. Nothing below REFERENCES 'half_yearly', so STEP 2 would apply
-- cleanly even if STEP 1 was skipped — and the mistake would only surface later as
-- a 500 on the first 6-month checkout (subscriptions.plan is plan_type). Fail
-- loudly HERE instead, at apply time.
-- ─────────────────────────────────────────────────────────────────────────────
do $$ begin
  if not exists (
    select 1 from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    where t.typname = 'plan_type' and e.enumlabel = 'half_yearly'
  ) then
    raise exception
      'STEP 1 missing: run "alter type plan_type add value if not exists ''half_yearly'';" alone first, then re-run this file.';
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- subscriptions.property_id — which property a given order pays for. One Razorpay
-- order = one property × one tier × one period. Nullable so the guarded add + the
-- backfill below can run without rewriting historical pending rows.
-- ─────────────────────────────────────────────────────────────────────────────
alter table subscriptions
  add column if not exists property_id uuid references properties(id) on delete cascade;

-- Backfill existing ACTIVE subscriptions to the owner's first property. tier was
-- already backfilled to 'pro' by 0006, so an existing Pro user's first property
-- reads as pro after this runs. Pending/expired rows are left as-is (harmless).
update subscriptions s
  set property_id = (
    select p.id
    from properties p
    where p.owner_id = s.owner_id
    order by p.created_at asc
    limit 1
  )
  where s.status = 'active' and s.property_id is null;

-- Active-row lookups for property_tier()/property_is_paid() and the paywall read.
create index if not exists subscriptions_property_status_idx
  on subscriptions (property_id, status);

-- ─────────────────────────────────────────────────────────────────────────────
-- property_tier() / property_is_paid() — per-property mirror of current_user_tier()
-- (0006). SECURITY DEFINER so they read subscriptions regardless of the owner
-- SELECT policy; keyed by property_id (the caller confirms ownership before it
-- matters — RLS gates every subsequent write, and P3 adds explicit scope guards).
-- 'free' whenever there is no active row or the period has expired — fail-safe,
-- matching current_user_tier()'s style.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.property_tier(p_property_id uuid)
returns plan_tier
language sql security definer set search_path = public stable as $$
  select coalesce(
    (select tier
       from subscriptions
      where property_id = p_property_id
        and status = 'active'
        and period_end > now()
        -- Scope to the CALLER, mirroring current_user_tier()/current_user_is_pro().
        -- SECURITY DEFINER bypasses the subscriptions owner-SELECT policy, so
        -- without this a signed-in user could read any property's tier by id.
        -- A property the caller doesn't own reads 'free' (no rows ⇒ coalesce).
        and public.owns_property(p_property_id)
      order by period_end desc
      limit 1),
    'free'::plan_tier
  );
$$;

create or replace function public.property_is_paid(p_property_id uuid)
returns boolean
language sql security definer set search_path = public stable as $$
  select public.property_tier(p_property_id) <> 'free';
$$;

grant execute on function public.property_tier(uuid)    to authenticated;
grant execute on function public.property_is_paid(uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- current_user_is_pro() — kept working through the P1→P4 transition: true iff ANY
-- of the owner's properties is paid. Behaviourally the same as the 0003 version
-- (an active row already meant a paid account), now explicit about tier <> 'free'
-- so a future 'free'-tier active row can't accidentally read as Pro. The remaining
-- account-level callers (client hooks, onboarding, settings) keep working until
-- they migrate to property_tier() in P1–P4.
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
      and tier <> 'free'
  );
$$;

grant execute on function public.current_user_is_pro() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- ocr_usage → metered PER PROPERTY per month (docs/12 P1). Add property_id, drop
-- the old (owner_id, month) uniqueness, and re-key on (property_id, month) so a
-- second property's scans don't collide with the first's row for the same month.
-- ─────────────────────────────────────────────────────────────────────────────
alter table ocr_usage
  add column if not exists property_id uuid references properties(id) on delete cascade;

-- Backfill existing usage rows to the owner's first property.
update ocr_usage u
  set property_id = (
    select p.id
    from properties p
    where p.owner_id = u.owner_id
    order by p.created_at asc
    limit 1
  )
  where u.property_id is null;

-- Retire the account-level unique (0004 named it ocr_usage_owner_id_month_key) and
-- key metering per property per month instead.
alter table ocr_usage drop constraint if exists ocr_usage_owner_id_month_key;
create unique index if not exists ocr_usage_property_month_key on ocr_usage (property_id, month);

-- increment_ocr_usage(property) — atomic per-property "use one scan". SECURITY
-- DEFINER, scopes owner_id to the caller; the route passes the property scanned.
create or replace function public.increment_ocr_usage(p_property_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  new_count int;
begin
  insert into ocr_usage (owner_id, property_id, month, scan_count)
  values (auth.uid(), p_property_id, date_trunc('month', now())::date, 1)
  on conflict (property_id, month)
  do update set scan_count = ocr_usage.scan_count + 1
  returning scan_count into new_count;
  return new_count;
end $$;

-- The 0-arg 0004 version is KEPT (not dropped) as a thin wrapper onto the caller's
-- first property. Postgres resolves overloads by signature, so dropping it would
-- break metering for any app instance still calling the old signature mid-rollout
-- — a silently un-metered window on a COGS path. Retire it in a later migration
-- once no instance calls the 0-arg form.
create or replace function public.increment_ocr_usage()
returns int
language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
begin
  select id into pid
    from properties
   where owner_id = auth.uid()
   order by created_at asc
   limit 1;
  if pid is null then return 0; end if;
  return public.increment_ocr_usage(pid);
end $$;

grant execute on function public.increment_ocr_usage(uuid) to authenticated;
grant execute on function public.increment_ocr_usage()     to authenticated;
