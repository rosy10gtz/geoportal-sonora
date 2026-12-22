import os
from pathlib import Path

import geopandas as gpd
import pandas as pd
import psycopg
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env.supabase")

DB = {
    "host": os.environ["DB_HOST"],
    "port": int(os.environ.get("DB_PORT", "5432")),
    "dbname": os.environ["DB_NAME"],
    "user": os.environ["DB_USER"],
    "password": os.environ["DB_PASS"],
    "sslmode": "require",
}

GPKG = ROOT / "municipios_sonora.gpkg"
XLSX = ROOT / "conjunto_de_datos_iter_26CSV20.xlsx"


def clean_num(v):
    if v is None:
        return None
    if isinstance(v, str):
        v = v.strip()
        if v in ("", "*", "N/D"):
            return None
        v = v.replace(",", "")
    try:
        if isinstance(v, float) and pd.isna(v):
            return None
        return float(v)
    except Exception:
        return None


def main():
    gdf = gpd.read_file(GPKG).to_crs(4326)
    gdf["CVE_MUN"] = gdf["CVE_MUN"].astype(str).str.zfill(3)
    gdf["CVE_ENT"] = gdf["CVE_ENT"].astype(str).str.zfill(2)
    gdf["CVEGEO"] = gdf["CVEGEO"].astype(str).str.zfill(5)

    df = pd.read_excel(XLSX, dtype={"ENTIDAD": str, "MUN": str, "LOC": str})
    df["MUN"] = df["MUN"].astype(str).str.replace(r"\.0$", "", regex=True).str.zfill(3)
    df["LOC"] = df["LOC"].astype(str).str.replace(r"\.0$", "", regex=True)
    df = df[(df["MUN"] != "000") & (df["LOC"].isin(["0", "0000"]))].copy()

    for c in ["POBTOT", "VIVPAR_HAB", "VPH_AUTOM", "VPH_INTER", "GRAPROES"]:
        df[c] = df[c].apply(clean_num)
    df["PCT_AUTOM"] = (df["VPH_AUTOM"] / df["VIVPAR_HAB"] * 100).where(df["VIVPAR_HAB"] > 0)
    df["PCT_INTER"] = (df["VPH_INTER"] / df["VIVPAR_HAB"] * 100).where(df["VIVPAR_HAB"] > 0)

    merged = gdf.merge(
        df[["MUN", "POBTOT", "VIVPAR_HAB", "VPH_AUTOM", "VPH_INTER", "GRAPROES", "PCT_AUTOM", "PCT_INTER"]],
        left_on="CVE_MUN", right_on="MUN", how="left", validate="one_to_one",
    )
    missing = merged[merged["POBTOT"].isna()]
    if len(missing):
        raise SystemExit(f"Municipios sin match: {missing[['CVE_MUN','NOMGEO']].to_dict('records')}")

    print(f"Municipios a cargar: {len(merged)}")
    print("POBTOT total:", int(merged["POBTOT"].sum()))

    with psycopg.connect(**DB) as conn:
        with conn.cursor() as cur:
            cur.execute((ROOT / "db/migrations/001_init.sql").read_text())
            for _, r in merged.iterrows():
                geom_json = gpd.GeoSeries([r.geometry], crs=4326).to_json()
                # extract single geometry from FeatureCollection
                # GeoSeries.to_json() gives a FeatureCollection; easier use __geo_interface__
                import json
                geom_json = json.dumps(r.geometry.__geo_interface__)
                cur.execute(
                    """
                    INSERT INTO municipios (
                      cvegeo, cve_ent, cve_mun, nom_mun, pobtot, vivpar_hab,
                      vph_autom, vph_inter, graproes, pct_autom, pct_inter, geom
                    ) VALUES (
                      %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,
                      ST_Multi(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(%s),4326)))
                    )
                    ON CONFLICT (cvegeo) DO UPDATE SET
                      cve_ent=EXCLUDED.cve_ent,
                      cve_mun=EXCLUDED.cve_mun,
                      nom_mun=EXCLUDED.nom_mun,
                      pobtot=EXCLUDED.pobtot,
                      vivpar_hab=EXCLUDED.vivpar_hab,
                      vph_autom=EXCLUDED.vph_autom,
                      vph_inter=EXCLUDED.vph_inter,
                      graproes=EXCLUDED.graproes,
                      pct_autom=EXCLUDED.pct_autom,
                      pct_inter=EXCLUDED.pct_inter,
                      geom=EXCLUDED.geom
                    """,
                    (
                        r["CVEGEO"], r["CVE_ENT"], r["CVE_MUN"], r["NOMGEO"],
                        None if pd.isna(r["POBTOT"]) else int(r["POBTOT"]),
                        None if pd.isna(r["VIVPAR_HAB"]) else int(r["VIVPAR_HAB"]),
                        None if pd.isna(r["VPH_AUTOM"]) else int(r["VPH_AUTOM"]),
                        None if pd.isna(r["VPH_INTER"]) else int(r["VPH_INTER"]),
                        None if pd.isna(r["GRAPROES"]) else round(float(r["GRAPROES"]), 2),
                        None if pd.isna(r["PCT_AUTOM"]) else round(float(r["PCT_AUTOM"]), 2),
                        None if pd.isna(r["PCT_INTER"]) else round(float(r["PCT_INTER"]), 2),
                        geom_json,
                    ),
                )
        conn.commit()
    print("Carga completa")


if __name__ == "__main__":
    main()
