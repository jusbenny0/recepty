"use client";

import Link from "next/link";
import { Pause, Play, X, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useTimers,
  useTimersForRecipe,
  pauseTimer,
  resumeTimer,
  cancelTimer,
  ackTimer,
  getRemainingMs,
  formatRemaining,
  type TimerRecord,
} from "@/lib/timers-store";

interface TimerBarProps {
  /** Omezí minutky na jeden recept. Bez něj se zobrazí všechny (globálně). */
  recipeId?: number;
  /**
   * Kompaktní režim pro seznam receptů: jen malá pilulka "Minutka 3:12"
   * jako odkaz zpět na recept. Vrací null, když recept žádnou minutku nemá.
   */
  compact?: boolean;
  className?: string;
}

// Popisek minutky je ve tvaru "Krok 3 · 20 minut" nebo "Minutka 10 min" —
// pro zobrazení v úzké pilulce vezmeme jen první část.
function shortenLabel(label: string): string {
  const [first] = label.split(" · ");
  return first.length > 18 ? `${first.slice(0, 17)}…` : first;
}

export function TimerBar({ recipeId, compact = false, className }: TimerBarProps) {
  const forRecipe = useTimersForRecipe(recipeId ?? -1);
  const all = useTimers();
  const timers = recipeId !== undefined ? forRecipe : all;

  if (compact) {
    if (timers.length === 0) return null;
    const done = timers.find((t) => t.doneAck);
    const target =
      done ?? [...timers].sort((a, b) => getRemainingMs(a) - getRemainingMs(b))[0];
    const mmss = formatRemaining(getRemainingMs(target));
    return (
      <Link
        href={`/recepty/${target.recipeId}`}
        className={cn(
          "nums inline-flex h-11 shrink-0 items-center gap-2 rounded-sm px-4 text-base font-semibold transition-colors",
          done ? "animate-pulse border-[1.5px] border-heart bg-heart text-white" : "border-[1.5px] border-line bg-wash text-green hover:bg-rule-strong",
          className
        )}
      >
        <Timer className="h-4 w-4 shrink-0" />
        <span>{done ? "Minutka hotová" : `Minutka ${mmss}`}</span>
      </Link>
    );
  }

  if (timers.length === 0) return null;

  // Doběhlé minutky jdou první a mimo posuvný řádek jako velké tlačítko přes
  // celou šířku — jinak na úzkém mobilu zůstanou skryté za okrajem.
  const doneTimers = timers.filter((t) => t.doneAck);
  const runningTimers = timers.filter((t) => !t.doneAck);

  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      {doneTimers.map((timer) => (
        <DoneTimerButton key={timer.id} timer={timer} />
      ))}
      {runningTimers.length > 0 && (
        <div className="flex w-full gap-2 overflow-x-auto py-1">
          {runningTimers.map((timer) => (
            <TimerPill key={timer.id} timer={timer} />
          ))}
        </div>
      )}
    </div>
  );
}

// Doběhlá minutka: celé tlačítko přes celou šířku, které mokrá ruka snadno
// trefí; zastavuje tón i vibrace a minutku odebere.
function DoneTimerButton({ timer }: { timer: TimerRecord }) {
  return (
    <button
      type="button"
      onClick={() => ackTimer(timer.id)}
      className="flex h-14 w-full items-center justify-center gap-2 whitespace-nowrap rounded-sm bg-heart px-6 text-base font-semibold text-white animate-pulse"
    >
      <Timer className="h-5 w-5 shrink-0" />
      <span className="truncate">Hotovo: {shortenLabel(timer.label)}, zastavit</span>
    </button>
  );
}

function TimerPill({ timer }: { timer: TimerRecord }) {
  const remaining = getRemainingMs(timer);
  const mmss = formatRemaining(remaining);
  const isPaused = timer.pausedRemaining !== null;

  return (
    <div className="flex h-12 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border-[1.5px] border-line bg-wash pl-3 pr-0.5 text-base font-semibold text-ink">
      <span className="max-w-[7rem] truncate">{shortenLabel(timer.label)}</span>
      <span className="nums font-semibold text-green">{mmss}</span>
      <button
        type="button"
        onClick={() => (isPaused ? resumeTimer(timer.id) : pauseTimer(timer.id))}
        aria-label={isPaused ? "Pokračovat v minutce" : "Pozastavit minutku"}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-ink-2 hover:bg-rule-strong hover:text-ink"
      >
        {isPaused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
      </button>
      <button
        type="button"
        onClick={() => cancelTimer(timer.id)}
        aria-label="Zrušit minutku"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-ink-2 hover:bg-rule-strong hover:text-ink"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}
