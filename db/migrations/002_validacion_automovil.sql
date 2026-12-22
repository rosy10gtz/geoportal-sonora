CREATE TABLE IF NOT EXISTS validacion_automovil (
  id serial PRIMARY KEY,
  cvegeo text NOT NULL REFERENCES municipios(cvegeo),
  nom_mun text NOT NULL,
  pct_autom_original numeric(5,2),
  pct_autom_validado numeric(5,2),
  estatus text NOT NULL DEFAULT 'pendiente' CHECK (estatus IN ('pendiente','validado','observacion','rechazado')),
  observaciones text,
  validado_por text,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS validacion_automovil_cvegeo_idx ON validacion_automovil (cvegeo);
CREATE INDEX IF NOT EXISTS validacion_automovil_creado_idx ON validacion_automovil (creado_en DESC);

INSERT INTO schema_migraciones (nombre) VALUES ('002_validacion_automovil.sql')
ON CONFLICT (nombre) DO NOTHING;
