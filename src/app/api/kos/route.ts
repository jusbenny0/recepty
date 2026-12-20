import { NextResponse } from "next/server";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { listTrash, purgeExpiredQuietly, TRASH_DAYS } from "@/lib/trash";

export const dynamic = "force-dynamic";

/** GET /api/kos — recepty v Koši (vlastní, admin všechny); zároveň uklidí ty po TRASH_DAYS. */
export async function GET() {
  let user;
  try {
    user = (await requireAuthorizedSession()).user;
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: 401 });
  }
  try {
    await purgeExpiredQuietly();
    const items = await listTrash(user);
    return NextResponse.json({ items, trash_days: TRASH_DAYS }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("GET /api/kos error:", err);
    return NextResponse.json({ error: "Koš se nepodařilo načíst" }, { status: 500 });
  }
}
