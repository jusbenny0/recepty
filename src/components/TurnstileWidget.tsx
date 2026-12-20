"use client";

/**
 * Widget Cloudflare Turnstile (D7, docs/PRODUKCE.md kap. 5.1). Vykreslí se jen se `siteKey` (server ho čte za běhu,
 * src/lib/turnstile.ts); bez klíče komponenta nic neukáže a formulář posílá bez tokenu.
 * Skript se načte jednou (render=explicit). Token jde rodiči přes `onToken`; po odeslání ho rodič zahodí
 * změnou `resetKlic` (token platí jen jednou).
 */
import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

const SKRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let nacitani: Promise<void> | null = null;

function nactiSkript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!nacitani) {
    nacitani = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SKRIPT;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        nacitani = null;
        reject(new Error("Turnstile se nenačetl"));
      };
      document.head.appendChild(s);
    });
  }
  return nacitani;
}

export function TurnstileWidget({
  siteKey,
  onToken,
  resetKlic = 0,
}: {
  siteKey: string | null;
  onToken: (token: string | null) => void;
  resetKlic?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey || !el.current) return;
    let id: string | null = null;
    let zruseno = false;
    onTokenRef.current(null);
    nactiSkript()
      .then(() => {
        if (zruseno || !el.current || !window.turnstile) return;
        id = window.turnstile.render(el.current, {
          sitekey: siteKey,
          language: "cs",
          theme: "light",
          callback: (t: string) => onTokenRef.current(t),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => onTokenRef.current(null),
        });
      })
      .catch(() => onTokenRef.current(null));
    return () => {
      zruseno = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [siteKey, resetKlic]);

  if (!siteKey) return null;
  return <div ref={el} className="min-h-[65px]" />;
}
