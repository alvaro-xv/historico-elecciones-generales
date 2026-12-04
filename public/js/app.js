import { simula, gallagher } from './sim.js';
import { hemiciclo, escanosOrdenados } from './hemiciclo.js';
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


function renderHemi() {
  const { d } = state;
  const e = d.elecciones.find((x) => x.id === $('#sel-hemi').value);
  const items = d.familias.map((f) => ({ id: f.id, nombre: f.nombre, color: f.color, escanos: d.resultados[f.id]?.[e.id]?.e || 0 }));
  const seats = escanosOrdenados(items);
  const lider = [...items].sort((a, b) => b.escanos - a.escanos)[0];
  $('#h-hemi').textContent = `Hemiciclo · ${mesCompleto[e.mes]} de ${e.anio}`;
  $('#hemi').innerHTML = hemiciclo(seats, { centerTop: `${seats.length}`, centerBottom: `${lider.nombre}: ${lider.escanos}`, mayoria: 176 });
  $('#hemi-leg').innerHTML = leyendaHemi(items);
}

function leyendaHemi(items) {
  return items.filter((x) => x.escanos > 0).sort((a, b) => b.escanos - a.escanos)
    .map((x) => `<span class="chip" style="--c:${x.color};cursor:default"><i></i>${x.nombre} <b>${x.escanos}</b></span>`).join('');
}

// ---------- simulador ----------
const PRESETS = [
  { id: 'real', t: 'Sistema actual', d: 'Provincias, D’Hondt, 3 %', tipo: 'prov', met: 'dhondt', umb: 3 },
  { id: 'nac', t: 'Circunscripción única', d: 'Estilo Países Bajos o Israel', tipo: 'nac', met: 'dhondt', umb: 0 },
  { id: 'nac5', t: 'Única con umbral del 5 %', d: 'Parecido a Alemania (solo lista)', tipo: 'nac', met: 'sainte', umb: 5 },
  { id: 'sl', t: 'Provincias con Sainte-Laguë', d: 'Estilo Noruega o Suecia', tipo: 'prov', met: 'sainte', umb: 0 },
  { id: 'gan', t: 'El ganador se lo lleva todo', d: 'Al estilo del colegio electoral de EE. UU.', tipo: 'ganador', met: 'dhondt', umb: 0 },
];
let SIM = null;

async function cargaSim() {
  if (SIM) return;
  const r = await fetch('data/simulador.json');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  SIM = await r.json();
  const sel = $('#sim-el');
  sel.innerHTML = SIM.map((e, i) => { const x = state.d.elecciones[i]; return `<option value="${e.id}">${mesCompleto[x.mes]} de ${x.anio}</option>`; }).join('');
  sel.value = SIM[SIM.length - 1].id;
  $('#presets').replaceChildren(...PRESETS.map((p) => {
    const b = document.createElement('button'); b.className = 'preset'; b.type = 'button'; b.dataset.id = p.id;
    b.innerHTML = `${p.t}<small>${p.d}</small>`;
    b.addEventListener('click', () => { $('#sim-tipo').value = p.tipo; $('#sim-met').value = p.met; $('#sim-umb').value = String(p.umb); renderSim(); });
    return b;
  }));
  ['#sim-el', '#sim-tipo', '#sim-met', '#sim-umb'].forEach((s) => $(s).addEventListener('change', renderSim));
}

function renderSim() {
  const e = SIM.find((x) => x.id === $('#sim-el').value);
  const cfg = { tipo: $('#sim-tipo').value, metodo: $('#sim-met').value, umbral: +$('#sim-umb').value };
  $('#sim-met').disabled = cfg.tipo === 'ganador';
  document.querySelectorAll('.preset').forEach((b) => {
    const p = PRESETS.find((x) => x.id === b.dataset.id);
    b.setAttribute('aria-pressed', p.tipo === cfg.tipo && (cfg.tipo === 'ganador' || p.met === cfg.metodo) && p.umb === cfg.umbral);
  });
  const real = e.real;
  const sim = simula(e, cfg);
  const g0 = gallagher(e, real), g1 = gallagher(e, sim);
  const nPar = (o) => Object.values(o).filter((v) => v > 0).length;
  const mayoria = (o) => { const k = Object.keys(o).sort((a, b) => o[b] - o[a])[0]; return o[k] >= 176 ? `${e.listas[k][0]} (${o[k]})` : 'Nadie'; };
  const movidos = Object.keys({ ...real, ...sim }).reduce((a, k) => a + Math.max(0, (sim[k] || 0) - (real[k] || 0)), 0);
  const kp = (k, v, s) => `<div class="kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${s}</div></div>`;
  $('#sim-kpis').innerHTML = [
    kp('Desproporción (Gallagher)', `${nf1.format(g1)}`, `Real: ${nf1.format(g0)} · menor = más proporcional`),
    kp('Partidos con escaños', `${nPar(sim)}`, `Real: ${nPar(real)}`),
    kp('Mayoría absoluta (176)', mayoria(sim), `Real: ${mayoria(real)}`),
    kp('Escaños que cambian', `${movidos}`, 'de 350 respecto al resultado real'),
  ].join('');

  const ids = [...new Set([...Object.keys(real), ...Object.keys(sim)])].sort((a, b) => Math.max(sim[b] || 0, real[b] || 0) - Math.max(sim[a] || 0, real[a] || 0));
  const top = ids.slice(0, 18), resto = ids.slice(18);
  const filas = top.map((k) => ({ k, n: e.listas[k][0], c: e.listas[k][1], r: real[k] || 0, s: sim[k] || 0, v: e.nac[k] || 0 }));
  if (resto.length) filas.push({ k: '_', n: `Otros (${resto.length})`, c: '#6b7686', r: resto.reduce((a, k) => a + (real[k] || 0), 0), s: resto.reduce((a, k) => a + (sim[k] || 0), 0), v: resto.reduce((a, k) => a + (e.nac[k] || 0), 0) });
  const x = state.d.elecciones[SIM.indexOf(e)];
  $('#h-sim').textContent = `Escaños simulados · ${mesCompleto[x.mes]} de ${x.anio}`;
  $('#nota-sim').textContent = e.id === '1977-06' ? 'En 1977 el motor difiere en un escaño del resultado oficial con las reglas actuales (en Santa Cruz de Tenerife); no se ha podido aclarar el motivo.' : '';

  const mk = (o) => ids.map((k) => ({ id: k, nombre: e.listas[k][0], color: e.listas[k][1], escanos: o[k] || 0 }));
  const iS = mk(sim), iR = mk(real);
  const lid = (it) => [...it].sort((p, q) => q.escanos - p.escanos)[0];
  $('#hemi-sim').innerHTML = hemiciclo(escanosOrdenados(iS), { centerTop: 'Simulado', centerBottom: `${lid(iS).nombre}: ${lid(iS).escanos}`, mayoria: 176 });
  $('#hemi-sim-leg').innerHTML = leyendaHemi(iS);
  $('#hemi-real').innerHTML = hemiciclo(escanosOrdenados(iR), { centerTop: 'Real', centerBottom: `${lid(iR).nombre}: ${lid(iR).escanos}`, mayoria: 176 });

  const tv = e.validos;
  const dl = (v) => (v > 0 ? `<td class="pos">+${v}</td>` : v < 0 ? `<td class="neg">−${-v}</td>` : '<td>0</td>');
  $('#tab-sim').innerHTML = `<table><thead><tr><th>Partido</th><th>Votos</th><th>% votos válidos</th><th>Real</th><th>Simulado</th><th>Dif.</th><th>Votos/escaño (sim.)</th></tr></thead><tbody>${
    filas.map((f) => `<tr><td><span class="sw" style="background:${f.c}"></span>${f.n}</td><td>${nf.format(f.v)}</td><td>${nf2.format(100 * f.v / tv)} %</td><td>${f.r}</td><td>${f.s}</td>${dl(f.s - f.r)}<td>${f.s ? nf.format(Math.round(f.v / f.s)) : '—'}</td></tr>`).join('')}</tbody></table>`;
}

// ---------- mapa de provincias (cuadrícula) ----------
// [ine, fila, columna]
const TILES = [['15',0,1],['27',0,2],['33',0,3],['39',0,4],['48',0,5],['20',0,6],['31',0,7],['22',0,8],['25',0,9],['17',0,10],
  ['36',1,1],['32',1,2],['24',1,3],['34',1,4],['09',1,5],['01',1,6],['26',1,7],['50',1,8],['43',1,9],['08',1,10],
  ['49',2,2],['47',2,3],['40',2,4],['42',2,5],['19',2,6],['44',2,7],['12',2,8],['07',2,10],
  ['37',3,2],['05',3,3],['28',3,4],['16',3,5],['46',3,6],
  ['10',4,2],['45',4,4],['02',4,5],['03',4,6],
  ['06',5,2],['13',5,4],['23',5,5],['30',5,6],
  ['21',6,2],['41',6,3],['14',6,4],['18',6,5],['04',6,6],
  ['11',7,3],['29',7,4],['52',7,5],['38',7,8],['35',7,9],
  ['51',8,3]];

async function renderMap() {
  await cargaSim();
  const i = +$('#map-r').value;
  const e = SIM[i], x = state.d.elecciones[i];
  $('#map-out').textContent = `${mesCompleto[x.mes]} de ${x.anio}`;
  $('#h-map').textContent = `Lista más votada por provincia · ${mesCompleto[x.mes]} de ${x.anio}`;
  const info = {};
  e.prov.forEach((p) => {
    const orden = Object.entries(p.v).sort((a, b) => b[1] - a[1]);
    info[p.i] = { orden, p };
  });
  const nombres = Object.fromEntries(state.d.provincias.map((p) => [p.ine, p.nombre]));
  const gan = {};
  const celdas = TILES.map(([ine, r, c]) => {
    const f = info[ine]; if (!f) return '';
    const [k, v] = f.orden[0]; const v2 = f.orden[1]?.[1] || 0;
    const col = e.listas[k][1]; gan[k] = (gan[k] || 0) + 1;
    const marg = (100 * (v - v2)) / f.p.n;
    const top = f.orden.slice(0, 3).map(([kk, vv]) => `${e.listas[kk][0]} ${nf2.format((100 * vv) / f.p.n)} %`).join(' · ');
    const t = `${nombres[ine]}: ${e.listas[k][0]} (+${nf1.format(marg)} pts sobre la segunda). ${top}`;
    return `<div class="tile" style="grid-row:${r + 1};grid-column:${c};background:${col}" title="${t.replace(/"/g, '&quot;')}"><span>${nombres[ine].split('/')[0]}</span><small>${nf1.format((100 * v) / f.p.n)} %</small></div>`;
  }).join('');
  $('#map').innerHTML = celdas;
  $('#map-leg').innerHTML = Object.entries(gan).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `<span class="chip" style="--c:${e.listas[k][1]};cursor:default"><i></i>${e.listas[k][0]} <b>${n}</b></span>`).join('');
  $('#tab-map').innerHTML = `<table><thead><tr><th>Provincia</th><th>Más votada</th><th>% votos válidos</th><th>Segunda</th><th>%</th></tr></thead><tbody>${
    e.prov.map((p) => { const o = Object.entries(p.v).sort((a, b) => b[1] - a[1]); const s2 = o[1];
      return `<tr><td>${nombres[p.i]}</td><td>${e.listas[o[0][0]][0]}</td><td>${nf2.format(100 * o[0][1] / p.n)} %</td><td>${s2 ? e.listas[s2[0]][0] : '—'}</td><td>${s2 ? nf2.format(100 * s2[1] / p.n) + ' %' : '—'}</td></tr>`; }).join('')}</tbody></table>`;
}

function pintarBar(clave, id, data, options) {
  const c = state.charts[clave];
  if (c) { c.destroy(); }
  state.charts[clave] = new Chart($('#' + id), { type: 'bar', data, options });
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
  $('#p-sim').hidden = t !== 'sim';
  $('#p-map').hidden = t !== 'map';
  if (t === 'map') { renderMap().catch(() => { const el = $('#error'); el.hidden = false; el.textContent = 'No se han podido cargar los datos.'; }); return; }
  if (t === 'sim') { cargaSim().then(renderSim).catch(() => { const el = $('#error'); el.hidden = false; el.textContent = 'No se han podido cargar los datos del simulador.'; }); return; }
  if (t === 'esc') renderHemi();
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
  const sh = $('#sel-hemi');
  sh.innerHTML = d.elecciones.map((e) => `<option value="${e.id}">${mesCompleto[e.mes]} de ${e.anio}</option>`).join('');
  sh.value = d.elecciones[d.elecciones.length - 1].id;
  sh.addEventListener('change', renderHemi);
  $('#map-r').max = d.elecciones.length - 1; $('#map-r').value = d.elecciones.length - 1;
  $('#map-r').addEventListener('input', renderMap);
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
