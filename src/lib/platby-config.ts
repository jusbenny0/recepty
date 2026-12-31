/**
 * Kdy jsou placené přístupy zapnuté. Bez klíčů v prostředí je vše vypnuté.
 * Ostrý klíč platí jen se zvlášť zapnutou proměnnou PLATBY=ostre.
 */
export type RezimPlateb = "zkusebni" | "ostre";

export function platbyRezim(): RezimPlateb | null {
  const klic = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (!klic || !process.env.STRIPE_WEBHOOK_SECRET?.trim()) return null;
  if (/^(sk|rk)_test_/.test(klic)) return "zkusebni";
  if (/^(sk|rk)_live_/.test(klic)) return process.env.PLATBY === "ostre" ? "ostre" : null;
  return null;
}
