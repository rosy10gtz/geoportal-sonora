"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });

const INDICATORS = {
  pobtot: {
    key: "pobtot",
    label: "Población total",
    unit: "personas",
    format: (v) => v == null ? "N/D" : Number(v).toLocaleString("es-MX"),
  },
  pct_autom: {
    key: "pct_autom",
    label: "% viviendas con automóvil",
    unit: "%",
    format: (v) => v == null ? "N/D" : Number(v).toFixed(1) + " %",
  },
  pct_inter: {
    key: "pct_inter",
    label: "% viviendas con internet",
    unit: "%",
    format: (v) => v == null ? "N/D" : Number(v).toFixed(1) + " %",
  },
  graproes: {
    key: "graproes",
    label: "Escolaridad promedio",
    unit: "años",
    format: (v) => v == null ? "N/D" : Number(v).toFixed(2) + " años",
  },
};

function indicatorValue(feature, key) {
  const v = feature?.properties?.[key];
  return v === null || v === undefined || v === "" ? null : Number(v);
}

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [indicator, setIndicator] = useState("pobtot");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    fetch("/api/municipios")
      .then((r) => {
        if (!r.ok) throw new Error("No se pudo cargar la capa");
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const features = data?.features || [];
  const meta = INDICATORS[indicator];

  const stats = useMemo(() => {
    if (!features.length) return null;
    const vals = features.map((f) => indicatorValue(f, indicator)).filter((v) => v != null && !Number.isNaN(v));
    const totalPob = features.reduce((s, f) => s + (Number(f.properties.pobtot) || 0), 0);
    const avgAutom = avg(features.map((f) => indicatorValue(f, "pct_autom")));
    const avgInter = avg(features.map((f) => indicatorValue(f, "pct_inter")));
    const avgEsc = avg(features.map((f) => indicatorValue(f, "graproes")));
    const max = features.reduce((best, f) => {
      const v = indicatorValue(f, indicator);
      if (v == null) return best;
      if (!best || v > best.v) return { v, name: f.properties.nom_mun };
      return best;
    }, null);
    return { count: features.length, totalPob, avgAutom, avgInter, avgEsc, max, min: Math.min(...vals), maxVal: Math.max(...vals) };
  }, [features, indicator]);

  const sorted = useMemo(() => {
    return [...features].sort((a, b) => {
      const va = indicatorValue(a, indicator);
      const vb = indicatorValue(b, indicator);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return vb - va;
    });
  }, [features, indicator]);

  const selectedFeature = useMemo(
    () => features.find((f) => f.properties.cvegeo === selected) || null,
    [features, selected]
  );

  if (error) return <div className="error">Error: {error}. Verifica que la base de datos esté activa y que <code>web/.env.local</code> tenga la conexión.</div>;
  if (!data) return <div className="loading">Cargando municipios de Sonora…</div>;

  return (
    <div className="page">
      <header className="header">
        <div>
          <p className="eyebrow">Geoportal · Sonora</p>
          <h1>Indicadores municipales</h1>
          <p className="subtitle">Censo de Población y Vivienda 2020 (INEGI). Explora población, vivienda y escolaridad por municipio.</p>
        </div>
      </header>

      <section className="workspace">
        <aside className="sidebar">
          <div className="panel">
            <div className="panel-header">
              <h2>Configuración del mapa</h2>
            </div>
            <div className="panel-body">
              <div className="control-group">
                <label htmlFor="indicador">Indicador (tema)</label>
                <select id="indicador" value={indicator} onChange={(e) => setIndicator(e.target.value)}>
                  {Object.values(INDICATORS).map((ind) => (
                    <option key={ind.key} value={ind.key}>{ind.label}</option>
                  ))}
                </select>
              </div>
              <p className="help">
                De entrada aparece <strong>OpenStreetMap</strong>. Usa el control de capas en el mapa
                (esquina superior derecha) para cambiar entre OpenStreetMap, <strong>satélite</strong> o <strong>mapa claro</strong>.
              </p>
              <div className="selected-box">
                <span className="selected-label">Municipio seleccionado</span>
                <span className="selected-name">{selectedFeature ? selectedFeature.properties.nom_mun : "Ninguno (haz clic en el mapa o la tabla)"}</span>
                {selectedFeature && (
                  <div className="selected-metrics">
                    <div><span>Población</span><strong>{INDICATORS.pobtot.format(selectedFeature.properties.pobtot)}</strong></div>
                    <div><span>% automóvil</span><strong>{INDICATORS.pct_autom.format(selectedFeature.properties.pct_autom)}</strong></div>
                    <div><span>% internet</span><strong>{INDICATORS.pct_inter.format(selectedFeature.properties.pct_inter)}</strong></div>
                    <div><span>Escolaridad</span><strong>{INDICATORS.graproes.format(selectedFeature.properties.graproes)}</strong></div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="cards">
            <div className="card">
              <div className="label">Municipios</div>
              <div className="value">{stats?.count ?? "—"}</div>
            </div>
            <div className="card">
              <div className="label">Población total</div>
              <div className="value">{stats ? stats.totalPob.toLocaleString("es-MX") : "—"}</div>
            </div>
            <div className="card">
              <div className="label">Prom. % internet</div>
              <div className="value">{stats ? stats.avgInter.toFixed(1) + " %" : "—"}</div>
            </div>
            <div className="card">
              <div className="label">Prom. escolaridad</div>
              <div className="value">{stats ? stats.avgEsc.toFixed(2) : "—"}</div>
            </div>
          </div>

          <div className="panel table-panel">
            <div className="panel-header">
              <h2>Municipios</h2>
              <span className="hint">Ordenado por {meta.label.toLowerCase()}</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Municipio</th>
                    <th className="num">{meta.label}</th>
                    <th className="bar-cell">Comparación</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((f, i) => {
                    const v = indicatorValue(f, indicator);
                    const maxv = stats?.maxVal || 1;
                    const pct = v == null ? 0 : (v / maxv) * 100;
                    const isSel = selected === f.properties.cvegeo;
                    return (
                      <tr key={f.properties.cvegeo} className={isSel ? "selected" : ""} onClick={() => setSelected(f.properties.cvegeo)} style={{cursor:"pointer"}}>
                        <td className="num" style={{color:"#889"}}>{i + 1}</td>
                        <td className="muni-name">{f.properties.nom_mun}</td>
                        <td className="num">{meta.format(v)}</td>
                        <td className="bar-cell">
                          <div className="bar-bg"><div className="bar-fill" style={{width: pct + "%"}} /></div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </aside>

        <main className="map-panel panel">
          <div className="panel-header">
            <h2>Mapa</h2>
            <span className="hint">{meta.label} · {stats?.count ?? 0} municipios</span>
          </div>
          <div className="map-wrap">
            <MapView
              data={data}
              indicator={indicator}
              meta={meta}
              selected={selected}
              onSelect={setSelected}
            />
          </div>
        </main>
      </section>

      <footer className="footer">
        Fuente: INEGI, Censo de Población y Vivienda 2020 (ITER/Resultados por localidad, agregados a municipio).
        Indicadores de vivienda calculados sobre viviendas particulares habitadas (VIVPAR_HAB).
        Capa geográfica: Marco Geoestadístico municipal (INEGI). Imagen satelital: Esri World Imagery.
      </footer>
    </div>
  );
}

function avg(arr) {
  const vals = arr.filter((v) => v != null && !Number.isNaN(v));
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
