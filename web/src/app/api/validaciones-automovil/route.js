import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

const ESTATUS = new Set(["pendiente", "validado", "observacion", "rechazado"]);

function toNum(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function GET() {
  try {
    const pool = getPool();
    const { rows } = await pool.query(`
      SELECT id, cvegeo, nom_mun, pct_autom_original, pct_autom_validado,
             estatus, observaciones, validado_por, creado_en
      FROM validacion_automovil
      ORDER BY creado_en DESC, id DESC
      LIMIT 200
    `);
    return NextResponse.json({ registros: rows });
  } catch (err) {
    console.error("API validaciones GET error:", err);
    return NextResponse.json({ error: "Error al consultar validaciones" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const cvegeo = String(body.cvegeo || "").trim();
    const pctValidado = toNum(body.pct_autom_validado);
    const estatus = String(body.estatus || "pendiente").trim().toLowerCase();
    const observaciones = String(body.observaciones || "").trim() || null;
    const validadoPor = String(body.validado_por || "").trim() || null;

    if (!/^\d{5}$/.test(cvegeo)) {
      return NextResponse.json({ error: "Municipio inválido" }, { status: 400 });
    }
    if (pctValidado === null || pctValidado < 0 || pctValidado > 100) {
      return NextResponse.json({ error: "El porcentaje validado debe estar entre 0 y 100" }, { status: 400 });
    }
    if (!ESTATUS.has(estatus)) {
      return NextResponse.json({ error: "Estatus inválido" }, { status: 400 });
    }
    if (observaciones && observaciones.length > 1000) {
      return NextResponse.json({ error: "Observaciones demasiado largas" }, { status: 400 });
    }
    if (validadoPor && validadoPor.length > 120) {
      return NextResponse.json({ error: "Nombre demasiado largo" }, { status: 400 });
    }

    const pool = getPool();
    const mun = await pool.query(
      "SELECT cvegeo, nom_mun, pct_autom FROM municipios WHERE cvegeo = $1",
      [cvegeo]
    );
    if (mun.rowCount === 0) {
      return NextResponse.json({ error: "Municipio no encontrado" }, { status: 404 });
    }
    const m = mun.rows[0];

    const { rows } = await pool.query(
      `INSERT INTO validacion_automovil
        (cvegeo, nom_mun, pct_autom_original, pct_autom_validado, estatus, observaciones, validado_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, cvegeo, nom_mun, pct_autom_original, pct_autom_validado, estatus, observaciones, validado_por, creado_en`,
      [m.cvegeo, m.nom_mun, m.pct_autom, pctValidado, estatus, observaciones, validadoPor]
    );

    return NextResponse.json({ ok: true, registro: rows[0] }, { status: 201 });
  } catch (err) {
    console.error("API validaciones POST error:", err);
    return NextResponse.json({ error: "Error al guardar validación" }, { status: 500 });
  }
}
