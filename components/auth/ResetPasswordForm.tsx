"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getBrowserClient, updatePassword } from "@/lib/supabase";
import { mapAuthError } from "@/lib/errors";

const schema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters"),
    confirm: z.string().min(1, "Re-enter your password"),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords don't match",
    path: ["confirm"],
  });
type Values = z.infer<typeof schema>;

type LinkState = "checking" | "ready" | "invalid";

/**
 * Sets a new password from the recovery link. The link drops a short-lived
 * recovery session into the URL, which the Supabase browser client picks up
 * asynchronously — so we wait for that session (PASSWORD_RECOVERY / an existing
 * session) before showing the form, and show an "expired link" state otherwise.
 */
export function ResetPasswordForm() {
  const router = useRouter();
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    const supabase = getBrowserClient();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setLinkState("ready");
    });
    // Also check directly (covers a session already restored from the URL), then
    // give the URL detection a moment before declaring the link invalid.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setLinkState("ready");
      else setTimeout(() => setLinkState((s) => (s === "checking" ? "invalid" : s)), 2000);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function onSubmit(values: Values) {
    setFormError(null);
    try {
      await updatePassword(values.password);
      // The recovery session is now a full session — send them in. New owners with
      // no property go to onboarding, everyone else to Today.
      const supabase = getBrowserClient();
      const { data } = await supabase.from("properties").select("id").limit(1);
      router.replace(data && data.length > 0 ? "/today" : "/onboarding");
    } catch (err) {
      setFormError(mapAuthError(err).friendly);
    }
  }

  if (linkState === "checking") {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
        <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
      </div>
    );
  }

  if (linkState === "invalid") {
    return (
      <div className="rounded-card border border-hairline bg-surface p-5 text-center">
        <p className="text-[14px] text-ink-2">
          This reset link is invalid or has expired. Please request a new one.
        </p>
        <Link
          href="/forgot-password"
          className="mt-4 inline-block text-[14px] font-medium text-sage underline"
        >
          Send a new link
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        error={errors.password?.message}
        {...register("password")}
      />
      <Input
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        placeholder="Re-enter your password"
        error={errors.confirm?.message}
        {...register("confirm")}
      />

      {formError && (
        <p role="alert" className="text-[13px] text-brick">
          {formError}
        </p>
      )}

      <Button type="submit" fullWidth loading={isSubmitting} className="mt-2">
        Update password
      </Button>
    </form>
  );
}
