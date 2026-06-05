// Auth route group (Login, Signup, Onboarding). Single mobile-width column on
// the warm canvas — no bottom nav, no FAB (03-APP-FLOW §1).
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col px-6 py-12">
        {children}
      </div>
    </div>
  );
}
