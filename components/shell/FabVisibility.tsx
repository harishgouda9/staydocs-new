"use client";

/**
 * FAB visibility — lets a screen hide the bottom-nav add-booking FAB while it
 * owns the bottom of the screen (e.g. the calendar's ActionPanel; 03-APP-FLOW
 * C2: "Hide BottomNav FAB while the panel is open"). The provider wraps both the
 * page content and the nav in the tabs layout, so a page and the nav share it.
 */
import { createContext, useContext, useEffect, useState } from "react";

interface FabVisibility {
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
}

const FabVisibilityContext = createContext<FabVisibility>({ hidden: false, setHidden: () => {} });

export function FabVisibilityProvider({ children }: { children: React.ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <FabVisibilityContext.Provider value={{ hidden, setHidden }}>{children}</FabVisibilityContext.Provider>
  );
}

export function useFabVisibility(): FabVisibility {
  return useContext(FabVisibilityContext);
}

/** Hide the FAB while `hidden` is true; always restores it on unmount. */
export function useHideFab(hidden: boolean): void {
  const { setHidden } = useFabVisibility();
  useEffect(() => {
    setHidden(hidden);
    return () => setHidden(false);
  }, [hidden, setHidden]);
}
