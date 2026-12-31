import type { Obdobi } from "@/lib/platby";

export const cena = (kc: number, obdobi: Obdobi) =>
  obdobi === "zdarma" ? "Zdarma"
    : `${kc.toLocaleString("cs-CZ")} Kč ${obdobi === "mesic" ? "měsíčně" : obdobi === "rok" ? "ročně" : "jednorázově"}`;

export const den = (d: Date | string) =>
  new Date(d).toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "long", year: "numeric" });

export function ZkusebniRezim({ zkusebni }: { zkusebni: boolean }) {
  if (!zkusebni) return null;
  return <p role="note" className="rounded-sm border-[1.5px] border-line bg-wash p-3 font-semibold">
    Zkušební režim: platby nejsou skutečné a nic se nestrhává.
  </p>;
}
