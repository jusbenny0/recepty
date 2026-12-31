/**
 * Tiskový list receptu A4 (plán 3.8): na obrazovce skrytý, při tisku jediný viditelný.
 * Černá na bílé, bez ploch a barev; suroviny ve dvou sloupcích, kroky se nedělí mezi stránky.
 * Styly tisku jsou v globals.css (@media print, třídy .print-sheet*).
 */
import type { Ingredient } from "@/db/schema";
import { jeNadpis, nazevNadpisu } from "@/lib/ingredients";
import { formatPrepMinutes, servingsText } from "@/lib/cooking-text";

export interface RecipePrintSheetProps {
  title: string;
  servings: number;
  prepMinutes?: number | null;
  ingredients: Ingredient[];
  steps: string[];
  /** ke každému kroku výpis surovin („“ = nic) */
  stepNotes?: string[];
  /** URL malé fotky (jen recept s vlastní fotkou); null = bez fotky */
  photoUrl?: string | null;
  /** Sdílecí odkaz a jeho QR kód (SVG text); null = patička „Receptář · <host>“ */
  shareUrl?: string | null;
  qrSvg?: string | null;
  /** host webu pro patičku bez odkazu, např. recepty.bmq.cz */
  siteHost: string;
}

function ingredientLine(i: Ingredient): string {
  return [i.amount, i.unit, i.name].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
}

export function RecipePrintSheet({
  title,
  servings,
  prepMinutes,
  ingredients,
  steps,
  stepNotes = [],
  photoUrl,
  shareUrl,
  qrSvg,
  siteHost,
}: RecipePrintSheetProps) {
  const meta = [servingsText(servings), formatPrepMinutes(prepMinutes)].filter(Boolean).join(" · ");
  const shareText = shareUrl ? shareUrl.replace(/^https?:\/\//, "") : null;
  return (
    <article className="print-sheet" aria-hidden="true">
      <header className="print-sheet__head">
        <div>
          <h1 className="print-sheet__title">{title}</h1>
          <p className="print-sheet__meta">{meta}</p>
        </div>
        {photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="print-sheet__photo" src={photoUrl} alt="" />
        )}
      </header>

      <h2 className="print-sheet__h2">Suroviny</h2>
      <ul className="print-sheet__ingredients">
        {ingredients.map((i, idx) =>
          jeNadpis(i) ? (
            <li key={idx} className="print-sheet__skupina">
              {nazevNadpisu(i)}
            </li>
          ) : (
            <li key={idx}>{ingredientLine(i)}</li>
          )
        )}
      </ul>

      <h2 className="print-sheet__h2">Postup</h2>
      <ol className="print-sheet__steps">
        {steps.map((s, idx) => (
          <li key={idx}>
            {s}
            {stepNotes[idx] ? <div className="print-sheet__note">Potřebujeme: {stepNotes[idx]}</div> : null}
          </li>
        ))}
      </ol>

      <footer className="print-sheet__foot">
        {shareText ? (
          <>
            <span>Receptář · {shareText}</span>
            {qrSvg && <span className="print-sheet__qr" dangerouslySetInnerHTML={{ __html: qrSvg }} />}
          </>
        ) : (
          <span>Receptář · {siteHost}</span>
        )}
      </footer>
    </article>
  );
}
