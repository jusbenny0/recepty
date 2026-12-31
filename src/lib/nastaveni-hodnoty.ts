import { platneJmeno } from "./jmeno";
import { platbyRezim } from "./platby-config";

export function zobrazovaneJmeno(raw: unknown) {
  if (!platneJmeno(raw) || !/^[\p{L}\p{M}\p{N} .'’\-]+$/u.test(raw)) return null;
  const name = raw.trim().replace(/ +/g, " ");
  return /[\p{L}\p{N}]/u.test(name) ? name : null;
}

export function zarizeni(agent: string | null) {
  const ua = agent ?? "";
  const os = /iPhone/i.test(ua) ? "iPhone" : /iPad/i.test(ua) ? "iPad"
    : /Android/i.test(ua) ? "Android" : /Windows/i.test(ua) ? "Windows"
    : /Macintosh/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
  const browser = /Edg(e|A|iOS)?\//i.test(ua) ? "Edge" : /SamsungBrowser/i.test(ua) ? "Samsung Internet"
    : /Firefox|FxiOS/i.test(ua) ? "Firefox" : /OPR\//i.test(ua) ? "Opera"
    : /Chrome|CriOS/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari"
    : /okhttp|Recept(y|ář)/i.test(ua) ? "Mobilní aplikace" : "";
  return [os, browser].filter(Boolean).join(" · ") || "Neznámé zařízení";
}

export function predplatneDostupne() {
  return platbyRezim() !== null;
}
