#!/usr/bin/env python3
"""Genera public/data/simulador.json: votos por lista y provincia para simular otros sistemas electorales.
Una «lista» es una familia de partidos (si la tiene) o, si no, la candidatura agrupada por el ministerio en esa elección.
Uso: python3 pipeline/make_sim.py data public/data
"""
import sys, json, colorsys, hashlib
from pathlib import Path
import pandas as pd

data, dest = Path(sys.argv[1]), Path(sys.argv[2])
rp = pd.read_csv(data / 'resultados_provincia.csv', dtype={'prov_ine': str})
pp = pd.read_csv(data / 'participacion_provincia.csv', dtype={'prov_ine': str})
gf = pd.read_csv(data / 'grupos_familia.csv', keep_default_na=False, na_values=[''])
fam = pd.read_csv(data / 'familias.csv')
hist = json.load(open(dest / 'historico.json', encoding='utf-8'))
color_f = {f['id']: f['color'] for f in hist['familias']}
nom_f = {f['id']: f['nombre'] for f in hist['familias']}
con = set(fam.familia)

gf['lista'] = [f if (isinstance(f, str) and f in con) else f'{e}:{k}' for e, k, f in zip(gf.eleccion, gf.cab_nac, gf.familia)]
def nombre_lista(f, s, d, k):
    if isinstance(f, str) and f in con:
        return nom_f[f]
    if isinstance(s, str) and s.strip():
        return s.strip()
    return d.strip() if isinstance(d, str) and d.strip() else f'Lista {k}'


gf['nombre'] = [nombre_lista(f, s, d, k) for f, s, d, k in zip(gf.familia, gf.siglas, gf.denominacion, gf.cab_nac)]
m = {(e, k): (l, n, f if isinstance(f, str) and f in con else None) for e, k, l, n, f in zip(gf.eleccion, gf.cab_nac, gf.lista, gf.nombre, gf.familia)}


def color(lid, fid):
    if fid:
        return color_f[fid]
    h = int(hashlib.md5(lid.encode()).hexdigest()[:6], 16) % 360 / 360
    r, g, b = colorsys.hls_to_rgb(h, 0.55, 0.28)  # apagado: son listas pequeñas sin familia
    return '#%02x%02x%02x' % (int(r * 255), int(g * 255), int(b * 255))


rp['lista'] = [m[(e, k)][0] for e, k in zip(rp.eleccion, rp.cab_nac)]
out = []
for e, g in rp.groupby('eleccion'):
    meta = {}
    for k in g.cab_nac.unique():
        lid, nom, fid = m[(e, k)]
        meta[lid] = [nom, color(lid, fid), 1 if fid else 0]
    real = g.groupby('lista')['escanos'].sum()
    nac = g.groupby('lista')['votos'].sum()
    provs = []
    for ine, gp in g.groupby('prov_ine'):
        pr = pp[(pp.eleccion == e) & (pp.prov_ine == ine)].iloc[0]
        validos = int(pr.blancos + pr.votos_cand)
        v = gp.groupby('lista')['votos'].sum()
        v = v[v >= 0.003 * validos]  # listas por debajo del 0,3 % provincial no influyen en ningún sistema simulado
        rs = gp.groupby('lista')['escanos'].sum()
        provs.append(dict(i=ine, s=int(pr.escanos), n=validos, b=int(pr.blancos), v={k: int(x) for k, x in v.items()},
                          r={k: int(x) for k, x in rs.items() if x > 0}))
    validos_nac = int(pp[pp.eleccion == e][['blancos', 'votos_cand']].sum().sum())
    out.append(dict(id=e, validos=validos_nac, listas=meta, real={k: int(x) for k, x in real.items() if x > 0},
                    nac={k: int(x) for k, x in nac.items() if x >= 0.0005 * validos_nac}, prov=provs))
(dest / 'simulador.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('bytes', (dest / 'simulador.json').stat().st_size)
