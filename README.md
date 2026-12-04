# Histórico de elecciones generales (1977-2023)

Web estática con la evolución de **escaños, votos y participación (14:00, 18:00 y final)** de las 16 elecciones
generales al Congreso, con datos oficiales del Ministerio del Interior. Se publica en Cloudflare (Workers con assets estáticos).

## Qué hay
- `public/` — la web (HTML + JS sin framework, Chart.js 4 incluido en `public/vendor/`). Sin dependencias en tiempo de ejecución.
- `public/data/historico.json` — datos que consume la web (se genera, ver abajo).
- `data/` — CSV limpios: `elecciones`, `participacion_provincia`, `resultados_provincia`, `candidaturas`, `familias`, `resultados_familia_eleccion`, `cera_sin_asignar`.
- `public/data/simulador.json` — votos por lista y provincia para la pestaña «¿Y si…?».
- `public/js/sim.js` — motor de simulación (D'Hondt, Sainte-Laguë, Hare, Droop, umbrales, circunscripción única, «el ganador se lo lleva todo», índice de Gallagher).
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
python3 pipeline/make_sim.py data public/data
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

## Simulador («¿Y si…?»)
Reparte los votos reales con otras reglas. Con provincias, D'Hondt y umbral del 3 % reproduce exactamente los escaños reales en 15 de las 16 elecciones;
en 1977 difiere en un escaño (Santa Cruz de Tenerife) por una causa que no hemos podido aclarar. Es hipotético: no modela voto útil ni cambios en las candidaturas.
El «ganador se lo lleva todo» es una aproximación al colegio electoral de EE. UU., no su réplica. No se simulan Reino Unido, Alemania, Francia ni Irlanda por falta de datos.

## Pendiente
Mapa por provincia con ganador, comparador entre dos elecciones y participación solo de residentes (necesita los ZIP de mesas).

## Novedades
- **Escaños y votos**: «Hemiciclo» es una pestaña más junto a Escaños, Votos y %, con selector de elección. Al pasar el ratón por un partido: escaños, votos y % de votos válidos.
- **¿Y si…?**: hemiciclo simulado con la línea de mayoría (176), tooltip por partido y, en el hueco central, el resultado real en versión simplificada (anillo).
- **Provincias**: mapa real de las 52 provincias (Canarias en recuadro, Ceuta y Melilla con círculo), deslizador de elección y modal al pulsar una provincia con participación, votos, escaños, listas y la serie histórica del ganador.
- Geometría: paquete npm `es-atlas` (MIT), convertida a SVG con `pipeline/make_mapa.mjs` (requiere `npm i es-atlas topojson-client d3-geo`). `make_sim.py` añade escaños reales y blancos por provincia.
- **Provincias**: el modal y el bocadillo del mapa muestran escaños por lista y los que aporta la provincia (con su peso sobre 350).
- **Comparar**: pestaña para comparar dos elecciones (participación, votos, % y escaños por partido, con diferencias).
