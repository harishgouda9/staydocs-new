import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in · StayDocs" };

export default function LoginPage() {
  return (
    <main>
      <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
        Welcome to StayDocs
      </h1>
      <p className="mt-2 text-[14px] text-ink-2">Sign in to manage your bookings.</p>

      <div className="mt-8">
        <LoginForm />
      </div>
    </main>
  );
}
