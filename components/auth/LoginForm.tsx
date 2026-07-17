"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getBrowserClient, signIn } from "@/lib/supabase";
import { mapAuthError } from "@/lib/errors";
import { setDemoMode } from "@/lib/demo-mode";

const schema = z.object({
  email: z.string().min(1, "Enter your email").email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setFormError(null);
    try {
      await signIn(values);
    } catch (err) {
      setFormError(mapAuthError(err).friendly);
      return;
    }
    // Signed in. Route to onboarding only when we positively know there is no
    // property yet — if this best-effort lookup fails, Today is the safe
    // destination. A successful sign-in must never surface as a login error.
    let target = "/today";
    try {
      const supabase = getBrowserClient();
      const { data, error } = await supabase.from("properties").select("id").limit(1);
      if (!error && (data?.length ?? 0) === 0) target = "/onboarding";
    } catch {
      // keep /today
    }
    router.replace(target);
  }

  function tryDemo() {
    setDemoMode();
    router.push("/today");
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
      <Input
        label="Password"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        error={errors.password?.message}
        {...register("password")}
      />

      <div className="-mt-1 text-right">
        <Link href="/forgot-password" className="text-[13px] font-medium text-sage underline">
          Forgot password?
        </Link>
      </div>

      {formError && (
        <p role="alert" className="text-[13px] text-brick">
          {formError}
        </p>
      )}

      <Button type="submit" fullWidth loading={isSubmitting} className="mt-2">
        Sign in
      </Button>

      <Button type="button" variant="secondary" fullWidth onClick={tryDemo}>
        Try without signing in
      </Button>

      <p className="mt-4 text-center text-[13px] text-ink-2">
        Don&apos;t have an account?{" "}
        <Link href="/signup" className="font-medium text-sage underline">
          Create one
        </Link>
      </p>
    </form>
  );
}
