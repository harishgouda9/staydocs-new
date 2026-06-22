"use client";

import { forwardRef, useId } from "react";
import { cn } from "@/lib/utils";
import { FieldFlag } from "@/components/ui/Input";

/**
 * Textarea — the multi-line sibling of Input (Tailwind only, no UI libs). Same
 * label / error / flag contract so booking notes and the like read consistently.
 */
export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  flag?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, flag, id, className, rows = 3, ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;

  return (
    <div>
      {label && (
        <label
          htmlFor={textareaId}
          className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-ink-2"
        >
          {label}
          {flag && <FieldFlag />}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        className={cn(
          "w-full resize-none rounded-card border bg-surface px-4 py-3 text-[15px] text-ink",
          "placeholder:text-ink-3 focus:outline-none focus:ring-2",
          error
            ? "border-brick focus:ring-brick/30"
            : "border-hairline focus:border-sage focus:ring-sage/25",
          className,
        )}
        {...props}
      />
      {error && <p className="mt-1.5 text-[13px] text-brick">{error}</p>}
    </div>
  );
});
