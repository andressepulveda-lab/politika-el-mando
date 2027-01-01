# Polítika: El Mando — Barrios y veredas de Colombia

Subdivisión de los municipios en veredas (zona rural) y barrios (zona urbana). Todo sale de fuentes publicadas; no se dibujó ni se inventó ningún límite. Lo que falta queda marcado en `indice.json`.

Fecha de descarga: 1 de enero de 2027.

## Archivos

- `veredas/{DIVIPOLA}.geojson`: un archivo por municipio (1.122 archivos).
- `barrios/{DIVIPOLA}.geojson`: un archivo por municipio que tiene datos de barrios (333 archivos). Si un municipio no tiene archivo, es que no hay datos.
- `indice.json`: por código DIVIPOLA, número de veredas, número de barrios, polígonos y puntos, tipo de dato, fuente y estado.

## Veredas

Fuente: DANE, Nivel de referencia de veredas 2025 (Marco Geoestadístico Nacional), servicio `https://portalgis.dane.gov.co/mparcgis/rest/services/NIVEL_DE_REFERENCIA_DE_VEREDAS/Serv_CapasNivelReferenciaVeredas_2025/FeatureServer/1`. Son 32.916 polígonos.

Proceso: descarga en GeoJSON EPSG:4326, simplificación con mapshaper (`snap`, `-simplify 8% keep-shapes`, que conserva la topología y los límites compartidos), coordenadas redondeadas a 5 decimales (cerca de 1 m) y separación por `mpio_cdpmp`. Los vértices bajaron de 22,0 millones a 2,1 millones.

Campos: `codigo` (código de vereda de 9 dígitos), `nombre`, `categoria`, `divipola`, `municipio`, `departamento`, `area_ha`, `fuente_dato` (entidad, tipo y año que declara el DANE para esa vereda) y `fuente`.

`categoria` viene del DANE: VEREDA, CORREGIMIENTO, CODIGO POSTAL u OTRO. Se conservaron todos los polígonos, y el índice cuenta aparte las veredas propiamente dichas.

Cobertura sobre los 1.104 municipios del juego (1.103 municipios + San Andrés):
- Los 1.104 tienen archivo de veredas.
- 1.092 tienen al menos una entidad de categoría VEREDA. En total hay 32.694 veredas.
- 12 no tienen ninguna VEREDA en la fuente, solo corregimientos o códigos postales: Barranco de Loba 13074, Morales 13473, San Martín de Loba 13667, Bolívar (Cauca) 19100, Cereté 23162, Bajo Baudó 27077, Litoral de San Juan 27250, Nóvita 27491, Barrancas 44078, Tumaco 52835, Caimito 70124 y Leticia 91001. En el índice aparecen como `solo_corregimientos_o_codigos_postales`.
- Además hay 18 archivos de áreas no municipalizadas de Amazonas, Guainía y Vaupés, que vienen en la capa del DANE pero no están en la lista del juego. En el índice tienen `en_lista_juego: false`.

## Barrios

Primero van los datos oficiales de las ciudades que los publican. Para el resto se usa OpenStreetMap (extracto Geofabrik de Colombia, licencia ODbL).

Datos oficiales (polígonos):

| DIVIPOLA | Ciudad | Fuente | Barrios |
|---|---|---|---|
| 11001 | Bogotá | UAECD, Sector Catastral (solo sectores urbanos, tipo 0, y mixtos o de expansión, tipo 2; los rurales, tipo 1, son veredas) | 1.091 |
| 05001 | Medellín | Alcaldía de Medellín, Base Catastral, Límite Barrio_Vereda Catastral (solo indicador urbano U) | 267 |
| 76001 | Cali | IDESC Cali, Barrios y sectores (Acuerdo 0636 de 2026) | 342 |
| 08001 | Barranquilla | Alcaldía de Barranquilla, Barrios según POT (datos.gov.co qui6-qeux) | 181 |
| 68001 | Bucaramanga | Alcaldía de Bucaramanga, Barrios_Bucaramanga (ArcGIS) | 217 |
| 66001 | Pereira | Alcaldía de Pereira, Barrios del municipio (ArcGIS) | 486 |
| 17001 | Manizales | Alcaldía de Manizales, Límite de barrios (ArcGIS) | 115 |
| 13001 | Cartagena | Alcaldía de Cartagena, barrios oficiales (ArcGIS) | 198 |
| 63001 | Armenia | Alcaldía de Armenia, División urbano por barrios (ArcGIS) | 333 |

En estas 9 ciudades se usa solo la fuente oficial, sin mezclar OpenStreetMap. Se omitieron 8 polígonos sin nombre en Barranquilla, 38 sin nombre en Armenia y una astilla degenerada de Manizales.

OpenStreetMap, para los demás municipios:
- Polígonos: `boundary=administrative` con `admin_level` 9 o 10, o `place=neighbourhood/suburb/quarter`. Se excluyó `admin_level` 8 porque en Colombia suele ser comuna, vereda o corregimiento, y `admin_level` 7.
- Puntos: nodos `place=neighbourhood/suburb/quarter`. Se dejan como puntos; no se les dibuja un polígono.
- Se descartaron los elementos sin nombre y los que en el nombre dicen vereda, corregimiento, comuna, localidad, resguardo, UPZ, UPR, perímetro, cabecera, etc.
- Cada elemento se asigna al municipio del MGN (DANE 2025) que contiene su punto representativo.
- Si un punto repite el nombre de un polígono del mismo municipio, se omite.

Campos: `nombre`, `codigo` (si la fuente lo trae), `tipo` (`poligono` o `punto`), `categoria`, `divipola`, `fuente` y `osm_id`.

Cobertura sobre los 1.104 municipios del juego:
- 333 tienen algún dato de barrios: 9 con datos oficiales, 35 solo con polígonos de OSM, 84 con polígonos y puntos de OSM, y 205 solo con puntos de OSM.
- 771 no tienen datos de barrios en estas fuentes (`sin_datos`).
- En total hay 9.574 barrios: 4.890 polígonos y 4.684 puntos.

## Verificación

- Cartago 76147: 6 veredas (Cauca, Coloradas, La Grecia, Modín, Piedra de Moler y Zaragoza) y 49 barrios de OSM (7 polígonos y 42 puntos). Zaragoza aparece. Guanábano no está como vereda en la capa del DANE 2025 ni en la de 2024; figura como centro poblado (código 76147012), así que no se agregó.
- Alcalá: su código DIVIPOLA es 76020, no 76036. 76036 es Andalucía. Alcalá 76020 tiene 16 veredas y ningún barrio en OSM. Andalucía 76036 tiene 4 veredas y ningún barrio.
- Bogotá 11001: 97 veredas y 1.091 sectores catastrales urbanos o mixtos.
- Medellín 05001: 53 veredas y 267 barrios oficiales.
- Tutazá 15839: 10 veredas y ningún barrio en OSM.

## Vacíos y límites

- Barrios: 771 municipios no tienen datos. Los barrios no tienen una capa nacional oficial, y OSM solo cubre parte de los municipios. De los 333 con datos, 205 solo tienen puntos.
- En las ciudades con datos oficiales, los sectores catastrales de Bogotá y los barrios catastrales de Medellín son unidades catastrales, que pueden no coincidir exactamente con los barrios de planeación.
- 12 municipios no tienen veredas como tal en la fuente del DANE (ver arriba).
- Tras simplificar y redondear quedaron 238 geometrías con autointersecciones, que se repararon con `make_valid`. Hoy todas las geometrías son válidas.
- Los datos de OpenStreetMap son © colaboradores de OpenStreetMap, bajo licencia ODbL. Hay que dar el crédito si se publican.


## Actualización 1 de enero de 2027, 11:30: barrios más completos y comunas

### Cartago 76147

- Antes: 49 barrios, todos de OpenStreetMap (7 polígonos y 42 puntos).
- Geometrías ahora: siguen siendo 49. No encontré polígonos oficiales de barrios de Cartago descargables: el servicio de ArcGIS "Limite barrios Cartago" ya no existe, y el plano 13 del POT 2013 es una imagen, no datos vectoriales. No tracé polígonos sobre el plano para no inventar límites.
- Lista oficial: del plano 13 "División político-administrativa urbana" del POT 2013 (Acuerdo 023 de 2013), en su "Índice de comunas, barrios y sectores", saqué 213 nombres: 96 marcados BARRIO, 77 urbanizaciones, 27 condominios, 5 sectores, 1 "IND." y 7 sin tipo. Están repartidos en las 7 comunas más el sector especial urbano de Zaragoza (9). Quedó en `barrios_nombres/76147.json`, con la comuna de cada uno y, si existe, la geometría de OSM con el mismo nombre. 43 de los 213 nombres tienen geometría.
- Los 49 elementos de OSM quedaron asignados a su comuna.

### Barrios, otras fuentes

- Overture Maps (divisions, division_area, subtipos neighborhood, macrohood y microhood, release 2026-12-16.0): se agregaron 419 polígonos cuyo nombre no estaba ya en el municipio. Overture se basa sobre todo en OSM, así que aporta poco nuevo. En Cartago no agregó nada.
- Wikidata (instancias de "barrio" con coordenadas): 17 puntos nuevos.
- IDESC Cali: ya se usaban sus barrios. Las IDE departamentales y los portales de otras alcaldías no se alcanzaron a revisar en esta etapa, salvo las comunas.
- Cobertura: 341 municipios con barrios (antes 333) y 10.010 barrios (antes 9.574): 5.309 polígonos y 4.701 puntos. Por fuente: 3.230 oficiales, 6.344 de OSM, 419 de Overture y 17 de Wikidata.
- En Bogotá y Medellín, que antes tenían solo la fuente oficial, entraron complementos: Bogotá pasó de 1.091 a 1.129 y Medellín de 267 a 275.

### Comunas y localidades

`comunas/{DIVIPOLA}.geojson`, 27 municipios:
- Fuente oficial: Bogotá (20 localidades, UAECD), Medellín (16 comunas y 5 corregimientos, Base Catastral), Cali (22 comunas y 15 corregimientos, IDESC), Pereira (21, Alcaldía), Manizales (12, Alcaldía), Armenia (10, Alcaldía), Barranquilla (5 localidades, Planeación), Cartagena (3 localidades, Alcaldía) y Bucaramanga (17 comunas, copia publicada en ArcGIS Online, no el portal de la alcaldía).
- OpenStreetMap, límites admin_level 8 con nombre de comuna o localidad, porque no se descargó una capa oficial: Cartago (7 comunas), Ibagué (13), Pasto (12), Santa Marta (3 localidades), Popayán (9), Montería (9), Neiva (10), Villavicencio (9), Cúcuta (10), Riohacha (12), Valledupar (5), Florencia (4), Barrancabermeja (7), Floridablanca (8), Fusagasugá (6), Girardot (5), Soacha (6) y Yopal (7).
- Se descartaron coincidencias incompletas de OSM: Andes, Jericó, Girón y Buenaventura.
- Sin capa: Tuluá y Palmira (los servicios de Palmira piden token).
- Cada barrio con geometría quedó asignado a su comuna o localidad cuando cae dentro de una (campo `comuna`). En Cartago, la lista de nombres trae la comuna del plano.

`indice.json` ahora incluye, por municipio: barrios por fuente, barrios con comuna, nombres oficiales (Cartago) y comunas (número, tipos, origen, fuente y archivo).
