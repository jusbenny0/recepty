"use client";

/**
 * „Nákupní seznam“ v akcích detailu (Adam 19. 12., jako v appce): dialog se surovinami
 * přepočtenými na zvolené porce, u každé zaškrtávátko „Mám doma“. Dole „Sdílet seznam“
 * (Web Share API, jinak zkopírovat do schránky) a „Vytisknout seznam“ (vlastní tiskový list,
 * list receptu se při tom schová přes html[data-print="nakup"], styly v globals.css).
 * „Mám doma“ se pamatuje u receptu v localStorage jako názvy surovin a porovnává přes klíče
 * (src/lib/nakup.ts), takže přežije přepočet porcí i variaci se stejnou surovinou.
 */
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Printer, Share2, ShoppingBasket, X } from "lucide-react";
import type { Ingredient } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { ActionRow } from "@/components/ui/action-list";
import { ingredientLine, nakupNadpis, nakupPolozky, nakupText, poSkupinach, prepniDoma, type NakupPolozka } from "@/lib/nakup";
import { servingsText } from "@/lib/cooking-text";
import { cn } from "@/lib/utils";

function nactiDoma(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function ShoppingListButton({
  recipeId,
  title,
  ingredients,
  baseServings,
  servings,
}: {
  recipeId: number;
  /** název receptu (s variací) */
  title: string;
  /** suroviny receptu (s variací), nepřepočtené */
  ingredients: Ingredient[];
  baseServings: number;
  servings: number;
}) {
  const storageKey = `recepty_nakup_${recipeId}_doma`;
  const [open, setOpen] = useState(false);
  const [doma, setDoma] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = openerRef.current;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key !== "Tab") return;

      const focusables = dialog.querySelectorAll<HTMLElement>("button:enabled, input:enabled");
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active) || active === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [open]);

  const recept = { title, ingredients, baseServings };
  const polozky = nakupPolozky(recept, servings, doma);
  const koupit = polozky.filter((p) => !p.doma);
  const mam = polozky.filter((p) => p.doma);

  const otevrit = () => {
    setDoma(nactiDoma(storageKey));
    setCopied(false);
    setError(null);
    setOpen(true);
  };

  const prepnout = (name: string) => {
    setDoma((prev) => {
      const next = prepniDoma(name, prev);
      try {
        if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
        else localStorage.removeItem(storageKey);
      } catch {
        // ignore (privátní režim / plný storage)
      }
      return next;
    });
    setCopied(false);
  };

  const sdilet = async () => {
    setError(null);
    const text = nakupText(recept, servings, doma);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `Nákup: ${title}`, text });
        return;
      } catch (err) {
        // Zavřené sdílení není chyba; jiná chyba (třeba zakázané sdílení) → schránka.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Seznam se nepodařilo zkopírovat. Zkuste ho vytisknout, nebo opište ze seznamu.");
    }
  };

  const vytisknout = () => {
    const root = document.documentElement;
    const uklid = () => {
      delete root.dataset.print;
      window.removeEventListener("afterprint", uklid);
    };
    root.dataset.print = "nakup";
    window.addEventListener("afterprint", uklid);
    window.print();
  };

  return (
    <>
      <ActionRow ref={openerRef} onClick={otevrit} aria-haspopup="dialog">
        <ShoppingBasket />
        <span>Nákupní seznam</span>
      </ActionRow>

      {open && (
        <div
          className="sheet-scrim fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-inset-safe pt-safe sm:items-center sm:p-safe-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="nakup-title"
            aria-describedby="nakup-popis"
            className="sheet flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-sm bg-paper sm:max-h-[min(760px,calc(100dvh-2rem))] sm:rounded-sm"
          >
            <div className="flex items-start justify-between gap-4 border-b border-rule px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
              <div className="min-w-0">
                <h3 id="nakup-title" className="font-heading text-[22px] font-semibold text-ink">
                  Nákupní seznam
                </h3>
                <p id="nakup-popis" className="mt-1 text-base text-ink-2 break-words [overflow-wrap:anywhere]">
                  {title} · {servingsText(servings)}. Co máte doma, zaškrtněte: při sdílení a tisku půjde zvlášť na konec.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
                aria-label="Zavřít"
                autoFocus
                className="-mr-2 -mt-1 shrink-0 text-ink-2"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 sm:px-7">
              {polozky.length === 0 ? (
                <p className="py-3 text-base text-ink-2">Recept nemá žádné suroviny.</p>
              ) : (
                <ul className="grid grid-cols-[auto_1fr_auto] rounded-sm border border-rule bg-wash">
                  {poSkupinach(polozky).map((sk) => (
                    <React.Fragment key={`sk-${sk.polozky[0].index}`}>
                      {/* skupina receptu (Těsto, Krém…), Adam 21. 12.: nákup rozdělený po skupinách */}
                      {sk.skupina && (
                        <li className="col-span-3 border-b-2 border-ink bg-paper px-3.5 pb-1.5 pt-4 font-heading text-[19px] font-semibold text-ink sm:px-4">
                          {sk.skupina}
                        </li>
                      )}
                      {sk.polozky.map((p) => (
                        <NakupRadek key={p.index} polozka={p} onToggle={() => prepnout(p.name)} />
                      ))}
                    </React.Fragment>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-3 border-t border-rule px-5 pt-4 pb-[calc(1rem+var(--safe-bottom))] sm:px-7 sm:pb-6">
              <p className="nums text-base text-ink-2" aria-live="polite">
                {mam.length === 0
                  ? `Koupit ${koupit.length} ${koupit.length === 1 ? "surovinu" : koupit.length >= 2 && koupit.length <= 4 ? "suroviny" : "surovin"}`
                  : `Koupit ${koupit.length}, doma ${mam.length}`}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="button" onClick={sdilet} className="flex-1 gap-2" disabled={polozky.length === 0}>
                  {copied ? <Check className="stroke-[2.5]" /> : <Share2 />}
                  <span>{copied ? "Zkopírováno" : "Sdílet seznam"}</span>
                </Button>
                <Button type="button" variant="outline" onClick={vytisknout} className="flex-1 gap-2" disabled={polozky.length === 0}>
                  <Printer />
                  <span>Vytisknout seznam</span>
                </Button>
              </div>
              <p className="sr-only" aria-live="polite">{copied ? "Seznam je zkopírovaný do schránky" : ""}</p>
              {error && (
                <p className="text-base text-danger" role="alert">
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {open &&
        createPortal(
          <ShoppingPrintSheet nadpis={nakupNadpis(title, servings)} koupit={koupit} mam={mam} />,
          document.body
        )}
    </>
  );
}

function NakupRadek({ polozka, onToggle }: { polozka: NakupPolozka; onToggle: () => void }) {
  const quantity = [polozka.scaled.amount, polozka.scaled.unit].filter(Boolean).join(" ");
  const id = `nakup-doma-${polozka.index}`;
  return (
    <li className="col-span-3 grid grid-cols-subgrid border-b border-rule last:border-0">
      <label htmlFor={id} className="col-span-3 grid min-h-[56px] cursor-pointer grid-cols-subgrid items-center gap-x-3 px-3.5 py-2.5 select-none sm:px-4">
        <span className={cn("nums text-base font-semibold", polozka.doma ? "text-ink-3" : "text-ink")}>
          {quantity}
        </span>
        <span
          className={cn(
            "min-w-0 text-base break-words [overflow-wrap:anywhere] sm:text-[17px]",
            polozka.doma ? "text-ink-3" : "text-ink"
          )}
        >
          {polozka.scaled.name}
        </span>
        <input
          id={id}
          type="checkbox"
          checked={polozka.doma}
          onChange={onToggle}
          aria-label={`Mám doma: ${polozka.scaled.name}`}
          className="peer sr-only"
        />
        <span className="flex items-center gap-2 rounded-sm text-sm font-semibold text-ink-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-leaf">
          <span>Mám doma</span>
          <span
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-sm border-[1.5px] transition-colors",
              polozka.doma ? "border-green bg-green text-white" : "border-line bg-paper"
            )}
            aria-hidden="true"
          >
            {polozka.doma && <Check className="h-3.5 w-3.5 stroke-[3]" />}
          </span>
        </span>
      </label>
    </li>
  );
}

/** Tiskový list nákupu: na obrazovce skrytý, při tisku seznamu jediný viditelný. */
function ShoppingPrintSheet({ nadpis, koupit, mam }: { nadpis: string; koupit: NakupPolozka[]; mam: NakupPolozka[] }) {
  return (
    <article className="print-sheet print-sheet--nakup" aria-hidden="true">
      <h1 className="print-sheet__title">{nadpis}</h1>
      {poSkupinach(koupit).map((sk) => (
        <React.Fragment key={`sk-${sk.polozky[0].index}`}>
          {sk.skupina && <h2 className="print-sheet__h2">{sk.skupina}</h2>}
          <ul className="print-sheet__nakup">
            {sk.polozky.map((p) => (
              <li key={p.index}>{ingredientLine(p.scaled)}</li>
            ))}
          </ul>
        </React.Fragment>
      ))}
      {mam.length > 0 && (
        <>
          <h2 className="print-sheet__h2">Mám doma</h2>
          <ul className="print-sheet__ingredients">
            {mam.map((p) => (
              <li key={p.index}>{ingredientLine(p.scaled)}</li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
