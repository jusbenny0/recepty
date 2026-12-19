import { CookingPot } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Recept bez vlastní fotky: v ploše hrnec (jako appka, N17), ne vygenerovaný obrázek
 * s názvem, který by pod sebou zopakoval nadpis karty.
 */
export function PhotoPlaceholder({ className, iconClassName }: { className?: string; iconClassName?: string }) {
  return (
    <div className={cn("flex items-center justify-center bg-rule-strong text-ink-2", className)} aria-hidden="true">
      <CookingPot className={cn("h-10 w-10", iconClassName)} strokeWidth={1.5} />
    </div>
  );
}
