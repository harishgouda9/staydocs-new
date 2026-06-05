import { QueryProvider } from "@/components/providers/QueryProvider";
import { BottomNav } from "@/components/shell/BottomNav";

/**
 * Tabs shell — wraps every tab in the React Query cache and the bottom nav + FAB.
 * Content is padded by the nav height (h-nav) so nothing hides behind the bar.
 */
export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <div className="mx-auto min-h-screen w-full max-w-[440px] pb-nav">{children}</div>
      <BottomNav />
    </QueryProvider>
  );
}
