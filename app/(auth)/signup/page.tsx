import type { Metadata } from "next";
import { SignupForm } from "@/components/auth/SignupForm";

export const metadata: Metadata = { title: "Create account · StayDocs" };

export default function SignupPage() {
  return (
    <main>
      <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
        Create your account
      </h1>
      <p className="mt-2 text-[14px] text-ink-2">
        A few details and you&apos;re ready to add your first booking.
      </p>

      <div className="mt-8">
        <SignupForm />
      </div>
    </main>
  );
}
