"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, GeoJSON, LayersControl, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const PALETTES = {
  pobtot:   ["#f2f7f5", "#cde6da", "#8fc9b3", "#4fa889", "#1f6f5c", "#0f4a3d"],
  pct_autom:["#f5f7fb", "#d7e3f3", "#a9c5e6", "#6ea0d2", "#3f74b5", "#1f4f8a"],
  pct_inter:["#f7f6fb", "#ddd9ee", "#b9b0da", "#9286c2", "#6a5aa6", "#46377f"],
  graproes: ["#fbf6f1", "#f0dfc8", "#e0bf8f", "#cc9852", "#ad6f2a", "#7a4714"],
};

function breaks(values, n = 6) {
  const v = values.filter((x) => x != null && !Number.isNaN(x)).slice().sort((a, b) => a - b);
  if (!v.length) return [];
  const qs = [];
  for (let i = 0; i < n; i++) {
    const p = i / (n - 1);
    const idx = Math.min(v.length - 1, Math.floor(p * (v.length - 1)));
    qs.push(v[idx]);
  }
  return qs;
}

function colorFor(value, brks, palette) {
  if (value == null || Number.isNaN(value) || !brks.length) return "#d8dee3";
  for (let i = brks.length - 1; i >= 0; i--) {
    if (value >= brks[i]) return palette[Math.min(i, palette.length - 1)];
  }
  return palette[0];
}

function FitBounds({ data }) {
  const map = useMap();
  useEffect(() => {
    if (!data?.features?.length) return;
    const layer = L.geoJSON(data);
    const b = layer.getBounds();
    if (b.isValid()) map.fitBounds(b, { padding: [20, 20] });
  }, [data, map]);
  return null;
}

function Legend({ brks, palette, meta }) {
  const map = useMap();
  useEffect(() => {
    const legend = L.control({ position: "topleft" });
    legend.onAdd = () => {
      const div = L.DomUtil.create("div", "legend legend-left");
      let html = `<h4>${meta.label}</h4>`;
      if (!brks.length) {
        html += '<div class="row">Sin datos</div>';
      } else {
        for (let i = 0; i < brks.length; i++) {
          const from = brks[i];
          const to = brks[i + 1];
          const label = to == null
            ? `≥ ${fmt(from, meta)}`
            : `${fmt(from, meta)} – ${fmt(to, meta)}`;
          html += `<div class="row"><span class="swatch" style="background:${palette[Math.min(i, palette.length-1)]}"></span><span>${label}</span></div>`;
        }
        html += `<div class="row"><span class="swatch" style="background:#d8dee3"></span><span>Sin dato</span></div>`;
      }
      div.innerHTML = html;
      return div;
    };
    legend.addTo(map);
    return () => legend.remove();
  }, [map, brks, palette, meta]);
  return null;
}

function fmt(v, meta) {
  if (v == null) return "N/D";
  if (meta.key === "pobtot") return Number(v).toLocaleString("es-MX");
  if (meta.key === "graproes") return Number(v).toFixed(1);
  return Number(v).toFixed(1) + "%";
}

function tooltipHtml(p) {
  const rows = [
    ["Población total", p.pobtot == null ? "N/D" : Number(p.pobtot).toLocaleString("es-MX")],
    ["Viviendas con automóvil", p.pct_autom == null ? "N/D" : Number(p.pct_autom).toFixed(1) + " %"],
    ["Viviendas con internet", p.pct_inter == null ? "N/D" : Number(p.pct_inter).toFixed(1) + " %"],
    ["Escolaridad promedio", p.graproes == null ? "N/D" : Number(p.graproes).toFixed(2) + " años"],
  ];
  return `<div style="min-width:210px">
    <div style="font-weight:700;margin-bottom:6px;font-size:14px;color:#183b34">${p.nom_mun}</div>
    ${rows.map(([k,v]) => `<div style="display:flex;justify-content:space-between;gap:12px;font-size:12px;margin:2px 0"><span style="color:#666">${k}</span><span style="font-weight:600">${v}</span></div>`).join("")}
    <div style="margin-top:6px;font-size:11px;color:#888">CVEGEO: ${p.cvegeo}</div>
  </div>`;
}

export default function MapView({ data, indicator, meta, selected, onSelect }) {
  const palette = PALETTES[indicator] || PALETTES.pobtot;
  const values = useMemo(() => (data?.features || []).map((f) => {
    const v = f.properties?.[indicator];
    return v == null ? null : Number(v);
  }), [data, indicator]);
  const brks = useMemo(() => breaks(values, 6), [values]);

  const style = (feature) => {
    const v = feature.properties?.[indicator];
    const val = v == null ? null : Number(v);
    const isSel = selected === feature.properties?.cvegeo;
    return {
      fillColor: colorFor(val, brks, palette),
      weight: isSel ? 2.4 : 0.9,
      opacity: 1,
      color: isSel ? "#102a24" : "#f4f7f6",
      fillOpacity: isSel ? 0.9 : 0.72,
    };
  };

  const onEach = (feature, layer) => {
    layer.bindTooltip(tooltipHtml(feature.properties), { sticky: true, opacity: 0.96 });
    layer.on({
      mouseover: (e) => e.target.setStyle({ weight: 2, color: "#2d3a3a", fillOpacity: 0.9 }),
      mouseout: (e) => e.target.setStyle(style(feature)),
      click: () => onSelect && onSelect(feature.properties.cvegeo),
    });
  };

  const geoKey = `${indicator}-${selected || "none"}`;

  return (
    <MapContainer center={[29.5, -110.5]} zoom={6} className="map" scrollWheelZoom={true}>
      <LayersControl position="topright">
        <LayersControl.BaseLayer name="Mapa claro">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> colaboradores &copy; <a href="https://carto.com/">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png"
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="Satélite (Esri)">
          <TileLayer
            attribution="Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer checked name="OpenStreetMap">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> colaboradores'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
        </LayersControl.BaseLayer>
      </LayersControl>

      {data && <GeoJSON key={geoKey} data={data} style={style} onEachFeature={onEach} />}
      {data && <FitBounds data={data} />}
      <Legend brks={brks} palette={palette} meta={meta} />
    </MapContainer>
  );
}
