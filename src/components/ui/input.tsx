import * as React from "react";
import { cn } from "@/lib/utils";

// Pole: varianta B "Čerstvá bylinka" — kulaté pilulky, žádné ostré hrany.
export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-full border border-rule-strong bg-paper px-4 py-2 text-base text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-leaf focus-visible:border-green disabled:cursor-not-allowed disabled:opacity-50 min-h-[44px] transition-colors",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";
