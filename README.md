# Polítika: El Mando

Simulador de gestión pública de Colombia. Se puede gobernar cualquiera de los 1.103 municipios DIVIPOLA, un departamento, Bogotá D.C. o la Presidencia, con cifras oficiales y fuente visible.

Demo: https://politika-mando.apps.grok.bot

## Cómo correrlo

Hace falta Node.js 20 o superior.

```bash
npm install
npm run dev
```

El servidor de desarrollo queda en `http://127.0.0.1:4173`.

```bash
npm run build
npm run preview
```

`npm run dev` y `npm run build` parten los datos de juego en `public/data/play/`. Esa carpeta no se versiona.

Para regenerar el catálogo desde las fuentes oficiales:

```bash
python3 scripts/etl.py
```

## Qué hay en el juego

- Mapa nacional y mapa de cada departamento, con los municipios DIVIPOLA.
- Mapa de cada municipio con veredas del DANE, comunas o localidades donde hay capa, y barrios, cargados por código DIVIPOLA. Al alejar se ven las comunas; al acercar, los barrios.
- Ciudad viva de la cabecera: calles, huellas, hitos y obras.
- Crisis y problemas de gestión tomados de registros públicos del municipio. Si no hay emergencia natural documentada, el juego muestra problemas sociales o fiscales con su fuente.
- Las cifras oficiales llevan fuente y año. Si un indicador falta, la ficha lo marca como estimado. No se inventan datos.

## Fuentes y licencias

El código de este repositorio está bajo licencia MIT. Los datos, mapas, fotos y huellas conservan la licencia de su fuente.

| Fuente | Uso | Licencia o condición |
| --- | --- | --- |
| [DANE DIVIPOLA](https://www.datos.gov.co/resource/gdxc-w37w.json) | Municipios y departamentos | Datos abiertos del DANE, con atribución |
| [DANE, proyecciones municipales 2018-2042](https://www.dane.gov.co/) | Población | Datos abiertos del DANE, con atribución |
| [ART, municipios PDET](https://www.datos.gov.co/resource/idrk-ba8y.json) | Marca PDET | Datos abiertos, con atribución |
| [Contraloría, Ley 617](https://www.datos.gov.co/resource/vztn-viv4.json) | Categoría y tope de funcionamiento | Datos abiertos, con atribución |
| [INS, IRCA](https://www.datos.gov.co/resource/nxt2-39c3.json) | Calidad del agua | Datos abiertos, con atribución |
| [DNP, desempeño municipal y ejecución fiscal](https://www.dnp.gov.co/) | MDM, OEC y SGP | Datos abiertos del DNP, con atribución |
| [SECOP II](https://www.datos.gov.co/resource/jbjy-vk9h.json) | Contratos | Datos abiertos, con atribución |
| [UNGRD, emergencias 2019-2025](https://www.datos.gov.co/) | Crisis naturales documentadas | Datos abiertos, con atribución |
| [DANE, nivel de referencia de veredas 2025](https://portalgis.dane.gov.co/) | Veredas y demás polígonos rurales del municipio | Datos abiertos del DANE, con atribución |
| Alcaldías y catastros de Bogotá, Medellín, Cali, Barranquilla, Bucaramanga, Pereira, Manizales, Cartagena y Armenia | Barrios, comunas y localidades oficiales de esas ciudades | Datos abiertos de cada entidad, con atribución |
| Alcaldía de Cartago, POT 2013, plano 13 | Lista oficial de 213 barrios, urbanizaciones, condominios y sectores, con su comuna | Documento público de la alcaldía, con atribución |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Barrios de los demás municipios, y comunas donde no hubo capa oficial | [ODbL](https://opendatacommons.org/licenses/odbl/). © colaboradores de OpenStreetMap |
| Overture Maps, divisions | Barrios cuyo nombre no estaba ya en el municipio | Según la fuente de cada elemento; en su mayoría OSM, ODbL |
| Wikidata | Puntos de barrio con coordenadas | CC0 |
| [geoBoundaries](https://www.geoboundaries.org/), fuente IGAC/DANE | Límites ADM1 y ADM2 | CC BY 4.0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Calles, ríos, colegios, hospitales y lugares | [ODbL](https://opendatacommons.org/licenses/odbl/). © colaboradores de OpenStreetMap |
| Google Open Buildings v3 | Huellas de edificios | CC BY 4.0 y ODbL, según el archivo de origen |
| Microsoft Building Footprints | Huellas de edificios | CDLA Permissive 2.0 |
| Wikimedia Commons | Fotos de referencia de los hitos | Cada sprite conserva el autor y la licencia de su foto, en general CC BY o CC BY-SA |

Atribución de OpenStreetMap: los mapas de ciudad y los barrios que no tienen capa oficial usan datos © colaboradores de OpenStreetMap, disponibles bajo la Open Database License.

Atribución de veredas: DANE, Nivel de referencia de veredas 2025. Los barrios y las comunas oficiales citan a la alcaldía o al catastro de cada ciudad en el mapa. Las comunas de Cartago y de otras ciudades sin capa oficial descargada citan OpenStreetMap, ODbL. Si un municipio no tiene barrios en esas fuentes, el mapa dice «sin datos de barrios» y no dibuja un límite inventado. En Cartago, la lista del POT 2013 nombra 213 barrios; los que no tienen geometría se ubican en su comuna y no reciben un polígono inventado. Guanábano, en Cartago, es centro poblado 76147012 y no se muestra como vereda.

Atribución de Commons: los hitos pintados citan la foto de referencia, el autor y la licencia en `src/game/cityLandmarks.ts` y en `public/sprites/hitos/manifest.json`. El sprite es un dibujo a partir de esa referencia, no un calco de la foto.

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md). Todo dato nuevo tiene que citar fuente. No se inventan cifras, emergencias ni fotos.
