#!/usr/bin/env python3
"""Agrupa las candidaturas (cabecera nacional del ministerio) en 'familias' que se siguen entre elecciones.

BORRADOR EDITORIAL: las reglas de abajo son decisiones nuestras (p. ej. unir CiU/CDC/JxCAT o Podemos/UP/Sumar).
Se pueden cambiar sin tocar nada más: edita REGLAS y vuelve a ejecutar.

Uso: python3 equivalencias.py <carpeta_out>
"""
import re, sys, unicodedata
from pathlib import Path
import pandas as pd

out = Path(sys.argv[1])
r = pd.read_csv(out / 'resultados_provincia.csv', dtype={'prov_ine': str})
c = pd.read_csv(out / 'candidaturas.csv')


def n(s):
    s = unicodedata.normalize('NFKD', str(s))
    s = ''.join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r'[\s\.\']', '', s).upper()


# (familia, nombre visible, regex sobre SIGLAS normalizadas, regex opcional sobre DENOMINACIÓN normalizada, nota)
REGLAS = [
    ('PSOE', 'PSOE', r'PSOE(-PROGR.*)?', None, 'Incluye PSOE-Progresistas (2000).'),
    ('PP', 'AP / PP', r'AP|CD|AP-PDP|AP-PDP-PL|PP', r'.*(POPULAR|DEMOCRATICA|DEMOCRACIA).*', 'AP (1977), Coalición Democrática (1979), AP-PDP (1982), AP-PDP-PL (1986) y PP desde 1989.'),
    ('UCD', 'UCD', r'UCD', None, ''),
    ('IU', 'PCE / IU', r'PCE|IU|IU-LV|IU-UPEC', r'.*(COMUNISTA|IZQUIERDA UNIDA|IZQUIERDA PLURAL|UNIDAD POPULAR).*', 'PCE (1977-82), IU (1986-2015). En 2016-2019 IU va dentro de Unidas Podemos (ver familia UP).'),
    ('UP', 'Podemos / Unidas Podemos / Sumar', r'PODEMOS.*|ECP.*|ENCOMU.*|SUMAR.*|MAREA.*', r'.*(PODEMOS|COMU|SUMAR|MAREA).*', 'Familia editorial: Podemos y sus confluencias (2015-2019) y Sumar (2023).'),
    ('MASPAIS', 'Más País', r'MASPAIS.*', None, ''),
    ('CS', "Ciudadanos", r"C'S|CS", None, ''),
    ('VOX', 'Vox', r'VOX', None, ''),
    ('UPYD', 'UPyD', r'UPYD', None, ''),
    ('CIU', 'CiU / CDC / JxCat', r'CIU|CDC|DL|JXCAT.*|PDPC|UDC-IDCC', r'.*(CONVERG|CATALUNYA|UNIO|LIBERTAT|JUNTS|PACTE).*', 'Familia editorial: PDPC (1977) y UDC-IDCC (1977), CiU (1979-2011), DL (2015), CDC (2016), JxCat (2019-). Es una elección nuestra.'),
    ('ERC', 'ERC', r'ERC.*|ESQUERRA|ERFN', None, 'Incluye ERC-CatSí, ERC-Sobiranistes, ERC-Front Nacional (1979).'),
    ('PNV', 'PNV', r'PNV|EAJ-PNV', None, ''),
    ('ABERTZALE', 'HB / Amaiur / EH Bildu', r'HB|AMAIUR|EHBILDU', None, 'Familia editorial: izquierda abertzale. EA y EE se tratan aparte.'),
    ('EA', 'EA', r'EA|EA-EUE', None, ''),
    ('EE', 'Euskadiko Ezkerra', r'EE', None, ''),
    ('CC', 'CC / Coalición Canaria', r'CC.*|AIC', r'.*(CANARI).*', 'Incluye AIC (1986-89), CC-PNC, CC-NC-PNC, CCa-PNC.'),
    ('BNG', 'BNG', r'BNG', None, ''),
    ('PA', 'PA / Andalucistas', r'PSA-PA|PA', r'.*ANDALUC.*', ''),
    ('PAR', 'PAR', r'PAR', None, ''),
    ('CHA', 'CHA', r'CHA', None, ''),
    ('UV', 'Unión Valenciana', r'UV', None, ''),
    ('CDS', 'CDS', r'CDS', None, ''),
    ('COMPROMIS', 'Compromís', r'COMPROMIS.*|MESCOMPROM.*', None, ''),
    ('NABAI', 'Nafarroa Bai / Geroa Bai', r'NA-?BAI|GBAI', None, ''),
    ('UPN', 'UPN', r'NA\+|U\.?P\.?N', None, 'Incluye Navarra Suma (2019), coalición con Cs y PP.'),
    ('PRC', 'PRC', r'PRC', None, ''),
    ('TERUEL', 'Teruel Existe', r'.*TERUELEXI.*', None, ''),
    ('FAC', 'Foro Asturias', r'FAC', None, ''),
    ('CUP', 'CUP', r'CUP.*', None, ''),
    ('ICV', 'IC-V', r'IC-V', None, ''),
    ('PSPUS', 'PSP-US', r'PSP-US', None, ''),
    ('CG', 'Coalición Galega', r'CG', None, ''),
    ('UPC', 'Unión del Pueblo Canario', r'C-UPC', None, ''),
    ('UN', 'Unión Nacional', r'UN', r'.*UNION NACIONAL.*', ''),
    ('CAIC', 'CAIC', r'CAIC', None, ''),
    ('ECFED', 'EC-FED', r'EC-FED', None, ''),
    ('INDEP', 'Candidatura Independiente de Centro', r'INDEP', None, ''),
]


GUARDAS = {  # evita que siglas genéricas casen con partidos de otro tipo
    'PAR': r'.*ARAGON.*', 'EA': r'.*EUSKO ALKARTASUNA.*', 'CG': r'.*GALEGA.*', 'EE': r'.*EUSKADI.*',
    'CS': r'.*CIUDADAN.*', 'UV': r'.*VALENCI.*', 'CHA': r'.*ARAGONES.*', 'CDS': r'.*CENTRO DEMOCRATICO.*',
    'PRC': r'.*REGIONALISTA.*', 'FAC': r'.*FORO.*', 'CUP': r'.*(UNITAT|UNIDAD).*', 'ICV': r'.*INICIATIVA.*',
    'ERC': r'.*ESQUERRA REPUBLICANA.*', 'PNV': r'.*(NACIONALISTA VASCO|EUZKO).*',
    'ABERTZALE': r'.*(HERRI|BILDU|AMAIUR|BATASUNA|ABERTZALE).*', 'PSOE': r'.*SOCIALISTA.*',
    'VOX': r'.*VOX.*', 'UPYD': r'.*UNION PROGRESO.*', 'BNG': r'.*GALEGO.*', 'UCD': r'.*UNION DE CENTRO.*',
    'COMPROMIS': r'.*COMPROM.*', 'NABAI': r'.*(BAI).*', 'UPN': r'.*(NAVARR).*', 'MASPAIS': r'.*MAS PAIS.*',
}


def nd(s):
    s = unicodedata.normalize('NFKD', str(s))
    s = ''.join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r'\s+', ' ', re.sub(r"[\.']", '', s)).strip().upper()


def familia(sig, den):
    s, d = n(sig), nd(den)
    for fam, _, rs, rd, _ in REGLAS:
        rd = rd or GUARDAS.get(fam)
        if re.fullmatch(rs.upper(), s) and (rd is None or re.fullmatch(rd.upper(), d)):
            return fam
    return None


cab = c.set_index(['eleccion', 'cand'])
g = r.groupby(['eleccion', 'cab_nac'], as_index=False).agg(votos=('votos', 'sum'), votos_cera=('votos_cera', 'sum'), escanos=('escanos', 'sum'))
sig, den = [], []
for e, k in zip(g.eleccion, g.cab_nac):
    if (e, k) in cab.index:
        sig.append(cab.loc[(e, k), 'siglas']); den.append(cab.loc[(e, k), 'denominacion'])
    else:
        sig.append('?'); den.append('?')
g['siglas'], g['denominacion'] = sig, den
g['familia'] = [familia(s, d) for s, d in zip(g.siglas, g.denominacion)]

sin = g[g.familia.isna() & (g.escanos > 0)]
print('GRUPOS CON ESCAÑOS SIN FAMILIA (revisar):', len(sin))
print(sin[['eleccion', 'siglas', 'denominacion', 'escanos']].to_string())

g[['eleccion', 'cab_nac', 'siglas', 'denominacion', 'familia']].to_csv(out / 'grupos_familia.csv', index=False, encoding='utf-8')

# solo familias que alguna vez han tenido escaños
con_esc = set(g[g.escanos > 0].familia.dropna())
g['en_familia_con_representacion'] = g.familia.isin(con_esc)
fam = pd.DataFrame([(f, nom, nota) for f, nom, _, _, nota in REGLAS if f in con_esc], columns=['familia', 'nombre', 'nota'])
fam.to_csv(out / 'familias.csv', index=False, encoding='utf-8')
g2 = g[g.en_familia_con_representacion].drop(columns=['en_familia_con_representacion'])
g2.sort_values(['eleccion', 'escanos'], ascending=[True, False]).to_csv(out / 'resultados_familia_eleccion.csv', index=False, encoding='utf-8')

tot = g2.groupby('eleccion')['escanos'].sum()
print('escaños asignados a familias por elección:', tot.to_dict())
print('familias:', len(fam))
print(g.groupby('familia').escanos.sum().sort_values(ascending=False).to_string())
