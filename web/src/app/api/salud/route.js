import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const pool = getPool();
    const { rows } = await pool.query("SELECT COUNT(*)::int AS municipios FROM municipios;");
    return NextResponse.json({ estado: "ok", municipios: rows[0].municipios });
  } catch (err) {
    console.error("API salud error:", err);
    return NextResponse.json({ estado: "error" }, { status: 500 });
  }
}
