import { QueryProvider } from "@/components/providers/QueryProvider";
import { BottomNav } from "@/components/shell/BottomNav";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { FabVisibilityProvider } from "@/components/shell/FabVisibility";

/**
 * Tabs shell — wraps every tab in the React Query cache and the bottom nav + FAB.
 * Content is padded by the nav height (h-nav) so nothing hides behind the bar.
 * FabVisibilityProvider wraps both so a screen (the calendar) can hide the FAB.
 * DemoBanner renders once here and self-limits to the four tab roots (Flow E).
 */
export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <FabVisibilityProvider>
        <div className="mx-auto min-h-screen w-full max-w-[440px] pb-nav">
          <DemoBanner />
          {children}
        </div>
        <BottomNav />
      </FabVisibilityProvider>
    </QueryProvider>
  );
}
