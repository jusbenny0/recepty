import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Tlačítka „Cihlová“: rohy 2 px, bez stínů, písmo 16 px, výška 44–48 px. Sekundární a obrysová
// mají rámeček `line` (≥ 3 : 1 proti ploše), ne jen výplň (N10).
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm text-base font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-5 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf min-h-[44px] cursor-pointer active:translate-y-px",
  {
    variants: {
      variant: {
        default: "bg-green text-white hover:bg-green-hover",
        destructive: "bg-danger text-white hover:bg-[#8f1c13]",
        destructiveOutline: "border-[1.5px] border-danger bg-paper text-danger hover:bg-danger-wash",
        outline: "border-[1.5px] border-line bg-paper text-ink hover:border-green hover:bg-wash",
        secondary: "border-[1.5px] border-line bg-wash text-ink hover:bg-rule-strong",
        ghost: "text-ink hover:bg-wash",
        link: "text-green underline underline-offset-4 decoration-1 hover:decoration-2",
      },
      size: {
        default: "h-12 px-5",
        sm: "h-11 px-3.5 text-base",
        lg: "h-12 px-6 text-base",
        icon: "h-12 w-12 p-0",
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
