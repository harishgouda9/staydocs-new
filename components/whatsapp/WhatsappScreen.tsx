"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { whatsappKeys, useWhatsappData } from "@/lib/hooks/useWhatsapp";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import {
  addWhatsappRecipient,
  removeWhatsappRecipient,
  setWhatsappEnabled,
  setWhatsappRecipientActive,
  setWhatsappSendTime,
} from "@/lib/actions/whatsapp";
import { todayIST } from "@/lib/utils";
import { WA_DEFAULT_SEND_TIME } from "@/lib/whatsapp";
import { WhatsappPanel, type RecipientBusy } from "./WhatsappPanel";

/**
 * WA daily-summary settings (03-APP-FLOW Flow D) — container. Wires the data hook
 * + Pro-gated actions to the presentational panel. A sub-screen: it pushes over
 * the tabs (the nav hides for /settings/whatsapp). Settings (toggle + send time)
 * stage locally and persist together on Save; recipients add/pause/remove apply
 * immediately. The toggle only ever reaches a Pro user — the panel shows free
 * users the upsell instead — and enabling is re-checked on the server.
 */
export function WhatsappScreen() {
  const { data, isLoading, isError, refetch } = useWhatsappData();
  const queryClient = useQueryClient();
  const router = useRouter();
  const today = todayIST();
  // The property these settings belong to, latched when the screen opened (P3), so
  // switching properties mid-edit can't retarget the save.
  const propertyId = useCapturedPropertyId();

  const [enabled, setEnabled] = useState(false);
  const [sendTime, setSendTime] = useState(WA_DEFAULT_SEND_TIME);
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addingRecipient, setAddingRecipient] = useState(false);
  const [recipientBusy, setRecipientBusy] = useState<RecipientBusy | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  // Hydrate the staged settings once from the loaded values; a later refetch
  // (e.g. after Save) doesn't clobber in-progress edits.
  useEffect(() => {
    if (data && !hydrated) {
      setEnabled(data.settings.enabled);
      setSendTime(data.settings.send_time_local);
      setHydrated(true);
    }
  }, [data, hydrated]);

  const dirty =
    !!data && (enabled !== data.settings.enabled || sendTime !== data.settings.send_time_local);

  function invalidate() {
    return queryClient.invalidateQueries({ queryKey: whatsappKeys.all });
  }

  function showFlash(msg: string) {
    setFlash(msg);
    setTimeout(() => setFlash(null), 4000);
  }

  async function onSave() {
    if (!propertyId) return showFlash("Reopen this screen and try again.");
    setSaving(true);
    const timeRes = await setWhatsappSendTime(propertyId, sendTime);
    const res = timeRes.ok ? await setWhatsappEnabled(propertyId, enabled) : timeRes;
    setSaving(false);
    await invalidate();
    showFlash(res.ok ? "Saved." : res.friendly);
  }

  async function onAddRecipient(name: string, phone: string) {
    if (!propertyId) return showFlash("Reopen this screen and try again.");
    setAddingRecipient(true);
    const res = await addWhatsappRecipient({ propertyId, name, phone });
    setAddingRecipient(false);
    await invalidate();
    if (!res.ok) showFlash(res.friendly);
  }

  async function onToggleRecipient(id: string, active: boolean) {
    setRecipientBusy({ id, action: "toggle" });
    const res = await setWhatsappRecipientActive(id, active);
    setRecipientBusy(null);
    await invalidate();
    if (!res.ok) showFlash(res.friendly);
  }

  async function onRemoveRecipient(id: string) {
    setRecipientBusy({ id, action: "remove" });
    const res = await removeWhatsappRecipient(id);
    setRecipientBusy(null);
    await invalidate();
    if (!res.ok) showFlash(res.friendly);
  }

  function onUpgrade() {
    router.push("/paywall");
  }

  return (
    <main className="flex flex-col gap-6 px-6 py-7">
      <header className="flex items-center gap-2">
        <Link
          href="/settings"
          aria-label="Back to settings"
          className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
        >
          <ArrowLeft size={20} strokeWidth={1.75} />
        </Link>
        <div>
          <h1 className="text-[22px] font-semibold text-ink">Daily summary on WhatsApp</h1>
          <p className="mt-0.5 text-[13px] text-ink-2">A morning message to your team, automatically.</p>
        </div>
      </header>

      {flash && (
        <div className="rounded-card border border-hairline bg-sage-bg px-4 py-3 text-[13px] text-ink">{flash}</div>
      )}

      {isLoading && <Skeleton />}

      {isError && <RetryCard onRetry={() => refetch()} />}

      {data && (
        <WhatsappPanel
          data={data}
          today={today}
          enabled={enabled}
          sendTime={sendTime}
          dirty={dirty}
          saving={saving}
          onChangeEnabled={setEnabled}
          onChangeSendTime={setSendTime}
          onSave={onSave}
          addingRecipient={addingRecipient}
          recipientBusy={recipientBusy}
          onAddRecipient={onAddRecipient}
          onToggleRecipient={onToggleRecipient}
          onRemoveRecipient={onRemoveRecipient}
          onUpgrade={onUpgrade}
        />
      )}
    </main>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4">
      <div className="h-40 animate-pulse rounded-card bg-surface-muted" />
      <div className="h-28 animate-pulse rounded-card bg-surface-muted" />
    </div>
  );
}

function RetryCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-5 text-center">
      <p className="text-[14px] text-ink-2">We couldn&apos;t load your summary settings.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
      >
        <RefreshCw size={15} strokeWidth={1.75} />
        Try again
      </button>
    </div>
  );
}
