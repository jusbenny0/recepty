/**
 * D6 (docs/PRODUKCE.md kap. 6.2): GET /api/ucet/export — „Stáhnout moje data“.
 * ZIP s data.json a fotkami, vždy jen za přihlášený účet (žádný parametr s id). Nejvýš 1× za 10 minut na účet (429).
 */
import { NO_STORE, apiError, requireApiUser, serverError } from "@/lib/appka-api";
import { LIMITY, povolit } from "@/lib/limit";
import { exportZip } from "@/lib/ucet-export";

export async function GET() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  if (!povolit(`export:${auth.user.id}`, LIMITY.exportDat)) {
    return apiError(429, "limit", "Export jde stáhnout jednou za 10 minut. Zkuste to prosím později.");
  }
  try {
    const stream = await exportZip(auth.user.id);
    const den = new Date().toISOString().slice(0, 10);
    return new Response(stream, {
      headers: {
        ...NO_STORE,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="receptar-moje-data-${den}.zip"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("GET /api/ucet/export error:", err);
    return serverError("Export se nepodařilo připravit. Zkuste to prosím znovu.");
  }
}
