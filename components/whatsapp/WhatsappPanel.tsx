"use client";

import { useState } from "react";
import { Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import {
  formatPhoneDisplay,
  normalizePhoneE164,
  sendTimeOptions,
  type WaRecipient,
} from "@/lib/whatsapp";
import type { WhatsappData } from "@/lib/hooks/useWhatsapp";
import { SummaryPreview } from "./SummaryPreview";

export interface RecipientBusy {
  id: string;
  action: "toggle" | "remove";
}

/**
 * WA settings — presentational (no data hooks), so the Pro/free branches and the
 * preview are unit-testable in isolation. Free users (incl. demo) get the live
 * preview + a Pro upsell; Pro users get the toggle, send-time, recipients, Save.
 */
export function WhatsappPanel({
  data,
  today,
  enabled,
  sendTime,
  dirty,
  saving,
  onChangeEnabled,
  onChangeSendTime,
  onSave,
  addingRecipient,
  recipientBusy,
  onAddRecipient,
  onToggleRecipient,
  onRemoveRecipient,
  onUpgrade,
}: {
  data: WhatsappData;
  today: string;
  enabled: boolean;
  sendTime: string;
  dirty: boolean;
  saving: boolean;
  onChangeEnabled: (v: boolean) => void;
  onChangeSendTime: (v: string) => void;
  onSave: () => void;
  addingRecipient: boolean;
  recipientBusy: RecipientBusy | null;
  onAddRecipient: (name: string, phone: string) => void;
  onToggleRecipient: (id: string, active: boolean) => void;
  onRemoveRecipient: (id: string) => void;
  onUpgrade: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-[14px] leading-relaxed text-ink-2">
        Every morning, StayDocs can send your staff a WhatsApp message listing who is checking in and out
        today, with payments at a glance.
      </p>

      <SummaryPreview propertyName={data.propertyName} today={today} bookings={data.bookings} />

      {data.isPro ? (
        <>
          <SettingsCard
            enabled={enabled}
            sendTime={sendTime}
            dirty={dirty}
            saving={saving}
            onChangeEnabled={onChangeEnabled}
            onChangeSendTime={onChangeSendTime}
            onSave={onSave}
          />
          <RecipientsCard
            recipients={data.recipients}
            adding={addingRecipient}
            busy={recipientBusy}
            onAdd={onAddRecipient}
            onToggle={onToggleRecipient}
            onRemove={onRemoveRecipient}
          />
        </>
      ) : (
        <ProUpsell onUpgrade={onUpgrade} />
      )}
    </div>
  );
}

// ── Settings (Pro) ──────────────────────────────────────────────────────────

function SettingsCard({
  enabled,
  sendTime,
  dirty,
  saving,
  onChangeEnabled,
  onChangeSendTime,
  onSave,
}: {
  enabled: boolean;
  sendTime: string;
  dirty: boolean;
  saving: boolean;
  onChangeEnabled: (v: boolean) => void;
  onChangeSendTime: (v: string) => void;
  onSave: () => void;
}) {
  return (
    <section className="space-y-4 rounded-card border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[15px] font-medium text-ink">Send daily summary</p>
          <p className="mt-0.5 text-[13px] text-ink-2">A WhatsApp message to your staff each morning.</p>
        </div>
        <Toggle on={enabled} onChange={() => onChangeEnabled(!enabled)} />
      </div>

      <div className={cn("transition-opacity", !enabled && "opacity-60")}>
        <Select
          label="Send time"
          value={sendTime}
          onChange={(e) => onChangeSendTime(e.target.value)}
          options={sendTimeOptions()}
          disabled={!enabled}
        />
        <p className="mt-1.5 text-[12px] text-ink-3">Sent in IST. We send once each morning around this time.</p>
      </div>

      <Button onClick={onSave} disabled={!dirty || saving} loading={saving} fullWidth>
        Save
      </Button>
    </section>
  );
}

function RecipientsCard({
  recipients,
  adding,
  busy,
  onAdd,
  onToggle,
  onRemove,
}: {
  recipients: WaRecipient[];
  adding: boolean;
  busy: RecipientBusy | null;
  onAdd: (name: string, phone: string) => void;
  onToggle: (id: string, active: boolean) => void;
  onRemove: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!normalizePhoneE164(phone)) {
      setError("Enter a valid Indian mobile number, e.g. 98765 43210.");
      return;
    }
    setError(null);
    onAdd(name.trim(), phone.trim());
    setName("");
    setPhone("");
  }

  return (
    <section className="space-y-3 rounded-card border border-hairline bg-surface p-4">
      <div>
        <p className="text-[15px] font-medium text-ink">Who gets it</p>
        <p className="mt-0.5 text-[13px] text-ink-2">
          Add the staff numbers that should receive the summary. Please confirm they agreed to get it.
        </p>
      </div>

      {recipients.length === 0 ? (
        <p className="rounded-card border border-dashed border-hairline px-4 py-5 text-center text-[13px] text-ink-3">
          No numbers yet. Add one below.
        </p>
      ) : (
        <ul className="divide-y divide-hairline">
          {recipients.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-ink">{r.name || formatPhoneDisplay(r.phone_e164)}</p>
                {r.name && <p className="text-[12px] text-ink-3">{formatPhoneDisplay(r.phone_e164)}</p>}
              </div>
              <Toggle
                on={r.active}
                disabled={busy?.id === r.id && busy.action === "toggle"}
                onChange={() => onToggle(r.id, !r.active)}
              />
              <button
                type="button"
                onClick={() => onRemove(r.id)}
                disabled={busy?.id === r.id && busy.action === "remove"}
                aria-label={`Remove ${r.name || formatPhoneDisplay(r.phone_e164)}`}
                className="flex h-9 w-9 items-center justify-center rounded-pill text-ink-3 hover:bg-brick-tint hover:text-brick disabled:opacity-50"
              >
                <Trash2 size={16} strokeWidth={1.75} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2.5 border-t border-hairline pt-3">
        <Input
          label="Name (optional)"
          placeholder="e.g. Front desk"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label="WhatsApp number"
          type="tel"
          inputMode="tel"
          placeholder="98765 43210"
          value={phone}
          error={error ?? undefined}
          onChange={(e) => {
            setPhone(e.target.value);
            if (error) setError(null);
          }}
        />
        <button
          type="button"
          onClick={submit}
          disabled={adding}
          className="inline-flex items-center gap-1.5 rounded-pill bg-ink px-3.5 py-2.5 text-[13px] font-medium text-surface hover:bg-ink/90 disabled:opacity-50"
        >
          {adding ? <Loader2 size={15} strokeWidth={1.75} className="animate-spin" /> : <Plus size={15} strokeWidth={1.75} />}
          Add number
        </button>
      </div>
    </section>
  );
}

// ── Upsell (free / demo) ────────────────────────────────────────────────────

function ProUpsell({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <section className="rounded-card border border-amber-border bg-amber-tint p-5 text-center">
      <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-pill bg-amber/15 text-amber">
        <Lock size={18} strokeWidth={1.75} />
      </span>
      <p className="mt-3 text-[15px] font-medium text-ink">Daily summary is a Pro feature</p>
      <p className="mt-1 text-[13px] text-ink-2">
        Upgrade to send this WhatsApp summary to your team automatically every morning.
      </p>
      <button
        type="button"
        onClick={onUpgrade}
        className="mt-4 inline-flex h-input items-center justify-center rounded-pill bg-ink px-5 text-[14px] font-medium text-surface hover:bg-ink/90"
      >
        Upgrade to Pro
      </button>
    </section>
  );
}

// ── A hand-built switch (Tailwind only). Sage = on (04-UIUX-BRIEF). ──────────

function Toggle({ on, disabled, onChange }: { on: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-pill transition-colors disabled:opacity-50",
        on ? "bg-sage" : "bg-hairline",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-6 w-6 rounded-full bg-surface shadow-sm transition-transform",
          on ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}
