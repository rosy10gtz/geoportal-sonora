CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS schema_migraciones (
  nombre text PRIMARY KEY,
  aplicada_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS municipios (
  id serial PRIMARY KEY,
  cvegeo text NOT NULL UNIQUE,
  cve_ent text NOT NULL,
  cve_mun text NOT NULL,
  nom_mun text NOT NULL,
  pobtot integer,
  vivpar_hab integer,
  vph_autom integer,
  vph_inter integer,
  graproes numeric(5,2),
  pct_autom numeric(5,2),
  pct_inter numeric(5,2),
  geom geometry(MultiPolygon, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS municipios_geom_gix ON municipios USING GIST (geom);
CREATE INDEX IF NOT EXISTS municipios_cve_mun_idx ON municipios (cve_mun);

INSERT INTO schema_migraciones (nombre) VALUES ('001_init.sql')
ON CONFLICT (nombre) DO NOTHING;
