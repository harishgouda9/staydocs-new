-- 0004_ocr_usage.sql — OCR free-tier metering (docs/05-BACKEND-SCHEMA §5).
-- The OCR slice of the planned 0004_ocr_whatsapp migration; the WhatsApp tables
-- ship with the WhatsApp phase. Apply in the Supabase SQL editor.
-- Pro detection uses current_user_is_pro() from the billing migration (0003); the
-- /api/ocr/scan route treats a missing function as "free", so this is safe to
-- apply before billing exists — the cap simply applies to everyone until then.

-- ─────────────────────────────────────────────────────────────────────────────
-- ocr_usage — one row per (owner, month); scan_count is bumped on each USABLE scan
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists ocr_usage (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id) on delete cascade,
  month      date not null,                      -- date_trunc('month', now())::date
  scan_count int  not null default 0,
  unique (owner_id, month)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Atomic "use one scan" — insert this month's row or bump it by one, return the
-- new count. SECURITY DEFINER so it runs regardless of the RLS write policy, but
-- it always scopes to the CALLER (auth.uid()), so a user can only meter themselves.
-- Called by the route ONLY after a read succeeds (a retry after a failure is free).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.increment_ocr_usage()
returns int
language plpgsql security definer set search_path = public as $$
declare
  new_count int;
begin
  insert into ocr_usage (owner_id, month, scan_count)
  values (auth.uid(), date_trunc('month', now())::date, 1)
  on conflict (owner_id, month)
  do update set scan_count = ocr_usage.scan_count + 1
  returning scan_count into new_count;
  return new_count;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS — an owner sees/maintains only their own usage rows (docs/05 §8)
-- ─────────────────────────────────────────────────────────────────────────────
alter table ocr_usage enable row level security;

drop policy if exists ocr_usage_owner_all on ocr_usage;
create policy ocr_usage_owner_all on ocr_usage
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

grant select, insert, update on ocr_usage to authenticated;
grant execute on function public.increment_ocr_usage() to authenticated;
