import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Vedlejší akce jako seznam řádků s ikonou a textem (vzorek appky design-mobbin, `ui/ActionList.tsx`;
 * vzor Starling na Mobbinu). Krémová plocha, rámeček `line`, mezi řádky tichá linka.
 * Nahrazuje řadu stejně velkých tlačítek, ze které nebylo poznat, co je důležité.
 */
export function ActionList({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("action-list overflow-hidden rounded-sm border-[1.5px] border-line bg-wash", className)}
    >
      {children}
    </div>
  );
}

export const actionRowClassName =
  "flex min-h-[56px] w-full cursor-pointer items-center gap-3.5 px-4 py-3 text-left text-base font-semibold text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-leaf [&_svg]:h-5 [&_svg]:w-5 [&_svg]:shrink-0";

export const ActionRow = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(
  ({ className, type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={cn(actionRowClassName, className)} {...props} />
  )
);
ActionRow.displayName = "ActionRow";

export function ActionRowLink({ className, ...props }: React.ComponentProps<typeof Link>) {
  return <Link className={cn(actionRowClassName, className)} {...props} />;
}

/** Chybová nebo vysvětlující věta pod řádkem uvnitř seznamu. */
export function ActionNote({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "danger" }) {
  return (
    <p className={cn("px-4 py-3 text-base", tone === "danger" ? "text-danger" : "text-ink-2")} role={tone === "danger" ? "alert" : undefined}>
      {children}
    </p>
  );
}
