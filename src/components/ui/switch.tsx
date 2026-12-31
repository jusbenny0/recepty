import { cn } from "@/lib/utils";

export function Switch({ checked, label, onChange, disabled, children }: {
  checked: boolean; label: string; onChange: () => void; disabled?: boolean; children?: React.ReactNode;
}) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
    onClick={onChange} className="flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm text-ink-2 disabled:opacity-50">
    <span className={cn("flex h-6 w-11 rounded-full p-1", checked ? "justify-end bg-green" : "bg-line")}>
      <span className="size-4 rounded-full bg-wash"/>
    </span>
    {children}
  </button>;
}
