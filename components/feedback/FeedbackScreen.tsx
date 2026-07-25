"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { feedbackKeys, useFeedbackData } from "@/lib/hooks/useFeedback";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import {
  setFeedbackEnabled,
  setFeedbackReviewUrl,
  setFeedbackSendTime,
} from "@/lib/actions/feedback";
import { FEEDBACK_DEFAULT_SEND_TIME } from "@/lib/feedback";
import { FeedbackPanel } from "./FeedbackPanel";

/**
 * Guest feedback settings (docs/12 P5 Part C) — container. Wires the data hook +
 * Max-gated actions to the presentational panel. A sub-screen: it pushes over the
 * tabs. Settings stage locally and persist together on Save; the Max check is
 * re-run on the server for every write.
 *
 * The property is latched when the screen opens (docs/12 P3), so switching
 * properties mid-edit can't retarget the save.
 */
export function FeedbackScreen() {
  const { data, isLoading, isError, refetch } = useFeedbackData();
  const queryClient = useQueryClient();
  const router = useRouter();
  const propertyId = useCapturedPropertyId();

  const [enabled, setEnabled] = useState(false);
  const [sendTime, setSendTime] = useState(FEEDBACK_DEFAULT_SEND_TIME);
  const [reviewUrl, setReviewUrl] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  // Hydrate the staged settings once; a later refetch doesn't clobber edits.
  useEffect(() => {
    if (data && !hydrated) {
      setEnabled(data.settings.enabled);
      setSendTime(data.settings.send_time_local);
      setReviewUrl(data.settings.google_review_url ?? "");
      setHydrated(true);
    }
  }, [data, hydrated]);

  const dirty =
    !!data &&
    (enabled !== data.settings.enabled ||
      sendTime !== data.settings.send_time_local ||
      reviewUrl !== (data.settings.google_review_url ?? ""));

  function showFlash(msg: string) {
    setFlash(msg);
    setTimeout(() => setFlash(null), 4000);
  }

  async function onSave() {
    if (!propertyId) return showFlash("Reopen this screen and try again.");
    setSaving(true);
    // Link and time first, then the toggle: enabling last means we never turn the
    // feature on for a property whose link failed to save.
    const urlRes = await setFeedbackReviewUrl(propertyId, reviewUrl);
    const timeRes = urlRes.ok ? await setFeedbackSendTime(propertyId, sendTime) : urlRes;
    const res = timeRes.ok ? await setFeedbackEnabled(propertyId, enabled) : timeRes;
    setSaving(false);
    await queryClient.invalidateQueries({ queryKey: feedbackKeys.all });
    showFlash(res.ok ? "Saved." : res.friendly);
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
          <h1 className="text-[22px] font-semibold text-ink">Guest feedback requests</h1>
          <p className="mt-0.5 text-[13px] text-ink-2">Ask happy guests to leave a review.</p>
        </div>
      </header>

      {flash && (
        <div className="rounded-card border border-hairline bg-sage-bg px-4 py-3 text-[13px] text-ink">
          {flash}
        </div>
      )}

      {isLoading && <Skeleton />}

      {isError && <RetryCard onRetry={() => refetch()} />}

      {data && (
        <FeedbackPanel
          data={data}
          enabled={enabled}
          sendTime={sendTime}
          reviewUrl={reviewUrl}
          dirty={dirty}
          saving={saving}
          onChangeEnabled={setEnabled}
          onChangeSendTime={setSendTime}
          onChangeReviewUrl={setReviewUrl}
          onSave={onSave}
          onUpgrade={() => router.push("/paywall")}
        />
      )}
    </main>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-32 animate-pulse rounded-card bg-surface-muted" />
      <div className="h-40 animate-pulse rounded-card bg-surface-muted" />
    </div>
  );
}

function RetryCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-5 text-center">
      <p className="text-[14px] text-ink-2">We couldn&apos;t load your feedback settings.</p>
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
