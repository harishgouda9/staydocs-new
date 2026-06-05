import { DemoBanner } from "@/components/shell/DemoBanner";

// Placeholder so routing works after auth. The real Today screen (T1) is built
// later — do not flesh out the tabs here.
export default function TodayPage() {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-col gap-4 px-6 py-8">
      <DemoBanner />
      <h1 className="text-[22px] font-semibold text-ink">Today</h1>
      <p className="text-[14px] text-ink-2">
        You&apos;re signed in. The Today screen will live here.
      </p>
    </main>
  );
}
