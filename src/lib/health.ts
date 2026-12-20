/**
 * Stav aplikace pro GET /api/health (D3, docs/PRODUKCE.md kap. 8).
 * Bez autentizace, proto odpověď nesmí obsahovat nic citlivého: jen ok, db a verzi buildu, nikdy text chyby.
 * Dotaz do DB má časový limit, aby endpoint při nedostupné DB vrátil 503 a nevisel.
 */
export type StavZdravi = { ok: boolean; db: boolean; verze: string };

export const HEALTH_TIMEOUT_MS = 2000;

export async function zjistiZdravi(
  ping: () => Promise<unknown>,
  verze: string,
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): Promise<{ status: 200 | 503; body: StavZdravi }> {
  let casovac: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    casovac = setTimeout(() => reject(new Error("timeout")), timeoutMs);
  });
  let db = false;
  try {
    await Promise.race([ping(), limit]);
    db = true;
  } catch {
    db = false;
  } finally {
    clearTimeout(casovac);
  }
  return { status: db ? 200 : 503, body: { ok: db, db, verze } };
}

/** Verze buildu: git sha zapečený při buildu (next.config.ts), jinak verze z package.json. */
export function verzeBuildu(): string {
  return process.env.RECEPTY_VERZE || "neznámá";
}
