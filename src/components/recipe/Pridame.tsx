import type { Ingredient } from "@/db/schema";
import { vypisSurovin } from "@/lib/vazby-kroku";
import { cn } from "@/lib/utils";

/** „Potřebujeme: 200 g mouky, 2 vejce“ pod krokem postupu (suroviny už přepočtené na porce). */
export function Pridame({ items, large = false, muted = false }: { items: Ingredient[]; large?: boolean; muted?: boolean }) {
  if (items.length === 0) return null;
  return (
    <p className={cn("leading-snug text-ink break-words [overflow-wrap:anywhere]", large ? "text-lg" : "text-base", muted && "opacity-60")}>
      <span className="font-semibold text-green">Potřebujeme:</span>{" "}
      <span className="nums">{vypisSurovin(items, items.map((_, i) => i))}</span>
    </p>
  );
}
