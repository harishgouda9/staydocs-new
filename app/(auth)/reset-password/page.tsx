import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = { title: "Set a new password · StayDocs" };

export default function ResetPasswordPage() {
  return (
    <main>
      <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
        Set a new password
      </h1>
      <p className="mt-2 text-[14px] text-ink-2">Choose a new password for your account.</p>

      <div className="mt-8">
        <ResetPasswordForm />
      </div>
    </main>
  );
}
