import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = { title: "Reset password · StayDocs" };

export default function ForgotPasswordPage() {
  return (
    <main>
      <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
        Forgot your password?
      </h1>
      <p className="mt-2 text-[14px] text-ink-2">
        Enter your email and we&apos;ll send you a link to set a new one.
      </p>

      <div className="mt-8">
        <ForgotPasswordForm />
      </div>
    </main>
  );
}
