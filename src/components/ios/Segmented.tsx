"use client";

import { cn } from "@/lib/utils";

/** Přepínač segmentů (iPhone): dvě až tři rovnocenné volby v jedné liště. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex gap-0.5 rounded-sm bg-rule-strong p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-11 flex-1 cursor-pointer rounded-[10px] px-2 text-base font-semibold text-ink transition-colors duration-200",
            value === o.value && "bg-wash shadow-sm"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
