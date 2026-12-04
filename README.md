# Histórico de elecciones generales (1977-2023)

Web estática con la evolución de **escaños, votos y participación (14:00, 18:00 y final)** de las 16 elecciones
generales al Congreso, con datos oficiales del Ministerio del Interior. Se publica en Cloudflare (Workers con assets estáticos).

## Qué hay
- `public/` — la web (HTML + JS sin framework, Chart.js 4 incluido en `public/vendor/`). Sin dependencias en tiempo de ejecución.
- `public/data/historico.json` — datos que consume la web (se genera, ver abajo).
- `data/` — CSV limpios: `elecciones`, `participacion_provincia`, `resultados_provincia`, `candidaturas`, `familias`, `resultados_familia_eleccion`, `cera_sin_asignar`.
- `pipeline/` — scripts que generan todo lo anterior desde las descargas oficiales.

## Probarla en local
```
cd public && python3 -m http.server 8811      # http://127.0.0.1:8811
# o con Cloudflare:  npm install && npm run dev
```

## Desplegar en Cloudflare
1. Sube el repo a GitHub.
2. En Cloudflare: *Workers & Pages → Create → Import a repository*, elige el repo. Comando de build: ninguno. Despliegue: `npx wrangler deploy` (el `wrangler.jsonc` ya apunta a `./public`).

## Regenerar los datos
1. Descarga de infoelectoral los ZIP «Superior al municipio» de cada convocatoria (área de descargas → Congreso) y el Excel de datos abiertos `Elecciones-Congreso.xlsx`.
2. Deja los ZIP en una carpeta `raw/` y ejecuta:
```
python3 pipeline/build.py raw Elecciones-Congreso.xlsx data
python3 pipeline/equivalencias.py data
python3 pipeline/make_json.py data public/data/historico.json Elecciones-Congreso.xlsx
```
Requiere Python 3 con `pandas` y `openpyxl`.

## Criterios y limitaciones
- **Participación:** la final es la definitiva oficial (censo y votantes con CERA). Los avances de las 14:00 y las 18:00 se calculan sobre el censo total.
  No es comparable con la participación provisional de la noche electoral, que excluye el CERA y sale unos 4 puntos más alta.
  Los avances de 1977 no existen y los provinciales de 1979 parecen redondeados al punto.
- **Familias de partidos:** unen marcas sucesivas de un mismo espacio (AP/PP, PCE/IU, Podemos/Unidas Podemos/Sumar, CiU/CDC/JxCat, HB/Amaiur/EH Bildu…).
  Es una **decisión editorial**, editable en `pipeline/equivalencias.py` (lista `REGLAS`). Solo se muestran familias que han tenido representación alguna vez.
- **CERA:** los votos CERA por partido vienen del Excel de datos abiertos y faltan casi por completo en 2015. No se muestran en la web todavía.
- No incluye las elecciones del 29 de noviembre de 2026.

## Pendiente
Mapa por provincia con ganador, votos por escaño, comparador entre dos elecciones y simuladores de otros sistemas electorales.
