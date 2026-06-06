"use client";

import { forwardRef, useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Input — Tailwind only. Height 48 (h-input), radius 10 (rounded-pill).
 * Optional label and error copy; password fields get an eye toggle.
 * Numeric money fields should pass inputMode="numeric" for the keypad.
 */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  /** Friendly error copy shown below the field (brick). */
  error?: string;
  /** Flag a low-confidence OCR field with an amber "check this" dot (Flow C). */
  flag?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, flag, type = "text", id, className, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const isPassword = type === "password";
  const [reveal, setReveal] = useState(false);
  const resolvedType = isPassword && reveal ? "text" : type;

  return (
    <div>
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-ink-2"
        >
          {label}
          {flag && <FieldFlag />}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={resolvedType}
          aria-invalid={error ? true : undefined}
          className={cn(
            "h-input w-full rounded-pill border bg-surface px-4 text-[15px] text-ink",
            "placeholder:text-ink-3",
            "focus:outline-none focus:ring-2",
            error
              ? "border-brick focus:ring-brick/30"
              : "border-hairline focus:border-sage focus:ring-sage/25",
            isPassword && "pr-12",
            className,
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-3 hover:text-ink-2"
          >
            {reveal ? (
              <EyeOff size={18} strokeWidth={1.75} />
            ) : (
              <Eye size={18} strokeWidth={1.75} />
            )}
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 text-[13px] text-brick">{error}</p>}
    </div>
  );
});

/** Amber "check this" marker for a low-confidence OCR field (04-UIUX-BRIEF — amber = check). */
export function FieldFlag() {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber">
      <span className="h-1.5 w-1.5 rounded-full bg-amber" aria-hidden="true" />
      Check this
    </span>
  );
}
