import Image from "next/image";

// Auth route group (Login, Signup, Onboarding). Single mobile-width column on
// the warm canvas — no bottom nav, no FAB (03-APP-FLOW §1). The brand mark sits
// once up here so every auth screen carries it.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col px-6 py-12">
        <Image
          src="/brand/mark.png"
          alt="StayDocs"
          width={48}
          height={48}
          priority
          className="mb-6 h-12 w-12"
        />
        {children}
      </div>
    </div>
  );
}
