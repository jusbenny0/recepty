"use client";

// Postup po krocích ve formuláři (issue 3): kroky se přidávají, mažou a přesouvají, u každého jde
// ťuknutím upravit, které suroviny k němu patří, a pod postupem je vidět, co po úpravě surovin nesedí.
// Ukládá se stejný text postupu jako dřív; neupravený postup se posílá přesně tak, jak přišel.
import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Ingredient } from "@/db/schema";
import { jeNadpis, nazevNadpisu, parseIngredientsText } from "@/lib/ingredients";
import {
  oddelovacVlozeneho, rozdelHodnotu, rozdelPostup, slozPostup, textKrokuEditoru, type KrokTextu, type Oddelovac,
} from "@/lib/steps";
import {
  nastavVazbu, nesoulady, premapujVazby, surovinyProKroky, vypisSurovin, ztraceneOdkazy,
  type Nesoulad, type VazbaKroku, type VazbyKroku,
} from "@/lib/vazby-kroku";
import { cn } from "@/lib/utils";

type Volba = Pick<VazbaKroku, "add" | "remove">;
/** `ztraceno` = ručně vybrané suroviny, které po úpravě surovin nejde určit */
type Krok = KrokTextu & { id: string; volba?: Volba; ztraceno?: string[] };

interface Stav {
  kroky: Krok[];
  oddelovac: Oddelovac;
  /** suroviny, na které se odkazují volby v krocích (přejmenování se dopočítá proti nim) */
  kotva: Ingredient[];
  upraveno: boolean;
}

/** Text kroku, podle kterého se volba uloží a kterou detail najde. */
const klic = (k: KrokTextu) => textKrokuEditoru(k).replace(/\s+/g, " ").trim();

let posledniId = 0;
const novyKrok = (k: Partial<Krok> = {}): Krok => ({ prefix: "", text: "", ...k, id: `krok-${++posledniId}` });

function pocatecniStav(instructions: string, ingredients: Ingredient[], vazby: VazbyKroku | null): Stav {
  const { kroky, oddelovac } = rozdelPostup(instructions);
  const videno = new Map<string, number>();
  const sVolbou = kroky.map((k) => {
    const text = klic(k);
    const nth = videno.get(text) ?? 0;
    videno.set(text, nth + 1);
    const v = vazby?.steps.find((s) => s.step.replace(/\s+/g, " ").trim() === text && (s.nth ?? 0) === nth);
    return novyKrok({ ...k, ...(v && { volba: { add: v.add, remove: v.remove } }) });
  });
  return { kroky: sVolbou.length ? sVolbou : [novyKrok()], oddelovac, kotva: ingredients, upraveno: false };
}

/** Volby všech kroků přepsané na současné suroviny (klíčem je id kroku). */
function volbyProSuroviny(stav: Stav, suroviny: Ingredient[]): Map<string, Volba> {
  const vazby: VazbyKroku = {
    version: 1,
    steps: stav.kroky.flatMap((k) => (k.volba ? [{ step: k.id, ...k.volba }] : [])),
  };
  return new Map(premapujVazby(vazby, stav.kotva, suroviny)?.steps.map((v) => [v.step, v]) ?? []);
}

/** Vazby ve tvaru pro server: krok se pozná podle textu a kolikátý stejný je. */
function vazbyKUlozeni(kroky: Krok[], volby: Map<string, Volba>): VazbyKroku | null {
  const videno = new Map<string, number>();
  const steps = kroky.filter(klic).flatMap((k) => {
    const step = klic(k);
    const nth = videno.get(step) ?? 0;
    videno.set(step, nth + 1);
    const v = volby.get(k.id);
    return v ? [{ step, ...(nth && { nth }), add: v.add, remove: v.remove }] : [];
  });
  return steps.length ? { version: 1, steps } : null;
}

export function usePostup(
  initial: { instructions: string; ingredients: Ingredient[]; step_ingredients?: VazbyKroku | null },
  ingredientsText: string,
) {
  const [puvodni] = useState(initial);
  const [stav, setStav] = useState<Stav>(() =>
    pocatecniStav(puvodni.instructions, puvodni.ingredients, puvodni.step_ingredients ?? null));
  const suroviny = useMemo(() => parseIngredientsText(ingredientsText), [ingredientsText]);
  const volby = useMemo(() => volbyProSuroviny(stav, suroviny), [stav, suroviny]);
  // „beze změny“ i po úpravě a návratu zpět; jen přeformátovaný text se neukládá
  const zmeneno = useMemo(() => {
    if (!stav.upraveno) return false;
    const pred = rozdelPostup(puvodni.instructions);
    return slozPostup(stav.kroky, stav.oddelovac) !== slozPostup(pred.kroky, pred.oddelovac);
  }, [stav, puvodni]);
  const instructions = zmeneno ? slozPostup(stav.kroky, stav.oddelovac) : puvodni.instructions;
  const vazby = vazbyKUlozeni(stav.kroky, volby);
  const [puvodniVazby] = useState(() => JSON.stringify(vazby));
  const vazbyZmeneny = JSON.stringify(vazby) !== puvodniVazby;
  return { stav, setStav, suroviny, volby, instructions, zmeneno, vazby, vazbyZmeneny, puvodniSuroviny: puvodni.ingredients };
}

const ikona = "h-11 min-w-11 px-2.5";

export function PostupEditor({ postup }: { postup: ReturnType<typeof usePostup> }) {
  const { stav, setStav, suroviny, volby, puvodniSuroviny } = postup;
  const { kroky } = stav;
  const [vybirany, setVybirany] = useState<string | null>(null);
  const [smazany, setSmazany] = useState<{ krok: Krok; index: number } | null>(null);
  const pole = useRef(new Map<string, HTMLTextAreaElement>());
  const zaostrit = useRef<string | null>(null);

  const uprav = (zmena: (kroky: Krok[]) => Krok[], oddelovac?: Oddelovac) =>
    setStav((s) => ({ ...s, kroky: zmena(s.kroky), oddelovac: oddelovac ?? s.oddelovac, upraveno: true }));

  const psani = (krok: Krok, value: string) => {
    // do jediného kroku jde vložit celý postup i s prázdnými řádky mezi kroky
    const vlozeny = kroky.length === 1 && /\S\s*\n\s*\S/.test(value);
    const oddelovac = vlozeny ? oddelovacVlozeneho(value) : stav.oddelovac;
    const casti = rozdelHodnotu(value, oddelovac);
    if (!casti) {
      uprav((list) => list.map((k) => (k.id === krok.id ? { ...k, text: value } : k)));
      return;
    }
    // volba i číslování zůstávají první části, která má text
    const hlavni = Math.max(0, casti.findIndex((c) => c.text));
    const nove = casti.map((c, i) =>
      i === hlavni ? { ...krok, text: c.text, prefix: c.prefix || krok.prefix } : novyKrok({ ...c, prefix: c.prefix || krok.prefix }));
    uprav((list) => list.flatMap((k) => (k.id === krok.id ? nove : [k])), oddelovac);
    zaostrit.current = nove[nove.length - 1].id;
  };

  const posun = (index: number, o: -1 | 1) => uprav((list) => {
    const next = [...list];
    [next[index], next[index + o]] = [next[index + o], next[index]];
    return next;
  });

  const smaz = (krok: Krok, index: number) => {
    setSmazany(krok.text.trim() ? { krok, index } : null);
    // fokus nesmí spadnout na začátek stránky: na „Vrátit“, u prázdného kroku na sousední
    zaostrit.current = krok.text.trim() ? "vrat" : (kroky[index + 1] ?? kroky[index - 1])?.id ?? null;
    uprav((list) => (list.length > 1 ? list.filter((k) => k.id !== krok.id) : [novyKrok({ prefix: krok.prefix })]));
  };

  const vrat = () => {
    if (!smazany) return;
    uprav((list) => {
      const next = list.filter((k) => k.text.trim() || k.volba);
      next.splice(smazany.index, 0, smazany.krok);
      return next;
    });
    zaostrit.current = smazany.krok.id;
    setSmazany(null);
  };

  const pridej = () => {
    // číslovaný postup pokračuje v číslování
    const krok = novyKrok({ prefix: kroky[kroky.length - 1]?.prefix ?? "" });
    uprav((list) => [...list, krok]);
    zaostrit.current = krok.id;
  };

  const vybraneUKroku = (krok: Krok): number[] => {
    const volba = volby.get(krok.id);
    const step = textKrokuEditoru(krok);
    return surovinyProKroky([step], suroviny, volba && { version: 1, steps: [{ ...volba, step }] })[0];
  };

  const ztracene = (k: Krok, s: Stav) => [...new Set([
    ...(k.ztraceno ?? []),
    ...(k.volba ? ztraceneOdkazy([...k.volba.add, ...k.volba.remove], s.kotva, suroviny) : []),
  ])];

  // Ruční volba: nejdřív se všechny odkazy přepíšou na současné suroviny, pak se uloží nový výběr.
  const nastav = (id: string, vybrane: number[] | null) => setStav((s) => {
    const prepsane = volbyProSuroviny(s, suroviny);
    return {
      ...s,
      kotva: suroviny,
      kroky: s.kroky.map((k) => {
        if (k.id !== id) return { ...k, volba: prepsane.get(k.id), ztraceno: ztracene(k, s) };
        const v = vybrane && nastavVazbu(null, [textKrokuEditoru(k)], 0, suroviny, vybrane)?.steps[0];
        return { ...k, volba: v ? { add: v.add, remove: v.remove } : undefined, ztraceno: undefined };
      }),
    };
  });

  const prepni = (krok: Krok, i: number) => {
    const vybrane = vybraneUKroku(krok);
    nastav(krok.id, vybrane.includes(i) ? vybrane.filter((x) => x !== i) : [...vybrane, i]);
  };

  const plne = kroky.filter(klic);
  const cislo = (i: number) => kroky.indexOf(plne[i]) + 1;
  const problemy = nesoulady(
    plne.map(textKrokuEditoru), suroviny, vazbyKUlozeni(kroky, volby), puvodniSuroviny,
  );

  const neurcene = kroky.flatMap((k, i) => ztracene(k, stav).map((nazev) => ({ cisloKroku: i + 1, nazev })));

  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {kroky.map((krok, index) => {
          const vybrane = krok.text.trim() ? vybraneUKroku(krok) : [];
          const otevreno = vybirany === krok.id;
          return (
            <li key={krok.id} className="space-y-3 rounded-sm border-[1.5px] border-line bg-paper p-3 sm:p-4" data-testid="krok">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-heading text-[17px] font-semibold text-ink">Krok {index + 1}</span>
                <div className="flex flex-wrap gap-1.5">
                  <Button type="button" variant="outline" className={ikona} disabled={index === 0}
                    onClick={() => posun(index, -1)} aria-label={`Posunout krok ${index + 1} nahoru`}>
                    <ArrowUp className="h-5 w-5" />
                  </Button>
                  <Button type="button" variant="outline" className={ikona} disabled={index === kroky.length - 1}
                    onClick={() => posun(index, 1)} aria-label={`Posunout krok ${index + 1} dolů`}>
                    <ArrowDown className="h-5 w-5" />
                  </Button>
                  <Button type="button" variant="outline" className={cn(ikona, "gap-1.5")} disabled={kroky.length === 1 && !krok.text}
                    onClick={() => smaz(krok, index)} aria-label={`Smazat krok ${index + 1}`}>
                    <Trash2 className="h-5 w-5" />
                    <span>Smazat</span>
                  </Button>
                </div>
              </div>

              <Textarea
                id={index === 0 ? "instructions" : undefined}
                ref={(el) => {
                  if (!el) {
                    pole.current.delete(krok.id);
                    return;
                  }
                  pole.current.set(krok.id, el);
                  // nově vzniklý krok dostane kurzor na začátek
                  if (zaostrit.current !== krok.id) return;
                  zaostrit.current = null;
                  el.focus();
                  el.setSelectionRange(0, 0);
                }}
                aria-label={`Text kroku ${index + 1}`}
                placeholder={index === 0 ? "Co se má udělat nejdřív?" : "Co se má udělat dál?"}
                value={krok.text}
                onChange={(e) => psani(krok, e.target.value)}
                rows={2}
                autoGrow
                className="min-h-[72px] bg-paper"
              />

              {krok.text.trim() && suroviny.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="min-w-0 flex-1 basis-52 text-base text-ink break-words [overflow-wrap:anywhere]">
                      {vybrane.length ? (
                        <><span className="font-semibold text-green">Potřebujeme:</span> <span className="nums">{vypisSurovin(suroviny, vybrane)}</span></>
                      ) : (
                        <span className="text-ink-3">U tohoto kroku nic nepřidáváme.</span>
                      )}
                    </p>
                    <button type="button" aria-expanded={otevreno} onClick={() => setVybirany(otevreno ? null : krok.id)}
                      className="inline-flex min-h-[44px] cursor-pointer items-center text-base font-semibold text-green underline underline-offset-4">
                      {otevreno ? "Hotovo" : "Upravit suroviny"}
                    </button>
                  </div>

                  {otevreno && (
                    <div className="space-y-2 rounded-sm bg-wash p-3">
                      <p className="text-base text-ink-2">Ťukněte na surovinu, která patří k tomuto kroku. Ťuknutím ji zase odeberete.</p>
                      <div className="flex flex-wrap gap-2">
                        {suroviny.map((s, i) => jeNadpis(s) ? (
                          <p key={i} className="w-full text-base font-semibold text-ink-2">{nazevNadpisu(s)}</p>
                        ) : (
                          <button key={i} type="button" aria-pressed={vybrane.includes(i)} onClick={() => prepni(krok, i)}
                            className={cn(
                              "inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-2 rounded-sm border-[1.5px] px-3 py-1.5 text-left text-base",
                              vybrane.includes(i) ? "border-green bg-green font-semibold text-white" : "border-line bg-paper text-ink",
                            )}>
                            {vybrane.includes(i) ? <Check className="h-4 w-4 shrink-0" /> : <Plus className="h-4 w-4 shrink-0 text-ink-3" />}
                            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{vypisSurovin(suroviny, [i])}</span>
                          </button>
                        ))}
                      </div>
                      {krok.volba && (
                        <button type="button" onClick={() => nastav(krok.id, null)}
                          className="inline-flex min-h-[44px] cursor-pointer items-center text-base font-semibold text-ink-2 underline underline-offset-4">
                          Vrátit automatický výběr
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {smazany && (
        <div className="flex flex-wrap items-center gap-3" role="status">
          <span className="text-base text-ink-2">Krok smazán.</span>
          <Button type="button" variant="outline" className="h-11" onClick={vrat}
            ref={(el: HTMLButtonElement | null) => {
              if (!el || zaostrit.current !== "vrat") return;
              zaostrit.current = null;
              el.focus();
            }}>
            Vrátit
          </Button>
        </div>
      )}

      <Button type="button" variant="outline" className="h-12 w-full gap-2" onClick={pridej}>
        <Plus className="h-5 w-5" />
        Přidat krok
      </Button>

      {problemy.length + neurcene.length > 0 && (
        <div className="space-y-3 rounded-sm border-[1.5px] border-line bg-paper p-4" data-testid="nesoulady">
          <h3 className="font-heading text-[17px] font-semibold text-ink">Zkontrolujte prosím</h3>
          <ul className="space-y-3">
            {neurcene.map((p) => (
              <li key={`${p.cisloKroku}-${p.nazev}`} className="border-t border-rule pt-3 text-base text-ink break-words [overflow-wrap:anywhere] first:border-0 first:pt-0">
                U kroku {p.cisloKroku} byla ručně upravená surovina <strong>{p.nazev}</strong>. Po změně surovin ji nejde
                určit, zkontrolujte prosím suroviny u tohoto kroku.
              </li>
            ))}
            {problemy.map((p: Nesoulad, i) => (
              <li key={i} className="space-y-2 border-t border-rule pt-3 text-base text-ink break-words [overflow-wrap:anywhere] first:border-0 first:pt-0">
                {p.typ === "nepouzita" ? (
                  <>
                    <p><strong>{vypisSurovin(suroviny, [p.surovina])}</strong> není u žádného kroku.</p>
                    <select
                      value=""
                      aria-label={`Přidat ${suroviny[p.surovina].name} ke kroku`}
                      onChange={(e) => {
                        const krok = kroky.find((k) => k.id === e.target.value);
                        if (krok) prepni(krok, p.surovina);
                      }}
                      className="min-h-[44px] w-full max-w-md cursor-pointer rounded-sm border-[1.5px] border-green bg-paper px-3 text-base font-semibold text-green"
                    >
                      <option value="">Přidat ke kroku…</option>
                      {plne.map((k, n) => (
                        <option key={k.id} value={k.id}>{`Krok ${cislo(n)}: ${k.text.slice(0, 50)}`}</option>
                      ))}
                    </select>
                  </>
                ) : p.typ === "odebrana" ? (
                  <p>Krok {cislo(p.krok)} zmiňuje <strong>{p.nazev}</strong>, ale v surovinách už není.</p>
                ) : (
                  <p>V kroku {cislo(p.krok)} píšete <strong>{p.veVete}</strong>, v surovinách je <strong>{p.vSurovinach}</strong>.</p>
                )}
              </li>
            ))}
          </ul>
          <p className="text-base text-ink-3">Recept můžete uložit i tak.</p>
        </div>
      )}
    </div>
  );
}
