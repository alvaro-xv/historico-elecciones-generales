import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const topo = require('topojson-client'); const d3 = require('d3-geo'); const fs = require('fs');
const t = require('./node_modules/es-atlas/es/provinces.json');
const fc = topo.feature(t, t.objects.provinces);
const canarias = ['35', '38'];
const W = 900, H = 820;
const main = { type: 'FeatureCollection', features: fc.features.filter((f) => !canarias.includes(f.id) && f.id) };
const pen = d3.geoConicConformal().parallels([36, 42]).rotate([3.7, 0]);
pen.fitExtent([[10, 10], [W - 10, H - 160]], { type: 'FeatureCollection', features: main.features.filter((f) => !String(f.properties.name).startsWith('Gibraltar')) });
const pp = d3.geoPath(pen).digits(1);
const can = d3.geoMercator();
const cf = { type: 'FeatureCollection', features: fc.features.filter((f) => canarias.includes(f.id)) };
const bx = [12, H - 150, 262, H - 12]; // recuadro canarias
can.fitExtent([[bx[0] + 8, bx[1] + 8], [bx[2] - 8, bx[3] - 8]], cf);
const cp = d3.geoPath(can).digits(1);
const out = { w: W, h: H, caja: bx, provincias: [], extras: [] };
for (const f of main.features) {
  if (String(f.properties.name).startsWith('Gibraltar')) continue;
  const d = pp(f); if (!d) continue;
  out.provincias.push({ ine: f.id, d });
  if (['51', '52'].includes(f.id)) { const [x, y] = pp.centroid(f); out.extras.push({ ine: f.id, x: +x.toFixed(1), y: +y.toFixed(1) }); }
}
for (const f of cf.features) out.provincias.push({ ine: f.id, d: cp(f) });
fs.writeFileSync('mapa.json', JSON.stringify(out));
console.log(out.provincias.length, out.extras, fs.statSync('mapa.json').size);
