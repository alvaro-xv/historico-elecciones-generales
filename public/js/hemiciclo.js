// Hemiciclo en SVG: reparte N escaños en filas concéntricas y los asigna
// a los partidos de izquierda a derecha por ángulo.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Orden editorial aproximado de izquierda a derecha (no es una medida objetiva).
const ORDEN = ['UP', 'IU', 'MASPAIS', 'COMPROMIS', 'ICV', 'CUP', 'ABERTZALE', 'EE', 'ERC', 'BNG', 'PSOE', 'PSPUS', 'NABAI', 'PA', 'CHA',
  'PNV', 'CIU', 'CC', 'PAR', 'UV', 'CDS', 'UCD', 'CS', 'UPYD', 'PRC', 'TERUEL', 'FAC', 'INDEP', 'CAIC', 'UPC', 'CG', 'UN', 'ECFED', 'EA', 'UPN', 'PP', 'VOX'];
const POS_DESCONOCIDO = ORDEN.indexOf('INDEP') + 0.5;
const pos = (id) => { const i = ORDEN.indexOf(id); return i < 0 ? POS_DESCONOCIDO : i; };

// items: [{id, nombre, color, escanos}] -> [{color,label,id}] ordenados de izquierda a derecha
export function escanosOrdenados(items) {
  return items
    .filter((x) => x.escanos > 0)
    .sort((a, b) => pos(a.id) - pos(b.id))
    .flatMap((x) => Array.from({ length: x.escanos }, () => ({ id: x.id, color: x.color, label: `${x.nombre} · ${x.escanos} escaños` })));
}

export function hemiciclo(seats, { total = 350, centerTop = '', centerBottom = '', mayoria = 0, interior = null } = {}) {
  const N = seats.length;
  const W = 720, H = 390, cx = W / 2, cy = H - 30, R1 = 335, R0 = 125;
  const rows = Math.max(3, Math.round(Math.sqrt(Math.max(N, 1)) / 2.3));
  const radii = Array.from({ length: rows }, (_, i) => R0 + ((R1 - R0) * i) / (rows - 1));
  const sum = radii.reduce((a, b) => a + b, 0);
  const counts = radii.map((r) => Math.round((N * r) / sum));
  counts[rows - 1] += N - counts.reduce((a, b) => a + b, 0);

  const pts = [];
  radii.forEach((r, i) => {
    const n = counts[i];
    for (let j = 0; j < n; j++) {
      const a = n === 1 ? Math.PI / 2 : Math.PI * (1 - j / (n - 1));
      pts.push({ a, x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) });
    }
  });
  pts.sort((p, q) => q.a - p.a || p.x - q.x);

  const gap = (R1 - R0) / (rows - 1);
  const minArc = Math.min(...radii.map((r, i) => (Math.PI * r) / Math.max(counts[i] - 1, 1)));
  const dot = 0.42 * Math.min(gap, minArc);

  const circles = pts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${dot.toFixed(1)}" fill="${esc(seats[i].color)}" data-k="${esc(seats[i].id)}"></circle>`).join('');

  // líneas de mayoría absoluta: el escaño nº `mayoria` contando desde la izquierda y desde la derecha
  let linea = '';
  if (mayoria && N >= mayoria) {
    const a = (pts[mayoria - 1].a + pts[mayoria].a) / 2; // frontera tras `mayoria` escaños contando desde la izquierda
    const r0 = R0 - 18, r1 = R1 + 14;
    const x0 = cx + r0 * Math.cos(a), y0 = cy - r0 * Math.sin(a), x1 = cx + r1 * Math.cos(a), y1 = cy - r1 * Math.sin(a);
    linea = `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" class="hemi-maj"/>`
      + `<text x="${(x1 + 8).toFixed(1)}" y="${(y1 + 2).toFixed(1)}" class="hemi-lab">mayoría absoluta: ${mayoria}</text>`;
  }

  // hemiciclo simplificado en el hueco: anillo semicircular con un tramo por partido
  let anillo = '';
  if (interior && interior.length) {
    const M = interior.length, ri = 66, ro = 100;
    const P = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy - r * Math.sin(a)).toFixed(1)}`;
    const tramos = [];
    interior.forEach((x) => { const t = tramos[tramos.length - 1]; if (t && t.id === x.id) t.n++; else tramos.push({ id: x.id, color: x.color, n: 1 }); });
    let c = 0;
    anillo = tramos.map((t) => {
      const g = 0.006;
      const a0 = Math.PI * (1 - c / M) - g, a1 = Math.PI * (1 - (c + t.n) / M) + g; c += t.n;
      return `<path d="M ${P(ro, a0)} A ${ro} ${ro} 0 0 1 ${P(ro, a1)} L ${P(ri, a1)} A ${ri} ${ri} 0 0 0 ${P(ri, a0)} Z" fill="${esc(t.color)}" data-k="${esc(t.id)}" data-real="1"/>`;
    }).join('');
    if (mayoria && M >= mayoria) {
      const a = Math.PI * (1 - mayoria / M);
      anillo += `<line x1="${(cx + (ri - 5) * Math.cos(a)).toFixed(1)}" y1="${(cy - (ri - 5) * Math.sin(a)).toFixed(1)}" x2="${(cx + (ro + 5) * Math.cos(a)).toFixed(1)}" y2="${(cy - (ro + 5) * Math.sin(a)).toFixed(1)}" class="hemi-maj fino"/>`;
    }
  }
  const emptyArc = N === 0 ? `<path d="M ${cx - R1} ${cy} A ${R1} ${R1} 0 0 1 ${cx + R1} ${cy}" class="hemi-empty"/>` : '';
  return `<svg class="hemiciclo" viewBox="0 -28 ${W} ${H + 28}" role="img" aria-label="Hemiciclo del Congreso, ${N} de ${total} escaños asignados">
    ${emptyArc}${circles}${linea}${anillo}
    <text x="${cx}" y="${cy - (interior ? 14 : 38)}" class="hemi-big${centerTop.length > 4 ? ' largo' : ''}${interior ? ' int' : ''}" text-anchor="middle">${esc(centerTop)}</text>
    <text x="${cx}" y="${cy - 8}" class="hemi-small${interior ? ' int' : ''}" text-anchor="middle">${esc(centerBottom)}</text>
  </svg>`;
}
