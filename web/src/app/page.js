"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });

const INDICATORS = {
  pobtot: {
    key: "pobtot",
    label: "Población total",
    unit: "personas",
    format: (v) => (v == null ? "N/D" : Number(v).toLocaleString("es-MX")),
  },
  pct_autom: {
    key: "pct_autom",
    label: "% viviendas con automóvil",
    unit: "%",
    format: (v) => (v == null ? "N/D" : Number(v).toFixed(1) + " %"),
  },
  pct_inter: {
    key: "pct_inter",
    label: "% viviendas con internet",
    unit: "%",
    format: (v) => (v == null ? "N/D" : Number(v).toFixed(1) + " %"),
  },
  graproes: {
    key: "graproes",
    label: "Escolaridad promedio",
    unit: "años",
    format: (v) => (v == null ? "N/D" : Number(v).toFixed(2) + " años"),
  },
};

function indicatorValue(feature, key) {
  const v = feature?.properties?.[key];
  return v === null || v === undefined || v === "" ? null : Number(v);
}

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [indicator, setIndicator] = useState("pct_autom");
  const [selected, setSelected] = useState(null);

  const [validaciones, setValidaciones] = useState([]);
  const [valLoading, setValLoading] = useState(false);
  const [valMsg, setValMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    cvegeo: "",
    pct_autom_validado: "",
    estatus: "validado",
    observaciones: "",
    validado_por: "",
  });

  useEffect(() => {
    fetch("/api/municipios")
      .then((r) => {
        if (!r.ok) throw new Error("No se pudo cargar la capa");
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const loadValidaciones = () => {
    setValLoading(true);
    fetch("/api/validaciones-automovil")
      .then((r) => r.json())
      .then((d) => setValidaciones(d.registros || []))
      .catch(() => {})
      .finally(() => setValLoading(false));
  };

  useEffect(() => {
    loadValidaciones();
  }, []);

  const features = data?.features || [];
  const meta = INDICATORS[indicator];

  const stats = useMemo(() => {
    if (!features.length) return null;
    const vals = features
      .map((f) => indicatorValue(f, indicator))
      .filter((v) => v != null && !Number.isNaN(v));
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

  useEffect(() => {
    if (!selectedFeature) return;
    const p = selectedFeature.properties;
    setForm((prev) => ({
      ...prev,
      cvegeo: p.cvegeo,
      pct_autom_validado:
        prev.cvegeo === p.cvegeo && prev.pct_autom_validado !== ""
          ? prev.pct_autom_validado
          : p.pct_autom == null
          ? ""
          : String(p.pct_autom),
    }));
  }, [selectedFeature]);

  const onSelect = (cvegeo) => {
    setSelected(cvegeo);
    setValMsg(null);
  };

  const submitValidacion = async (e) => {
    e.preventDefault();
    setValMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/validaciones-automovil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "No se pudo guardar");
      setValMsg({ type: "ok", text: `Validación guardada para ${payload.registro.nom_mun}.` });
      setForm((prev) => ({ ...prev, observaciones: "" }));
      loadValidaciones();
    } catch (err) {
      setValMsg({ type: "err", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (error)
    return (
      <div className="error">
        Error: {error}. Verifica que la base de datos esté activa y que <code>web/.env.local</code> tenga la conexión.
      </div>
    );
  if (!data) return <div className="loading">Cargando municipios de Sonora…</div>;

  return (
    <div className="page">
      <header className="header">
        <div>
          <p className="eyebrow">Geoportal · Sonora</p>
          <h1>Indicadores municipales</h1>
          <p className="subtitle">
            Censo de Población y Vivienda 2020 (INEGI). Explora población, vivienda y escolaridad por municipio.
          </p>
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
                    <option key={ind.key} value={ind.key}>
                      {ind.label}
                    </option>
                  ))}
                </select>
              </div>
              <p className="help">
                De entrada aparece <strong>OpenStreetMap</strong>. Usa el control de capas en el mapa (esquina superior derecha)
                para cambiar entre OpenStreetMap, <strong>satélite</strong> o <strong>mapa claro</strong>.
              </p>
              <div className="selected-box">
                <span className="selected-label">Municipio seleccionado</span>
                <span className="selected-name">
                  {selectedFeature ? selectedFeature.properties.nom_mun : "Ninguno (haz clic en el mapa o la tabla)"}
                </span>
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

          {indicator === "pct_autom" && (
            <div className="panel">
              <div className="panel-header">
                <h2>Validación: % viviendas con automóvil</h2>
                <span className="hint">Guarda en Supabase</span>
              </div>
              <div className="panel-body">
                <form className="val-form" onSubmit={submitValidacion}>
                  <div className="control-group">
                    <label htmlFor="mun">Municipio</label>
                    <select
                      id="mun"
                      value={form.cvegeo}
                      onChange={(e) => {
                        const cvegeo = e.target.value;
                        setSelected(cvegeo || null);
                        const f = features.find((x) => x.properties.cvegeo === cvegeo);
                        setForm((p) => ({
                          ...p,
                          cvegeo,
                          pct_autom_validado: f?.properties?.pct_autom == null ? "" : String(f.properties.pct_autom),
                        }));
                      }}
                      required
                    >
                      <option value="">Selecciona un municipio…</option>
                      {features
                        .slice()
                        .sort((a, b) => a.properties.nom_mun.localeCompare(b.properties.nom_mun, "es"))
                        .map((f) => (
                          <option key={f.properties.cvegeo} value={f.properties.cvegeo}>
                            {f.properties.nom_mun} ({f.properties.cvegeo})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="form-row">
                    <div className="control-group">
                      <label>Valor original (%)</label>
                      <input
                        type="text"
                        value={selectedFeature?.properties?.pct_autom ?? ""}
                        readOnly
                        className="input-readonly"
                      />
                    </div>
                    <div className="control-group">
                      <label htmlFor="pctv">Valor validado (%)</label>
                      <input
                        id="pctv"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        required
                        value={form.pct_autom_validado}
                        onChange={(e) => setForm((p) => ({ ...p, pct_autom_validado: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="control-group">
                      <label htmlFor="estatus">Estatus</label>
                      <select id="estatus" value={form.estatus} onChange={(e) => setForm((p) => ({ ...p, estatus: e.target.value }))}>
                        <option value="validado">Validado</option>
                        <option value="observacion">Con observación</option>
                        <option value="pendiente">Pendiente</option>
                        <option value="rechazado">Rechazado</option>
                      </select>
                    </div>
                    <div className="control-group">
                      <label htmlFor="quien">Validó (nombre)</label>
                      <input
                        id="quien"
                        type="text"
                        maxLength={120}
                        value={form.validado_por}
                        onChange={(e) => setForm((p) => ({ ...p, validado_por: e.target.value }))}
                        placeholder="Nombre"
                      />
                    </div>
                  </div>

                  <div className="control-group">
                    <label htmlFor="obs">Observaciones</label>
                    <textarea
                      id="obs"
                      rows={3}
                      maxLength={1000}
                      value={form.observaciones}
                      onChange={(e) => setForm((p) => ({ ...p, observaciones: e.target.value }))}
                      placeholder="Notas de la validación (opcional)"
                    />
                  </div>

                  {valMsg && <div className={valMsg.type === "ok" ? "msg-ok" : "msg-err"}>{valMsg.text}</div>}

                  <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? "Guardando…" : "Guardar validación"}
                  </button>
                </form>
              </div>
            </div>
          )}

          <div className="cards">
            <div className="card"><div className="label">Municipios</div><div className="value">{stats?.count ?? "—"}</div></div>
            <div className="card"><div className="label">Población total</div><div className="value">{stats ? stats.totalPob.toLocaleString("es-MX") : "—"}</div></div>
            <div className="card"><div className="label">Prom. % internet</div><div className="value">{stats ? stats.avgInter.toFixed(1) + " %" : "—"}</div></div>
            <div className="card"><div className="label">Prom. escolaridad</div><div className="value">{stats ? stats.avgEsc.toFixed(2) : "—"}</div></div>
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
                      <tr key={f.properties.cvegeo} className={isSel ? "selected" : ""} onClick={() => onSelect(f.properties.cvegeo)} style={{ cursor: "pointer" }}>
                        <td className="num" style={{ color: "#889" }}>{i + 1}</td>
                        <td className="muni-name">{f.properties.nom_mun}</td>
                        <td className="num">{meta.format(v)}</td>
                        <td className="bar-cell">
                          <div className="bar-bg"><div className="bar-fill" style={{ width: pct + "%" }} /></div>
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
            <MapView data={data} indicator={indicator} meta={meta} selected={selected} onSelect={onSelect} />
          </div>

          {indicator === "pct_autom" && (
            <div className="validaciones-panel">
              <div className="panel-header">
                <h2>Resultados de validación (% automóvil)</h2>
                <span className="hint">{valLoading ? "Cargando…" : `${validaciones.length} registro(s)`}</span>
              </div>
              <div className="table-wrap validaciones-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Municipio</th>
                      <th className="num">Original</th>
                      <th className="num">Validado</th>
                      <th>Estatus</th>
                      <th>Validó</th>
                      <th>Observaciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {validaciones.length === 0 ? (
                      <tr><td colSpan={7} style={{ color: "#777", padding: "16px" }}>Sin validaciones registradas aún.</td></tr>
                    ) : (
                      validaciones.map((r) => (
                        <tr key={r.id}>
                          <td style={{ whiteSpace: "nowrap" }}>{new Date(r.creado_en).toLocaleString("es-MX")}</td>
                          <td>{r.nom_mun}</td>
                          <td className="num">{r.pct_autom_original == null ? "N/D" : Number(r.pct_autom_original).toFixed(2)}%</td>
                          <td className="num">{r.pct_autom_validado == null ? "N/D" : Number(r.pct_autom_validado).toFixed(2)}%</td>
                          <td><span className={`badge badge-${r.estatus}`}>{r.estatus}</span></td>
                          <td>{r.validado_por || "—"}</td>
                          <td className="obs-cell">{r.observaciones || "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </section>

      <footer className="footer">
        Fuente: INEGI, Censo de Población y Vivienda 2020 (ITER/Resultados por localidad, agregados a municipio).
        Indicadores de vivienda calculados sobre viviendas particulares habitadas (VIVPAR_HAB).
        Capa geográfica: Marco Geoestadístico municipal (INEGI). Imagen satelital: Esri World Imagery.
        Las validaciones de “% viviendas con automóvil” se almacenan en la base de datos (Supabase/PostGIS).
      </footer>
    </div>
  );
}

function avg(arr) {
  const vals = arr.filter((v) => v != null && !Number.isNaN(v));
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
