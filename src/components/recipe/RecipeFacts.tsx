/**
 * Řádek faktů pod názvem receptu (vzorek appky design-mobbin, `ui/Fakta.tsx`; vzor Julienne na Mobbinu):
 * popisek nahoře, hodnota pod ním, sloupce oddělené linkou. Nahrazuje řádek „4 porce · 5 kroků · …“.
 */
export interface RecipeFact {
  label: string;
  value: string;
}

export function RecipeFacts({ items }: { items: RecipeFact[] }) {
  if (items.length === 0) return null;
  return (
    <dl className="flex border-y border-rule py-2.5">
      {items.map((f, i) => (
        <div key={f.label} className={i > 0 ? "min-w-0 flex-1 border-l border-rule pl-4 pr-3" : "min-w-0 flex-1 pr-3"}>
          <dt className="text-[15px] text-ink-3">{f.label}</dt>
          <dd className="text-base font-semibold text-ink break-words">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
