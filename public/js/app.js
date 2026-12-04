const nf = new Intl.NumberFormat('es-ES');
const nf1 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const $ = (s, r = document) => r.querySelector(s);
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const state = { d: null, tab: 'part', prov: 'ES', m: 'e', visibles: new Set(), charts: {} };

// ---------- utilidades ----------
const etiqueta = (e) => [e.mes, String(e.anio)];
const titulo = (e) => `${e.mes} ${e.anio}`;
const mesCompleto = { ene: 'enero', feb: 'febrero', mar: 'marzo', abr: 'abril', may: 'mayo', jun: 'junio', jul: 'julio', ago: 'agosto', sep: 'septiembre', oct: 'octubre', nov: 'noviembre', dic: 'diciembre' };

// línea vertical al pasar el ratón
const cruz = {
  id: 'cruz',
  afterDatasetsDraw(chart) {
    const a = chart.tooltip?._active?.[0];
    if (!a) return;
    const { ctx, chartArea: { top, bottom } } = chart;
    ctx.save();
    ctx.strokeStyle = css('--text-2'); ctx.globalAlpha = .45; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a.element.x, top); ctx.lineTo(a.element.x, bottom); ctx.stroke();
    ctx.restore();
  },
};

function baseOpts(yTitle, yFmt, extra = {}) {
  const grid = css('--grid'), tx = css('--text-2');
  return {
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: 'index', intersect: false },
    layout: { padding: { right: 8 } },
    scales: {
      x: { grid: { display: false }, border: { color: css('--line') }, ticks: { color: tx, font: { size: 12 }, maxRotation: 0 } },
      y: {
        beginAtZero: true, border: { display: false }, grid: { color: grid },
        ticks: { color: tx, callback: yFmt }, title: { display: !!yTitle, text: yTitle, color: tx },
        ...(extra.y || {}),
      },
    },
    plugins: { legend: { display: false }, tooltip: extra.tooltip },
  };
}

const tooltipBase = (fmt, tituloFn) => ({
  backgroundColor: '#0b0d10', borderColor: css('--line'), borderWidth: 1, padding: 10,
  titleColor: css('--text'), bodyColor: css('--text'), boxPadding: 4, usePointStyle: true,
  itemSort: (a, b) => (b.parsed.y ?? -1) - (a.parsed.y ?? -1),
  callbacks: {
    title: (it) => tituloFn(it[0].dataIndex),
    label: (c) => (c.parsed.y == null ? null : ` ${c.dataset.label}: ${fmt(c.parsed.y, c)}`),
  },
});

// ---------- participación ----------
const SERIES_PART = [
  { k: 0, label: '14:00', color: '--s1' },
  { k: 1, label: '18:00', color: '--s2' },
  { k: 2, label: 'Final', color: '--s3' },
];

function datosPart() {
  const { d, prov } = state;
  return d.elecciones.map((e) => {
    if (prov === 'ES') return [e.p14, e.p18, e.pf];
    return d.part_prov[prov]?.[e.id] ?? [null, null, null];
  });
}

function renderPart() {
  const { d } = state;
  const filas = datosPart();
  const nombre = state.prov === 'ES' ? 'España' : d.provincias.find((p) => p.ine === state.prov).nombre;
  $('#h-part').textContent = `Participación por hora · ${nombre}`;

  // KPIs sobre la participación final
  const fin = filas.map((f, i) => ({ v: f[2], e: d.elecciones[i] })).filter((x) => x.v != null);
  const max = fin.reduce((a, b) => (b.v > a.v ? b : a));
  const min = fin.reduce((a, b) => (b.v < a.v ? b : a));
  const ult = fin[fin.length - 1], pen = fin[fin.length - 2];
  const dif = ult.v - pen.v;
  $('#kpis').innerHTML = [
    ['Última (' + titulo(ult.e) + ')', `${nf1.format(ult.v)} %`, `${dif >= 0 ? '+' : '−'}${nf1.format(Math.abs(dif))} puntos vs ${titulo(pen.e)}`],
    ['Máxima', `${nf1.format(max.v)} %`, titulo(max.e)],
    ['Mínima', `${nf1.format(min.v)} %`, titulo(min.e)],
  ].map(([k, v, s]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${s}</div></div>`).join('');

  const datasets = SERIES_PART.map((s) => ({
    label: s.label, data: filas.map((f) => f[s.k]), borderColor: css(s.color), backgroundColor: css(s.color),
    borderWidth: 2, pointRadius: 3.5, pointHoverRadius: 6, pointBorderColor: css('--surface-1'), pointBorderWidth: 2,
    tension: 0, spanGaps: false,
  }));
  const todos = filas.flat().filter((x) => x != null);
  const opts = baseOpts('% del censo', (v) => v + ' %', {
    y: { min: Math.floor(Math.min(...todos) / 10) * 10 - 0, suggestedMax: Math.ceil(Math.max(...todos) / 10) * 10, beginAtZero: false },
    tooltip: tooltipBase((v) => nf2.format(v) + ' %', (i) => `${mesCompleto[d.elecciones[i].mes][0].toUpperCase() + mesCompleto[d.elecciones[i].mes].slice(1)} de ${d.elecciones[i].anio}`),
  });
  pintar('part', 'ch-part', { labels: d.elecciones.map(etiqueta), datasets }, opts);

  // leyenda (siempre presente con ≥2 series): chips no interactivos
  let leg = $('#leg-part');
  if (!leg) {
    leg = document.createElement('div'); leg.id = 'leg-part'; leg.className = 'chips';
    $('#ch-part').closest('.lienzo').before(leg);
  }
  leg.innerHTML = SERIES_PART.map((s) => `<span class="chip" style="--c:${css(s.color)};cursor:default"><i></i>${s.label}</span>`).join('');

  // tabla
  const th = '<tr><th>Elección</th><th>14:00</th><th>18:00</th><th>Final</th></tr>';
  const tr = d.elecciones.map((e, i) => `<tr><td>${titulo(e)}</td>${filas[i].map((v) => `<td>${v == null ? '—' : nf2.format(v) + ' %'}</td>`).join('')}</tr>`).join('');
  $('#tab-part').innerHTML = `<table><thead>${th}</thead><tbody>${tr}</tbody></table>`;
}

// ---------- escaños / votos ----------
const M = {
  e: { titulo: 'Evolución de escaños', y: 'Escaños', fmt: (v) => nf.format(v) + ' esc.' },
  v: { titulo: 'Evolución de votos', y: 'Votos', fmt: (v) => nf.format(v) },
  p: { titulo: 'Evolución del porcentaje de votos válidos', y: '% de votos válidos', fmt: (v) => nf2.format(v) + ' %' },
};

function valor(fid, e, m) {
  const r = state.d.resultados[fid]?.[e.id];
  if (!r) return null; // no concurrió
  if (m === 'e') return r.e;
  if (m === 'v') return r.v;
  return (100 * r.v) / e.validos;
}

function chip(f) {
  const b = document.createElement('button');
  b.className = 'chip'; b.type = 'button'; b.style.setProperty('--c', f.color);
  b.setAttribute('aria-pressed', state.visibles.has(f.id));
  b.innerHTML = `<i></i>${f.nombre}`;
  if (f.nota) b.title = f.nota;
  b.addEventListener('click', () => {
    state.visibles.has(f.id) ? state.visibles.delete(f.id) : state.visibles.add(f.id);
    pintaChips();
    renderEsc();
  });
  return b;
}

function pintaChips() {
  const { d } = state;
  const arriba = d.familias.filter((f) => f.principal || state.visibles.has(f.id));
  $('#chips').replaceChildren(...arriba.map(chip));
  $('#chips-otros').replaceChildren(...d.familias.filter((f) => !f.principal).map(chip));
}

function renderEsc() {
  const { d, m } = state;
  const cfg = M[m];
  $('#h-esc').textContent = cfg.titulo;
  $('#nota-esc').textContent = m === 'p'
    ? 'Porcentaje sobre votos válidos (candidaturas + blancos), a nivel nacional.'
    : m === 'v' ? 'Votos totales a nivel nacional, incluido el voto CERA.' : 'Escaños de un total de 350 en cada elección.';
  const fams = d.familias.filter((f) => state.visibles.has(f.id));
  const datasets = fams.map((f) => ({
    label: f.nombre, data: d.elecciones.map((e) => valor(f.id, e, m)), borderColor: f.color, backgroundColor: f.color,
    borderWidth: f.principal ? 2.25 : 1.75, pointRadius: 3.5, pointHoverRadius: 6, pointBorderColor: css('--surface-1'), pointBorderWidth: 2,
    tension: 0, spanGaps: false,
  }));
  const opts = baseOpts(cfg.y, (v) => (m === 'v' ? nf.format(v) : m === 'p' ? v + ' %' : v), {
    tooltip: tooltipBase((v) => cfg.fmt(v), (i) => `${mesCompleto[d.elecciones[i].mes][0].toUpperCase() + mesCompleto[d.elecciones[i].mes].slice(1)} de ${d.elecciones[i].anio}`),
  });
  pintar('esc', 'ch-esc', { labels: d.elecciones.map(etiqueta), datasets }, opts);

  // tabla con las series visibles
  const th = `<tr><th>Elección</th>${fams.map((f) => `<th>${f.nombre}</th>`).join('')}</tr>`;
  const tr = d.elecciones.map((e) => `<tr><td>${titulo(e)}</td>${fams.map((f) => {
    const v = valor(f.id, e, m); return `<td>${v == null ? '—' : m === 'p' ? nf2.format(v) + ' %' : nf.format(v)}</td>`;
  }).join('')}</tr>`).join('');
  $('#tab-esc').innerHTML = fams.length ? `<table><thead>${th}</thead><tbody>${tr}</tbody></table>` : '<p class="nota" style="padding:10px">Selecciona al menos un partido.</p>';
}

// ---------- común ----------
function pintar(clave, id, data, options) {
  const c = state.charts[clave];
  if (c) { c.data = data; c.options = options; c.update(); return; }
  state.charts[clave] = new Chart($('#' + id), { type: 'line', data, options, plugins: [cruz] });
}

function tab(t) {
  state.tab = t;
  document.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t));
  $('#p-part').hidden = t !== 'part';
  $('#p-esc').hidden = t !== 'esc';
  (t === 'part' ? renderPart : renderEsc)();
}

async function boot() {
  try {
    const r = await fetch('data/historico.json');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    state.d = await r.json();
  } catch (e) {
    const el = $('#error'); el.hidden = false; el.textContent = 'No se han podido cargar los datos. Recarga la página.'; return;
  }
  const { d } = state;
  // selector de ámbito
  const sel = $('#sel-prov');
  sel.innerHTML = '<option value="ES">España (total)</option>' + d.provincias.map((p) => `<option value="${p.ine}">${p.nombre}</option>`).join('');
  sel.addEventListener('change', () => { state.prov = sel.value; renderPart(); });
  // chips
  d.familias.filter((f) => f.principal).forEach((f) => state.visibles.add(f.id));
  pintaChips();
  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
    state.m = b.dataset.m;
    document.querySelectorAll('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    renderEsc();
  }));
  document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));
  tab('part');
}
boot();
