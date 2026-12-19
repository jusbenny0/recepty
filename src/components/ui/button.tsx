import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Tlačítka: varianta B "Čerstvá bylinka" — velkoryse kulaté pilulky, bez stínů, min. 44 px.
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm text-[15px] font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf min-h-[44px] cursor-pointer active:translate-y-px",
  {
    variants: {
      variant: {
        default: "bg-green text-white hover:bg-green-hover",
        destructive: "bg-danger text-white hover:bg-[#8f1c13]",
        destructiveOutline: "border border-danger/40 bg-paper text-danger hover:bg-danger-wash",
        outline: "border border-rule-strong bg-paper text-ink hover:border-green hover:bg-wash",
        secondary: "bg-wash text-ink hover:bg-rule-strong",
        ghost: "text-ink hover:bg-wash",
        link: "text-green underline underline-offset-4 decoration-1 hover:decoration-2",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-11 px-3 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
