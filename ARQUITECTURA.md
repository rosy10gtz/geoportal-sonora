# ARQUITECTURA / MEMORIA DEL PROYECTO

## Objetivo
Geoportal básico interactivo (dashboard) para visualizar indicadores municipales de Sonora (Censo 2020), con mapa y panel de indicadores.

## Estado actual (avance guardado)
- **Fecha:** 2026-12-21
- **Estado:** MVP local funcionando.
- **Alcance implementado (Camino A, guía sencilla):** base PostGIS + sitio Next.js local, lectura de capa desde la base (sin exponer claves al navegador).

### Indicadores implementados (nivel municipio, 72 municipios)
1. Población total (`POBTOT`).
2. % de viviendas particulares habitadas con automóvil (`VPH_AUTOM / VIVPAR_HAB * 100`).
3. % de viviendas particulares habitadas con internet (`VPH_INTER / VIVPAR_HAB * 100`).
4. Escolaridad promedio / grado promedio de escolaridad (`GRAPROES`, años).

### Validación (solo % viviendas con automóvil)
- Formulario en el panel izquierdo (visible cuando el indicador activo es `% viviendas con automóvil`) para registrar validación por municipio.
- Campos: municipio, valor original (solo lectura), valor validado (%), estatus (`validado/observacion/pendiente/rechazado`), quién validó, observaciones.
- Se guarda en Supabase (Postgres) y se muestran los registros en la tabla "Resultados de validación" bajo el mapa.
- API: `GET/POST /api/validaciones-automovil`.

### UI actual
- Mapa a la **derecha**; panel izquierdo con selector de indicador (tema), municipio seleccionado, tarjetas resumen y tabla comparativa.
- Mapa base con selector de capas: **OpenStreetMap** (default), **Satélite (Esri World Imagery)** y **Mapa claro**.
- Coropleta por municipio según indicador seleccionado + tooltip con los 4 indicadores + leyenda.
- Clic en mapa/tabla selecciona municipio.

## Fuentes de datos (locales, no versionadas)
- `municipios_sonora.gpkg` — capa municipal de Sonora (72 polígonos), EPSG:4326. Campos: `CVEGEO`, `CVE_ENT`, `CVE_MUN`, `NOMGEO`, `geom`.
- `conjunto_de_datos_iter_26CSV20.xlsx` — INEGI Censo de Población y Vivienda 2020, ITER (resultados por localidad), Sonora. 7,500 filas × 286 columnas. Se usan totales municipales (`MUN!=000`, `LOC=0`).
- `diccionario_datos_iter_26CSV20.xlsx` — diccionario de mnemónicos (286), alineado 1:1 con el ITER.

> Nota: antes existía `RESAGEBURB_26XLSX20 2.xlsx` (AGEB/manzana urbana, sin coords); fue reemplazado por el ITER. El diccionario quedó 1:1 con el ITER.

## Modelo de datos (PostgreSQL/PostGIS)
- Extensión: `postgis` (schema `extensions`).
- Tabla de control: `schema_migraciones`.
- Tabla principal: `municipios` (1 fila por municipio, 72 filas)
  - Llave: `cvegeo` (único), también `cve_ent`, `cve_mun`.
  - Atributos: `nom_mun`, `pobtot`, `vivpar_hab`, `vph_autom`, `vph_inter`, `graproes`, `pct_autom`, `pct_inter`.
  - Geometría: `geom` `MultiPolygon, 4326` (índice GIST).
- Migración: `db/migrations/001_init.sql` (idempotente). Aplicada.
- Carga: `scripts/cargar_municipios.py` (repetible, UPSERT por `cvegeo`; recalcula %). Verificado: 72 filas, suma `POBTOT` = 2,944,840.

## Estructura del proyecto
```
Proyecto/
├── ARQUITECTURA.md          (esta memoria)
├── .gitignore
├── .env.supabase            (LOCAL, ignorado; conexión BD)
├── db/migrations/001_init.sql
├── scripts/
│   ├── requirements.txt
│   └── cargar_municipios.py
├── web/                     (Next.js + Leaflet)
│   ├── .env.local           (LOCAL, ignorado; DATABASE_URL)
│   ├── package.json
│   └── src/
│       ├── app/ (layout, page, globals.css, api/municipios/route.js)
│       ├── components/MapView.js
│       └── lib/db.js
├── municipios_sonora.gpkg    (dato fuente, local)
├── conjunto_de_datos_iter_26CSV20.xlsx
└── diccionario_datos_iter_26CSV20.xlsx
```

## Cómo ejecutar en local
1. Requisitos: Node.js/npm, Python 3. Base: Supabase Postgres con PostGIS (conexión en `.env.supabase`).
2. (Primera vez) Cargar datos:
   ```bash
   python3 -m venv .venv
   .venv/bin/pip install -r scripts/requirements.txt
   .venv/bin/python scripts/cargar_municipios.py
   ```
3. Levantar web:
   ```bash
   cd web
   npm install
   npm run dev   # http://localhost:3100
   ```
4. API de datos (GeoJSON): `GET /api/municipios` (lee PostGIS; la BD no se expone al navegador).

## Decisiones
- Camino A (sencillo): sin cuentas/permisos, lectura pública, edición de datos fuente fuera del sitio (QGIS/recarga).
- Unión por código (`CVEGEO/CVE_MUN`), no por nombre (hay diferencias de acentos).
- `*` (confidencial INEGI) se trata como nulo, nunca como 0.
- Porcentajes de vivienda sobre `VIVPAR_HAB` (viviendas particulares habitadas).
- Geometría en 4326; GeoJSON por capa (72 features, suficiente).
- Claves/conexión solo en `.env.*` locales (ignorados). El navegador nunca recibe credenciales.
- Basemaps sin clave: CARTO light, Esri World Imagery, OSM.

## Pendientes / siguientes pasos
- [ ] **Rotar credenciales** expuestas en chat (contraseña BD Supabase y token GitHub) y actualizar solo los `.env` locales.
- [ ] Eliminar/limpiar `Notas proyecto.docx` (contiene credenciales en texto plano) y archivos `~$*` antes de cualquier commit.
- [ ] Inicializar git (paso 1 guía) y primer commit sin secretos.
- [ ] Revisar/actualizar dependencias web (`npm audit`) antes de publicar (Next 15.5.14 reportó vulns).
- [ ] Decidir si la vista por defecto del mapa es satélite o mapa claro.
- [ ] (Opcional) Agregar capa de puntos de localidades (7,300 con coords del ITER).
- [ ] (Opcional) Publicación: GitHub + Vercel (guía B), variables de entorno en Vercel, ruta de salud.
- [ ] (Opcional) Más indicadores/selector múltiple, ficha municipal ampliada, exportación.

## Seguridad / notas
- NO guardar claves en código, commits ni en esta memoria. Las credenciales viven en `.env.supabase` y `web/.env.local` (gitignored).
- La contraseña de BD y un token de GitHub fueron compartidos en el chat durante la sesión: se consideran expuestos y deben rotarse.
- `.gitignore` excluye `.env*`, `capas/`, `respaldos/`, `node_modules/`, etc.
