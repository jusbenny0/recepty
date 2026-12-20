/**
 * GET/HEAD /api/health: kontrola dostupnosti pro recepty-kontrola (Hermes) a UptimeRobot.
 * Bez přihlášení (výjimka v src/proxy.ts), bez citlivých údajů, bez cache.
 * 200 { ok: true, db: true, verze } když odpoví DB (SELECT 1 do 2 s), jinak 503 { ok: false, db: false, verze }.
 */
import { NextResponse } from "next/server";
import { pool } from "@/db";
import { verzeBuildu, zjistiZdravi } from "@/lib/health";

export const dynamic = "force-dynamic";

const HLAVICKY = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex" };

async function stav() {
  return zjistiZdravi(() => pool.query("SELECT 1"), verzeBuildu());
}

export async function GET() {
  const { status, body } = await stav();
  return NextResponse.json(body, { status, headers: HLAVICKY });
}

export async function HEAD() {
  const { status } = await stav();
  return new NextResponse(null, { status, headers: HLAVICKY });
}
