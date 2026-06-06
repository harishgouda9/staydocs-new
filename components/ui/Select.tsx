"use client";

import { forwardRef, useId } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FieldFlag } from "@/components/ui/Input";

/**
 * Select — a styled native <select> (Tailwind only, no UI libs). Native gives a
 * proper mobile picker for the front desk. Height 48 (h-input), radius 10.
 */
export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
  /** Flag a low-confidence OCR field with an amber "check this" dot (Flow C). */
  flag?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, options, placeholder, flag, id, className, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <div>
      {label && (
        <label
          htmlFor={selectId}
          className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-ink-2"
        >
          {label}
          {flag && <FieldFlag />}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={error ? true : undefined}
          className={cn(
            "h-input w-full appearance-none rounded-pill border bg-surface pl-4 pr-11 text-[15px] text-ink",
            "focus:outline-none focus:ring-2",
            error
              ? "border-brick focus:ring-brick/30"
              : "border-hairline focus:border-sage focus:ring-sage/25",
            className,
          )}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={18}
          strokeWidth={1.75}
          className="pointer-events-none absolute inset-y-0 right-4 my-auto text-ink-3"
        />
      </div>
      {error && <p className="mt-1.5 text-[13px] text-brick">{error}</p>}
    </div>
  );
});
