#!/usr/bin/env python3
"""Construye el conjunto de datos limpio de Elecciones Generales (Congreso) 1977-2023.

Fuentes (oficiales, Ministerio del Interior / infoelectoral):
  - ZIP "Superior al municipio" de cada convocatoria (ficheros 02, 03, 07, 08)
  - Elecciones-Congreso.xlsx (datos abiertos): censo CER y votos CERA por provincia

Uso:  python3 build.py <carpeta_con_los_zip> <Elecciones-Congreso.xlsx> <carpeta_salida>
"""
import sys, re, zipfile, io, csv
from pathlib import Path
import pandas as pd

zips_dir, xlsx_path, out_dir = map(Path, sys.argv[1:4])
out_dir.mkdir(parents=True, exist_ok=True)


def lee(zf, prefijo):
    for n in zf.namelist():
        b = Path(n).name.upper()
        if b.startswith(prefijo) and b.endswith('.DAT'):
            return zf.read(n).decode('latin1').splitlines()
    return None


# ---------- ficheros del ministerio ----------
elecciones, candidaturas, prov_tot, prov_cand = [], [], [], []
for z in sorted(zips_dir.glob('*_TOTA.zip')) + sorted(zips_dir.glob('*_MESA.zip')):
    mm = re.search(r'-?02(\d{4})(\d{2})_(?:TOTA|MESA)', z.name)
    anio, mes = int(mm.group(1)), int(mm.group(2))
    eid = f'{anio}-{mes:02d}'
    zf = zipfile.ZipFile(z)
    f02, f03, f07, f08 = (lee(zf, p) for p in ('02', '03', '07', '08'))
    # f02: ... apertura(5) cierre(5) avance1(5) avance2(5)
    h = re.findall(r'\d\d:\d\d', f02[0]) if f02 else []
    for l in f03:
        l = l.rstrip()
        if len(l) < 232:
            continue
        candidaturas.append(dict(eleccion=eid, cand=int(l[8:14]), siglas=l[14:64].strip(), denominacion=l[64:214].strip(),
                                 cab_prov=int(l[214:220]), cab_ccaa=int(l[220:226]), cab_nac=int(l[226:232])))
    for l in f07:
        if len(l) < 172:
            continue
        ccaa, prov, dist = l[9:11], l[11:13], l[13]
        if dist != '9':
            continue
        r = dict(eleccion=eid, ccaa=ccaa, prov_ine=prov, ambito=l[14:64].strip(),
                 mesas=int(l[72:77]), censo_ine=int(l[77:85]), censo_escrutinio=int(l[85:93]),
                 avance1=int(l[109:117]), avance2=int(l[117:125]),
                 blancos=int(l[125:133]), nulos=int(l[133:141]), votos_cand=int(l[141:149]),
                 escanos=int(l[149:155]))
        if ccaa == '99' and prov == '99':
            r['ambito'] = 'ESPAÑA'
            elecciones.append(dict(eleccion=eid, fecha=None, apertura=h[0] if h else '', cierre=h[1] if h else '',
                                   hora_avance1=h[2] if h else '', hora_avance2=h[3] if h else '', **{k: r[k] for k in r if k not in ('eleccion', 'ccaa', 'prov_ine', 'ambito')}))
        elif prov != '99' and ccaa != '99':
            prov_tot.append(r)
    for l in f08:
        if len(l) < 33:
            continue
        ccaa, prov, dist = l[9:11], l[11:13], l[13]
        if dist != '9' or prov == '99' or ccaa == '99':
            continue
        prov_cand.append(dict(eleccion=eid, prov_ine=prov, cand=int(l[14:20]), votos=int(l[20:28]), escanos=int(l[28:33])))

cand = pd.DataFrame(candidaturas)
pt = pd.DataFrame(prov_tot)
pc = pd.DataFrame(prov_cand)
el = pd.DataFrame(elecciones)

# ---------- Excel: censo CER y votos CERA ----------
df = pd.read_excel(xlsx_path, header=3)
df['Fecha'] = pd.to_datetime(df['Fecha'])
provcols = [c for c in df.columns if re.match(r'^\d+ - ', str(c))]
fechas = {f: f'{f.year}-{f.month:02d}' for f in df['Fecha'].dropna().unique()}
el['fecha'] = el['eleccion'].map({v: pd.Timestamp(k).strftime('%Y-%m-%d') for k, v in fechas.items()})

cer_rows, cera_rows = [], []
for f, g in df.groupby('Fecha'):
    eid = f'{f.year}-{f.month:02d}'
    g = g.set_index('Descripción')
    for c in provcols:
        p = f"{int(c.split(' - ')[0]):02d}"
        cer_rows.append(dict(eleccion=eid, prov_ine=p, electores=int(g.loc['Electores', c]), electores_cer=int(g.loc['Electores CER', c]), votantes=int(g.loc['Votantes', c])))
    for desc, fila in g[g.index.str.startswith('Votos CERA (')].iterrows():
        key = desc[len('Votos CERA ('):-1]
        for c in provcols:
            v = fila[c]
            if pd.notna(v) and int(v) != 0:
                cera_rows.append(dict(eleccion=eid, prov_ine=f"{int(c.split(' - ')[0]):02d}", clave=key, votos_cera=int(v)))
cer = pd.DataFrame(cer_rows)
cera = pd.DataFrame(cera_rows)

# clave Excel "DENOMINACION - SIGLAS" -> candidatura (por denominación+siglas, con tolerancia a recortes del Excel)
import unicodedata
def norm(s):
    s = unicodedata.normalize('NFKD', str(s))
    s = ''.join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r'\s+', ' ', s).strip().upper()

cand['clave'] = cand.apply(lambda r: norm(f"{r.denominacion} - {r.siglas}"), axis=1)
cera['clave_n'] = cera['clave'].map(norm)
mapa = {}
def partir(k):
    d, _, sg = k.rpartition(' - ')
    return d, sg
for eid, g in cera.groupby('eleccion'):
    cs = cand[cand.eleccion == eid]
    claves = dict(zip(cs.clave, cs.cand))
    cs_pares = [(norm(r.denominacion), norm(r.siglas), r.cand) for r in cs.itertuples()]
    for k in g.clave_n.unique():
        if k in claves:
            mapa[(eid, k)] = claves[k]
            continue
        d, sg = partir(k)
        n = min(len(d), 20)
        pos = [c for (dd, ss, c) in cs_pares if ss.startswith(sg[:10]) and sg[:10] and dd[:n] == d[:n]]
        if len(pos) == 1:
            mapa[(eid, k)] = pos[0]
            continue
        pref = [c for kk, c in claves.items() if kk.startswith(k) or k.startswith(kk)]
        if len(pref) == 1:
            mapa[(eid, k)] = pref[0]
cera['cand'] = [mapa.get((e, k)) for e, k in zip(cera.eleccion, cera.clave_n)]
sin = cera[cera.cand.isna()]
cera_ok = cera.dropna(subset=['cand']).astype({'cand': int}).groupby(['eleccion', 'prov_ine', 'cand'], as_index=False)['votos_cera'].sum()

# ---------- ensamblado ----------
pt = pt.merge(cer, on=['eleccion', 'prov_ine'], how='left')
pt['electores_cera'] = pt['electores'] - pt['electores_cer']
pt['votantes'] = pt['blancos'] + pt['nulos'] + pt['votos_cand']
pt['part_final_pct'] = (100 * pt['votantes'] / pt['censo_escrutinio']).round(3)
pt['part_14h_pct'] = (100 * pt['avance1'] / pt['censo_escrutinio']).round(3).where(pt['avance1'] > 0)
pt['part_18h_pct'] = (100 * pt['avance2'] / pt['censo_escrutinio']).round(3).where(pt['avance2'] > 0)
pt = pt.drop(columns=['ccaa'])
pt = pt.sort_values(['eleccion','prov_ine'])
pt.to_csv(out_dir / 'participacion_provincia.csv', index=False, encoding='utf-8')

el['votantes'] = el['blancos'] + el['nulos'] + el['votos_cand']
for c, a in (('part_14h_pct', 'avance1'), ('part_18h_pct', 'avance2')):
    el[c] = (100 * el[a] / el['censo_escrutinio']).round(3).where(el[a] > 0)
el['part_final_pct'] = (100 * el['votantes'] / el['censo_escrutinio']).round(3)
el = el.sort_values('eleccion')
el.to_csv(out_dir / 'elecciones.csv', index=False, encoding='utf-8')

res = pc.merge(cand[['eleccion', 'cand', 'siglas', 'denominacion', 'cab_nac']], on=['eleccion', 'cand'], how='left')
res = res.merge(cera_ok, on=['eleccion', 'prov_ine', 'cand'], how='left')
res['votos_cera'] = res['votos_cera'].fillna(0).astype(int)
res['votos_residentes'] = res['votos'] - res['votos_cera']
res = res.sort_values(['eleccion','prov_ine','cand'])
res.to_csv(out_dir / 'resultados_provincia.csv', index=False, encoding='utf-8')
cand.drop(columns=['clave']).to_csv(out_dir / 'candidaturas.csv', index=False, encoding='utf-8')

# ---------- validaciones ----------
print('elecciones:', len(el), '| filas prov:', len(pt), '| filas resultados:', len(res))
print('escaños por elección:', res.groupby('eleccion')['escanos'].sum().to_dict())
chk = pt.merge(cer, on=['eleccion', 'prov_ine'], suffixes=('', '_x'))
print('votantes 07 vs Excel (dif máx):', (chk['votantes'] - chk['votantes_x']).abs().max())
print('censo 07 vs Excel (dif máx):', (chk['censo_escrutinio'] - chk['electores_x']).abs().max())
print('claves CERA sin casar:', len(sin), sin[['eleccion', 'clave']].drop_duplicates().head(15).to_string())
sin.drop(columns=['clave_n']).to_csv(out_dir / 'cera_sin_asignar.csv', index=False, encoding='utf-8')
print('votos CERA casados vs totales Excel:', cera_ok.votos_cera.sum(), cera.votos_cera.sum())
print('CERA sin asignar por elección:', sin.groupby('eleccion')['votos_cera'].sum().to_dict())
