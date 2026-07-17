import type { CSSProperties } from "react";
import { getSourceDisplayMeta } from "@/lib/sources";
import { cn } from "@/lib/utils";

interface SourceBadgeProps {
  source: string;
  size?: "xs" | "sm";
  className?: string;
}

export function SourceBadge({ source, size = "sm", className }: SourceBadgeProps) {
  const meta = getSourceDisplayMeta(source);
  const style: CSSProperties = {
    color: meta.color,
    backgroundColor: meta.background,
    borderColor: meta.border,
  };

  return (
    <span
      title={meta.label}
      className={cn(
        "inline-flex shrink-0 items-center rounded-pill border font-semibold",
        "max-w-[132px] overflow-hidden whitespace-nowrap",
        size === "xs" ? "px-2 py-0.5 text-[11px] leading-[18px]" : "px-2.5 py-0.5 text-[12px] leading-5",
        className,
      )}
      style={style}
    >
      <span className="truncate">{meta.label}</span>
    </span>
  );
}
