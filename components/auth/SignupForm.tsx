"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { signUp } from "@/lib/supabase";
import { mapAuthError } from "@/lib/errors";
import { leaveDemoModeKeepBookings } from "@/lib/demo-store";

const schema = z.object({
  fullName: z.string().trim().min(2, "Enter your name"),
  email: z.string().min(1, "Enter your email").email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters"),
  terms: z.boolean().refine((v) => v === true, {
    message: "Please accept the terms to continue",
  }),
});
type Values = z.infer<typeof schema>;

export function SignupForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: "", email: "", password: "", terms: false },
  });

  async function onSubmit(values: Values) {
    setFormError(null);
    try {
      const { needsEmailConfirmation } = await signUp({
        email: values.email,
        password: values.password,
        fullName: values.fullName,
      });
      // Leaving demo for a real account. Keep the demo bookings in localStorage
      // so the owner can import them once their account + rooms exist (Flow E
      // export); Today shows the import prompt. Only the demo flag/scans/seeded
      // notifications are cleared here.
      leaveDemoModeKeepBookings();
      if (needsEmailConfirmation) {
        setConfirmEmail(values.email);
        return;
      }
      router.replace("/onboarding");
    } catch (err) {
      setFormError(mapAuthError(err).friendly);
    }
  }

  if (confirmEmail) {
    return (
      <div className="flex flex-col items-center text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sage-tint">
          <MailCheck size={28} strokeWidth={1.75} className="text-sage" />
        </div>
        <h2 className="mt-5 text-[22px] font-semibold text-ink">Check your inbox</h2>
        <p className="mt-2.5 text-[14px] leading-relaxed text-ink-2">
          We sent a confirmation link to {confirmEmail}. Tap it to finish setting up
          your account.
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
        label="Full name"
        autoComplete="name"
        placeholder="Your name"
        error={errors.fullName?.message}
        {...register("fullName")}
      />
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={errors.email?.message}
        {...register("email")}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        error={errors.password?.message}
        {...register("password")}
      />

      <label className="flex items-start gap-2.5 text-[13px] text-ink-2">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-ink"
          {...register("terms")}
        />
        <span>
          I agree to the terms of service and privacy policy.
          {errors.terms && (
            <span className="mt-1 block text-brick">{errors.terms.message}</span>
          )}
        </span>
      </label>

      {formError && (
        <p role="alert" className="text-[13px] text-brick">
          {formError}
        </p>
      )}

      <Button type="submit" fullWidth loading={isSubmitting} className="mt-2">
        Create account
      </Button>

      <p className="mt-4 text-center text-[13px] text-ink-2">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-sage underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
