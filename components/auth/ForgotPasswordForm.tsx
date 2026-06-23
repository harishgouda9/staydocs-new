"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { sendPasswordReset } from "@/lib/supabase";
import { mapAuthError } from "@/lib/errors";

const schema = z.object({
  email: z.string().min(1, "Enter your email").email("Enter a valid email"),
});
type Values = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setFormError(null);
    try {
      await sendPasswordReset(values.email);
      // Always confirm — Supabase never reveals whether the email exists.
      setSentTo(values.email);
    } catch (err) {
      setFormError(mapAuthError(err).friendly);
    }
  }

  if (sentTo) {
    return (
      <div className="flex flex-col items-center text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sage-tint">
          <MailCheck size={28} strokeWidth={1.75} className="text-sage" />
        </div>
        <h2 className="mt-5 text-[22px] font-semibold text-ink">Check your inbox</h2>
        <p className="mt-2.5 text-[14px] leading-relaxed text-ink-2">
          If an account uses {sentTo}, we&apos;ve sent a link to reset your password. It expires in
          an hour.
        </p>
        <Link href="/login" className="mt-6 text-[13px] font-medium text-sage underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={errors.email?.message}
        {...register("email")}
      />

      {formError && (
        <p role="alert" className="text-[13px] text-brick">
          {formError}
        </p>
      )}

      <Button type="submit" fullWidth loading={isSubmitting} className="mt-2">
        Send reset link
      </Button>

      <p className="mt-4 text-center text-[13px] text-ink-2">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-sage underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
