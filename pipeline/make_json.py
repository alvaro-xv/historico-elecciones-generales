#!/usr/bin/env python3
"""Genera public/data/historico.json a partir de los CSV de data/.
Uso: python3 pipeline/make_json.py data public/data/historico.json <Elecciones-Congreso.xlsx>
"""
import sys, json, colorsys, re
from pathlib import Path
import pandas as pd

data, dest, xlsx = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
el = pd.read_csv(data / 'elecciones.csv')
pt = pd.read_csv(data / 'participacion_provincia.csv', dtype={'prov_ine': str})
fam = pd.read_csv(data / 'familias.csv')
rf = pd.read_csv(data / 'resultados_familia_eleccion.csv')

MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
elecciones = []
for r in el.itertuples():
    anio, mes = map(int, r.eleccion.split('-'))
    nz = lambda x: None if pd.isna(x) else round(float(x), 2)
    elecciones.append(dict(id=r.eleccion, anio=anio, mes=MESES[mes - 1], fecha=r.fecha,
                           censo=int(r.censo_escrutinio), votantes=int(r.votantes), blancos=int(r.blancos), nulos=int(r.nulos),
                           validos=int(r.blancos + r.votos_cand), p14=nz(r.part_14h_pct), p18=nz(r.part_18h_pct), pf=nz(r.part_final_pct)))
validos = {e['id']: e['validos'] for e in elecciones}

# provincias (nombres del Excel)
df = pd.read_excel(xlsx, header=3, nrows=0)
provs = []
for c in df.columns:
    m = re.match(r'^(\d+) - (.+)$', str(c))
    if m:
        provs.append(dict(ine=f'{int(m.group(1)):02d}', nombre=m.group(2)))
part_prov = {}
for r in pt.itertuples():
    nz = lambda x: None if pd.isna(x) else round(float(x), 2)
    part_prov.setdefault(r.prov_ine, {})[r.eleccion] = [nz(r.part_14h_pct), nz(r.part_18h_pct), nz(r.part_final_pct)]

# colores: los 8 principales usan la paleta validada (tonos para fondo oscuro); el resto, un tono fijo propio
PRINCIPAL = {'PP': '#338ced', 'CS': '#e76624', 'UCD': '#00a888', 'CIU': '#d28e05', 'IU': '#e24d8b', 'VOX': '#0aac23', 'UP': '#9887ef', 'PSOE': '#eb6263'}
tot = rf.groupby('familia')['escanos'].sum().sort_values(ascending=False)
orden = list(tot.index)
familias, extra = [], 0
for f in orden:
    row = fam[fam.familia == f].iloc[0]
    if f in PRINCIPAL:
        color, principal = PRINCIPAL[f], True
    else:
        h = (0.07 + extra * 0.381966) % 1
        rr, gg, bb = colorsys.hls_to_rgb(h, 0.62, 0.45)
        color, principal = '#%02x%02x%02x' % (int(rr * 255), int(gg * 255), int(bb * 255)), False
        extra += 1
    familias.append(dict(id=f, nombre=row.nombre, nota=(row.nota if isinstance(row.nota, str) else ''), color=color,
                         principal=principal, escanos_total=int(tot[f])))
# los principales, por total de escaños
familias.sort(key=lambda x: (not x['principal'], -x['escanos_total']))

resultados = {}
agg = rf.groupby(['familia', 'eleccion'], as_index=False)[['escanos', 'votos', 'votos_cera']].sum()  # varias listas de una misma familia en una elección se suman
for r in agg.itertuples():
    resultados.setdefault(r.familia, {})[r.eleccion] = dict(e=int(r.escanos), v=int(r.votos), c=int(r.votos_cera))

out = dict(elecciones=elecciones, provincias=provs, part_prov=part_prov, familias=familias, resultados=resultados)
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('familias', len(familias), 'principales', sum(f['principal'] for f in familias), 'bytes', dest.stat().st_size)
