import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const pool = getPool();
    const { rows } = await pool.query(`
      SELECT jsonb_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE(jsonb_agg(
          jsonb_build_object(
            'type', 'Feature',
            'geometry', ST_AsGeoJSON(geom)::jsonb,
            'properties', jsonb_build_object(
              'cvegeo', cvegeo,
              'cve_mun', cve_mun,
              'nom_mun', nom_mun,
              'pobtot', pobtot,
              'vivpar_hab', vivpar_hab,
              'vph_autom', vph_autom,
              'vph_inter', vph_inter,
              'graproes', graproes,
              'pct_autom', pct_autom,
              'pct_inter', pct_inter
            )
          )
        ), '[]'::jsonb)
      ) AS geojson
      FROM municipios;
    `);
    return NextResponse.json(rows[0].geojson);
  } catch (err) {
    console.error("API municipios error:", err);
    return NextResponse.json({ error: "Error al consultar datos" }, { status: 500 });
  }
}
