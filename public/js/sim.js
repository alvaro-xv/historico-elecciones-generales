// Motor de simulación de sistemas electorales. Funciones puras, sin DOM.

// reparte `n` escaños entre listas {id: votos} con un método de divisores o de resto mayor
export function reparto(votos, n, metodo) {
  const ids = Object.keys(votos).filter((k) => votos[k] > 0);
  const out = Object.fromEntries(ids.map((k) => [k, 0]));
  if (!ids.length || n <= 0) return out;
  if (metodo === 'hare' || metodo === 'droop') {
    const total = ids.reduce((a, k) => a + votos[k], 0);
    const cuota = metodo === 'hare' ? total / n : Math.floor(total / (n + 1)) + 1;
    let usados = 0;
    const resto = {};
    for (const k of ids) { out[k] = Math.floor(votos[k] / cuota); usados += out[k]; resto[k] = votos[k] - out[k] * cuota; }
    // si Droop reparte de más (no debería), se recorta quitando a los de menor resto
    const orden = [...ids].sort((a, b) => resto[b] - resto[a] || votos[b] - votos[a]);
    for (let i = 0; usados < n; i++, usados++) out[orden[i % orden.length]]++;
    return out;
  }
  const div = metodo === 'sainte' ? (s) => 2 * s + 1 : (s) => s + 1; // D'Hondt: v/(s+1); Sainte-Laguë: v/(2s+1)
  for (let i = 0; i < n; i++) {
    let mejor = null, mv = -1;
    for (const k of ids) {
      const q = votos[k] / div(out[k]);
      if (q > mv || (q === mv && votos[k] > votos[mejor])) { mv = q; mejor = k; }
    }
    out[mejor]++;
  }
  return out;
}

const filtraUmbral = (v, total, pct) => {
  if (!pct) return { ...v };
  const o = {};
  for (const k in v) if (100 * v[k] / total >= pct) o[k] = v[k];
  return o;
};

// elec: un elemento de simulador.json.  cfg: { tipo, metodo, umbral }
//  tipo: 'prov' (por provincia, escaños reales de cada una) | 'nac' (circunscripción única de 350) | 'ganador' (el más votado se lleva todo en cada provincia)
export function simula(elec, cfg) {
  const res = {};
  const suma = (k, n) => { res[k] = (res[k] || 0) + n; };
  if (cfg.tipo === 'nac') {
    const v = filtraUmbral(elec.nac, elec.validos, cfg.umbral);
    const r = reparto(v, 350, cfg.metodo);
    for (const k in r) if (r[k]) suma(k, r[k]);
  } else if (cfg.tipo === 'ganador') {
    for (const p of elec.prov) {
      const v = filtraUmbral(p.v, p.n, cfg.umbral);
      const k = Object.keys(v).sort((a, b) => v[b] - v[a])[0];
      if (k) suma(k, p.s);
    }
  } else {
    for (const p of elec.prov) {
      const v = filtraUmbral(p.v, p.n, cfg.umbral);
      const r = reparto(v, p.s, cfg.metodo);
      for (const k in r) if (r[k]) suma(k, r[k]);
    }
  }
  return res;
}

// índice de desproporcionalidad de Gallagher: raíz de la mitad de la suma de cuadrados de (% votos − % escaños)
export function gallagher(elec, escanos) {
  const tot = Object.values(escanos).reduce((a, b) => a + b, 0) || 1;
  const ids = new Set([...Object.keys(elec.nac), ...Object.keys(escanos)]);
  const votosTot = Object.values(elec.nac).reduce((a, b) => a + b, 0);
  let s = 0;
  for (const k of ids) {
    const dv = 100 * (elec.nac[k] || 0) / votosTot, ds = 100 * (escanos[k] || 0) / tot;
    s += (dv - ds) ** 2;
  }
  return Math.sqrt(s / 2);
}
