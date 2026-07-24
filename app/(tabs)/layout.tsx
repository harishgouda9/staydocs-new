import { QueryProvider } from "@/components/providers/QueryProvider";
import { OfflineSyncProvider } from "@/components/providers/OfflineSyncProvider";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";
import { BottomNav } from "@/components/shell/BottomNav";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { OfflineBanner } from "@/components/shell/OfflineBanner";
import { FabVisibilityProvider } from "@/components/shell/FabVisibility";
import { ToastProvider } from "@/components/ui/Toast";

/**
 * Tabs shell — wraps every tab in the React Query cache and the bottom nav + FAB.
 * Content is padded by the nav height (h-nav) so nothing hides behind the bar.
 * OfflineSyncProvider (inside the cache) drains the offline write queue on
 * reconnect; OfflineBanner shows the offline state. FabVisibilityProvider wraps
 * both so a screen (the calendar) can hide the FAB. DemoBanner renders once here
 * and self-limits to the four tab roots (Flow E).
 */
export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <ActivePropertyProvider>
        <OfflineSyncProvider>
          <FabVisibilityProvider>
            <ToastProvider>
              <div className="mx-auto min-h-screen w-full max-w-[440px] pb-nav">
                <DemoBanner />
                <OfflineBanner />
                {children}
              </div>
              <BottomNav />
            </ToastProvider>
          </FabVisibilityProvider>
        </OfflineSyncProvider>
      </ActivePropertyProvider>
    </QueryProvider>
  );
}
