import * as React from "react";
import { cn } from "@/lib/utils";

// Pole: viditelný rámeček `line` (3,6 : 1), písmo 16 px, výška 48 px (N13).
export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-12 w-full rounded-sm border-[1.5px] border-line bg-paper px-4 py-2 text-base text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-leaf focus-visible:border-green disabled:cursor-not-allowed disabled:opacity-50 min-h-[48px] transition-colors",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";
