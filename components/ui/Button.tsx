"use client";

import { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Button — Tailwind only, no UI libs (04-UIUX-BRIEF anti-patterns).
 * Height 48 (h-input), radius 10 (rounded-pill), Inter 600 (font-semibold).
 * FAB is ink, never amber; primary CTAs are ink (04-UIUX-BRIEF §roles).
 */
export type ButtonVariant = "ink" | "sage" | "secondary" | "ghost" | "destructive";

const VARIANTS: Record<ButtonVariant, string> = {
  ink: "bg-ink text-surface hover:bg-ink/90 active:bg-ink/80",
  sage: "bg-sage text-surface hover:bg-sage/90 active:bg-sage/80",
  secondary:
    "bg-surface text-ink border border-hairline hover:bg-surface-muted active:bg-surface-muted",
  ghost: "bg-transparent text-ink hover:bg-surface-muted active:bg-surface-muted",
  destructive: "bg-brick text-surface hover:bg-brick/90 active:bg-brick/80",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** Show a spinner and disable the button. */
  loading?: boolean;
  /** Stretch to the container width (auth CTAs, sticky CTAs). */
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "ink", loading = false, fullWidth = false, disabled, className, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex h-input items-center justify-center gap-2 rounded-pill px-5",
        "text-[15px] font-semibold transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30",
        "disabled:cursor-not-allowed disabled:opacity-50",
        fullWidth && "w-full",
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 size={18} strokeWidth={1.75} className="animate-spin" />}
      {children}
    </button>
  );
});
