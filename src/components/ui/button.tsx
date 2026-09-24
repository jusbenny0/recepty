import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#16a34a] focus-visible:ring-offset-2 min-h-[44px] cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#16a34a] text-white font-bold shadow-xs hover:bg-[#15803d] active:scale-[0.98]",
        destructive:
          "bg-[#ef4444] text-white font-bold shadow-xs hover:bg-[#dc2626] active:scale-[0.98]",
        destructiveOutline:
          "border border-red-200 bg-white text-red-600 shadow-xs hover:bg-red-50 hover:border-red-300 active:scale-[0.98]",
        outline:
          "border border-slate-200 bg-white text-[#0f3653] shadow-xs hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98]",
        secondary:
          "bg-slate-100 text-[#0f3653] shadow-xs hover:bg-slate-200 active:scale-[0.98]",
        ghost:
          "text-[#0f3653] hover:bg-slate-100 active:scale-[0.98]",
        link:
          "text-[#0f3653] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5 py-2.5",
        sm: "h-9 px-3 text-xs min-h-[44px]",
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
