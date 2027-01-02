"use client";

/**
 * Modulový store minutek. Žádný React context/provider (kritika 2b/1) —
 * stav žije v tomto modulu + localStorage, komponenty se napojí přes
 * useSyncExternalStore (useTimers()).
 */

const STORAGE_KEY = "recepty_timers";
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // záznamy starší než 24 h se zahodí
const TITLE_PREFIX = "Hotovo · ";
const BEEP_COUNT = 3;
const BEEP_GAP_MS = 350;

export interface TimerRecord {
  id: string;
  recipeId: number;
  /** Popisek pro UI, např. název kroku zkráceně nebo "Minutka 10 min". */
  label: string;
  /** Čas doběhnutí v ms od epochy. Zdroj pravdy pro odpočet (ne tikání). */
  endsAt: number;
  /** Zbývající ms v okamžiku pauzy; když je nastaveno, minutka je pozastavená. */
  pausedRemaining: number | null;
  /** Minutka doběhla a čeká na potvrzení uživatelem. */
  doneAck: boolean;
  createdAt: number;
  /**
   * Nepovinný klíč zdroje (např. "step-2-0"), aby tlačítko u konkrétního
   * kroku postupu poznalo "svou" běžící minutku a ukázalo zbývající čas.
   */
  sourceKey?: string;
}

/** Timer displayed beside a recipe step, excluding completed timers awaiting acknowledgement. */
export function findStepTimer(timers: TimerRecord[], sourceKey: string): TimerRecord | undefined {
  return timers.find((timer) => timer.sourceKey === sourceKey && !timer.doneAck);
}

type Listener = () => void;

let timers: TimerRecord[] = [];
const listeners = new Set<Listener>();
let tickHandle: ReturnType<typeof setInterval> | null = null;
let hydrated = false;
let originalTitle: string | null = null;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function genId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadFromStorage(): TimerRecord[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (t): t is TimerRecord =>
        t &&
        typeof t.id === "string" &&
        typeof t.endsAt === "number" &&
        typeof t.createdAt === "number" &&
        now - t.createdAt < MAX_AGE_MS
    );
  } catch {
    return [];
  }
}

function persist() {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(timers));
  } catch {
    // ignore (soukromý režim, plné úložiště…)
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function hasRunning(): boolean {
  return timers.some((t) => t.pausedRemaining === null && !t.doneAck);
}

function hasUnacked(): boolean {
  return timers.some((t) => t.doneAck);
}

function ensureHydrated() {
  if (hydrated || !isBrowser()) return;
  hydrated = true;
  timers = loadFromStorage();
  // Na pozadí (zamčený displej, jiná appka) prohlížeč časovač zpomalí nebo zastaví: po návratu hned zkontrolovat.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      if (audioCtx?.state === "suspended") audioCtx.resume().catch(() => {});
      checkDue();
      ensureTicking();
    }
  });
}

// Zvuk (zpětná vazba z iPadu 21. 12.: „co se stane, až to dojede?“). iOS Safari pustí Web Audio jen z kontextu,
// který vznikl nebo se odemkl při dotyku uživatele; kontext vytvořený až při doběhnutí zůstane potichu. Proto se
// jeden společný kontext odemkne při spuštění minutky (startTimer/resumeTimer = klepnutí) a při doběhnutí se jen
// použije. `navigator.audioSession.type = "playback"` (Safari 16.4+) pustí tón i s přepínačem ticha.
// Tón se opakuje, dokud minutku nepotvrdíte (nejdéle REPEAT_MAX_MS). Vibrace iOS neumí (jen Android).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let audioCtx: any = null;
let repeatHandle: ReturnType<typeof setInterval> | null = null;
let repeatStartedAt = 0;
const REPEAT_EVERY_MS = 4000;
const REPEAT_MAX_MS = 2 * 60 * 1000;

let zvukZapnuty = true;

export function nastavZvukMinutky(zapnuto: boolean) {
  zvukZapnuty = zapnuto;
}

function getAudioCtx() {
  if (!zvukZapnuty || !isBrowser()) return null;
  try {
    if (!audioCtx) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const AudioCtx: any = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const session = (navigator as any).audioSession;
      if (session && "type" in session) session.type = "playback";
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

/** Volat z klepnutí uživatele: odemkne zvuk pro pozdější tón (tichý krátký buffer). */
export function unlockAudio() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore
  }
}

function beepOnce() {
  const ctx = getAudioCtx();
  if (ctx) {
    try {
      for (let i = 0; i < BEEP_COUNT; i++) {
        const startAt = ctx.currentTime + 0.05 + (i * BEEP_GAP_MS) / 1000;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 880;
        osc.type = "sine";
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.5, startAt + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.25);
      }
    } catch {
      // ignore (Audio API nedostupné nebo blokované)
    }
  }
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([200, 100, 200, 100, 200]);
    }
  } catch {
    // ignore
  }
}

// Tón hned a pak každé 4 s, dokud je nějaká minutka doběhlá a nepotvrzená.
function playBeep() {
  if (!isBrowser()) return;
  beepOnce();
  if (repeatHandle) return;
  repeatStartedAt = Date.now();
  repeatHandle = setInterval(() => {
    if (!hasUnacked() || Date.now() - repeatStartedAt > REPEAT_MAX_MS) {
      stopRepeat();
      return;
    }
    beepOnce();
  }, REPEAT_EVERY_MS);
}

function stopRepeat() {
  if (repeatHandle) clearInterval(repeatHandle);
  repeatHandle = null;
}

function updateDocumentTitle() {
  if (!isBrowser()) return;
  if (originalTitle === null) originalTitle = document.title.replace(TITLE_PREFIX, "");
  if (hasUnacked()) {
    const base = document.title.startsWith(TITLE_PREFIX)
      ? document.title.slice(TITLE_PREFIX.length)
      : document.title;
    document.title = `${TITLE_PREFIX}${base}`;
  } else if (document.title.startsWith(TITLE_PREFIX)) {
    document.title = document.title.slice(TITLE_PREFIX.length);
  }
}

// Zkontroluje doběhnuté minutky, nastaví doneAck a zahraje tón jednou
// společně pro všechny, co doběhly v tomto tiku.
function checkDue() {
  const now = Date.now();
  let anyNewlyDone = false;
  timers = timers.map((t) => {
    if (t.pausedRemaining === null && !t.doneAck && t.endsAt <= now) {
      anyNewlyDone = true;
      return { ...t, doneAck: true };
    }
    return t;
  });
  if (anyNewlyDone) {
    persist();
    playBeep();
    updateDocumentTitle();
    emit();
  }
}

function ensureTicking() {
  if (!isBrowser()) return;
  const shouldTick = hasRunning();
  if (shouldTick && !tickHandle) {
    tickHandle = setInterval(() => {
      checkDue();
      // Nová reference pole i když se obsah nezměnil, jinak
      // useSyncExternalStore odpočet mm:ss nepřekreslí každou sekundu.
      timers = [...timers];
      emit();
      ensureTicking();
    }, 1000);
  } else if (!shouldTick && tickHandle) {
    clearInterval(tickHandle);
    tickHandle = null;
  }
}

function setTimers(next: TimerRecord[]) {
  timers = next;
  if (!hasUnacked()) stopRepeat();
  persist();
  checkDue();
  updateDocumentTitle();
  ensureTicking();
  emit();
}

export function subscribe(listener: Listener): () => void {
  ensureHydrated();
  listeners.add(listener);
  ensureTicking();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && tickHandle) {
      clearInterval(tickHandle);
      tickHandle = null;
    }
  };
}

export function getSnapshot(): TimerRecord[] {
  ensureHydrated();
  return timers;
}

/** SSR snapshot = prázdné pole, žádné hydration chyby. Vždy stejné pole: nové pole při každém
 * volání React hlásí jako „getServerSnapshot should be cached“ (hrozí nekonečná smyčka). */
const SERVER_SNAPSHOT: TimerRecord[] = [];
export function getServerSnapshot(): TimerRecord[] {
  return SERVER_SNAPSHOT;
}

export function startTimer(
  recipeId: number,
  label: string,
  seconds: number,
  sourceKey?: string
): string {
  ensureHydrated();
  unlockAudio();
  const id = genId();
  const now = Date.now();
  const record: TimerRecord = {
    id,
    recipeId,
    label,
    endsAt: now + seconds * 1000,
    pausedRemaining: null,
    doneAck: false,
    createdAt: now,
    sourceKey,
  };
  setTimers([...timers, record]);
  return id;
}

export function pauseTimer(id: string) {
  ensureHydrated();
  const now = Date.now();
  setTimers(
    timers.map((t) =>
      t.id === id && t.pausedRemaining === null && !t.doneAck
        ? { ...t, pausedRemaining: Math.max(0, t.endsAt - now) }
        : t
    )
  );
}

export function resumeTimer(id: string) {
  ensureHydrated();
  unlockAudio();
  const now = Date.now();
  setTimers(
    timers.map((t) =>
      t.id === id && t.pausedRemaining !== null
        ? { ...t, endsAt: now + t.pausedRemaining, pausedRemaining: null }
        : t
    )
  );
}

export function cancelTimer(id: string) {
  ensureHydrated();
  setTimers(timers.filter((t) => t.id !== id));
}

/** Potvrzení doběhnuté minutky uživatelem ("Hotovo, zastavit"). Zruší ji. */
export function ackTimer(id: string) {
  ensureHydrated();
  setTimers(timers.filter((t) => t.id !== id));
}

export function getRemainingMs(timer: TimerRecord, now: number = Date.now()): number {
  if (timer.doneAck) return 0;
  if (timer.pausedRemaining !== null) return timer.pausedRemaining;
  return Math.max(0, timer.endsAt - now);
}

export function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// --- React hook ---------------------------------------------------------

import { useSyncExternalStore } from "react";

export function useTimers(): TimerRecord[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useTimersForRecipe(recipeId: number): TimerRecord[] {
  const all = useTimers();
  return all.filter((t) => t.recipeId === recipeId);
}
