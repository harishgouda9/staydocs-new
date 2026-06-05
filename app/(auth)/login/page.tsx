import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in · StayDocs" };

export default function LoginPage() {
  return (
    <main>
      <div className="flex h-16 w-16 items-center justify-center rounded-card border border-hairline bg-surface">
        <span className="text-[20px] font-semibold text-ink">S</span>
      </div>
      <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-tight text-ink">
        Welcome to StayDocs
      </h1>
      <p className="mt-2 text-[14px] text-ink-2">Sign in to manage your bookings.</p>

      <div className="mt-8">
        <LoginForm />
      </div>
    </main>
  );
}
