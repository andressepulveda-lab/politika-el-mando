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


## Actualización 1 de enero de 2027, 12:00: IDE departamentales, geoportales y listas oficiales de nombres

### Fuentes nuevas

- **IDE del Valle del Cauca (Gobernación, ORGOT)**, https://infraestructura.valledelcauca.gov.co/server/rest/services:
  - Cartago: `CARTAGO_1/MapServer/23` Barrios, **213 polígonos** (los del plano 13 del POT), y `CARTAGO_1/MapServer/27` Comunas, 8 comunas. `CARTAGO_M_MIL1` y `Hosted/CARTAGO` tienen las mismas capas.
  - Capas municipales de barrios: Buenaventura (`1_BUENAVENTURA/MapServer/19`, 101), Caicedonia (`CAICEDONIA_1/MapServer/63`, 36), Jamundí (`JAMUNDI_1/MapServer/17`, 167), Restrepo (`RESTREPO_1/MapServer/27`, 21) y Yumbo (`YUMBO_1/MapServer/21`, 35). Comunas: Buenaventura (12) y Yumbo (4).
  - `Hosted/Policia_departamental/FeatureServer/0` (`barrios_deval`): 898 polígonos de barrios con su comuna, de 37 municipios del Valle (Palmira 115, Tuluá 80, Buga 47, Bugalagrande, Sevilla, Roldanillo, Zarzal, Alcalá, Andalucía, etc.) y de San José del Palmar (Chocó).
- **Antioquia (Gobernación / Catastro Antioquia)**: la tabla `mBarriosVeredas_` (FeatureServer/8) trae 8.462 barrios y veredas de 125 municipios, con código y zona urbana o rural, pero **sin geometría**. Los registros urbanos se guardaron como listas de nombres.
- **Capas de barrios publicadas en ArcGIS Online** (por alcaldías, curadurías, POT o Policía):
  - Quindío: Policía Nacional, `SECTORES_Y_BARRIOS`, 958 polígonos de los 12 municipios.
  - Cúcuta: `Capas_Cuuraduria_WFL1/28`, 9.043 polígonos disueltos por nombre de barrio (unos 390 barrios).
  - Ibagué: POT, `U15__Barrios_WFL1/4`, 496, y comunas en la capa 9.
  - Villavicencio: `Barrios`, 683.
  - Popayán: Alcaldía, `Curaduria_2023_WFL1/2`, 450.
  - Montería: `Comunas_Alfas_Barrios_Montería`, 237 barrios y 12 comunas.
  - Santa Marta: POT, `A_BASE_U/2`, 285.
  - Tunja: `barrios_tunja`, 161.
  - Soacha: Alcaldía, `BARRIOS_SOACHA_2022`, 693.
  - Fusagasugá: Gobernación de Cundinamarca, 144.
  - Florencia: `CU_Barrios`, 246.
  - Itagüí: 85. Sabaneta: 31 barrios. Marinilla: 35.
  - Piedecuesta: 167. Floridablanca: 36. Riohacha: 99. Duitama: 62.
  - `Barrio_col`: Chía, 216. También trae Bogotá, Medellín, Cali y Barranquilla, pero ahí mezclaba veredas, áreas de expansión y equipamientos, así que no se usó para esas cuatro.
- **Descartadas o sin acceso**:
  - Piden token: Sincelejo, Cúcuta (servicios de la Alcaldía), Palmira `Barrios_2017`, Nobsa, Carmen de Apicalá, Rionegro y Tunja (Alcaldía).
  - No respondieron o dieron 403: CVC, CARDER, Corpocaldas, CRQ y el geoportal de Catastro Antioquia.
  - No sirven como barrios: Cundinamarca `SECTOR_URBANO_BARRIO_CUND` (sectores catastrales sin nombre) y Palmira `Barrios_Palmira` (solo rótulos de texto).
  - Sin capa de barrios encontrada: Neiva, Pasto, Sincelejo, Valledupar, Santa Rosa de Cabal, Dosquebradas (ya tenía polígonos de OSM), Risaralda y Caldas.

### Cómo se integró

- Si la fuente oficial tiene más polígonos que los que ya había, pasa a ser la base del municipio. Se conservan los barrios anteriores (de OSM, Overture o Wikidata) cuyo nombre no está en la fuente nueva y que, si son polígonos, no caen dentro de uno nuevo.
- Los polígonos con el mismo nombre se unen en un solo elemento (`partes_unidas`).
- Se quitaron 53 polígonos que no son barrios: colegios, hospitales, terminales, zonas industriales o francas y equipamientos.
- En Armenia no se usó la capa de la Policía porque ya tenía la capa oficial de la Alcaldía y la de la Policía mezcla conjuntos y equipamientos.

### Cobertura

| | Antes | Después |
|---|---|---|
| Municipios con barrios con geometría | 341 | 366 |
| Municipios con al menos un polígono de barrio | 142 | 182 |
| Municipios solo con puntos | 199 | 184 |
| Municipios solo con lista oficial de nombres | 0 | 79 |
| Municipios sin ningún dato de barrios | 763 | 659 |
| Barrios con geometría | 10.010 | 14.293 |
| Polígonos / puntos | 5.309 / 4.701 | 10.588 / 3.705 |
| Municipios con comunas | 27 | 32 |
| Listas oficiales de nombres (`barrios_nombres/`) | 1 | 125 |

Por fuente, después: 8.873 oficiales, 4.993 de OSM, 410 de Overture y 17 de Wikidata.

Por departamento:
- Valle: 40 de 42 municipios con polígonos. Antes eran 14. Faltan La Cumbre y Vijes.
- Quindío: 11 de 12 con polígonos. Antes eran 4. Pijao solo tiene puntos.
- Antioquia: 19 con polígonos, 27 solo con puntos y 79 solo con lista oficial de nombres.
- Risaralda: 3 con polígonos, sin cambios.
- Caldas: 2 con polígonos, sin cambios.
- Valle y Eje juntos: 56 de 95 con polígonos. Antes eran 23.

Cartago: pasó de 49 barrios (7 polígonos y 42 puntos de OSM) a 212 (201 polígonos oficiales de la IDE del Valle y 11 puntos de OSM con nombres que no están en la capa oficial). De los 213 nombres del plano 13, 199 tienen geometría: 196 polígono y 3 punto. Tiene 8 comunas oficiales, antes 7 de OSM, y 211 de sus 212 barrios quedaron asignados a una comuna.

Comunas nuevas o reemplazadas:
- Oficiales: Cartago (8), Buenaventura (12), Yumbo (4), Montería (12, antes 9 de OSM) e Ibagué (13, fuente oficial en vez de OSM).
- Derivadas: Palmira (7), Tuluá (9) y Buga (6). Se obtuvieron uniendo los barrios de `barrios_deval` según su atributo de comuna, así que no son un límite oficial publicado como capa propia.
- Cúcuta: la capa de comunas de la curaduría no trae la comuna 6, así que se mantuvo la de OSM (10).

`indice.json` tiene un campo nuevo, `barrios_cobertura`, con uno de estos valores: `poligonos`, `solo_puntos`, `solo_nombres_oficiales` o `sin_datos`. También tiene `barrios_fuentes_oficiales`.

### Municipios con polígonos de barrio (182)

05001 Medellín (275 pol.); 05045 Apartadó (1 pol.); 05120 Cáceres (22 pol.); 05129 Caldas (1 pol.); 05148 El Carmen de Viboral (14 pol.); 05212 Copacabana (1 pol.); 05266 Envigado (39 pol.); 05360 Itagüí (81 pol.); 05376 La Ceja (5 pol.); 05440 Marinilla (35 pol.); 05579 Puerto Berrío (1 pol.); 05591 Puerto Triunfo (1 pol.); 05615 Rionegro (2 pol.); 05628 Sabanalarga (2 pol.); 05631 Sabaneta (31 pol.); 05665 San Pedro de Urabá (3 pol.); 05670 San Roque (2 pol.); 05686 Santa Rosa de Osos (22 pol.); 05887 Yarumal (27 pol.); 08001 Barranquilla (203 pol.); 08078 Baranoa (12 pol.); 08296 Galapa (4 pol.); 08372 Juan de Acosta (1 pol.); 08433 Malambo (43 pol.); 08560 Ponedera (1 pol.); 08573 Puerto Colombia (9 pol.); 08758 Soledad (99 pol.); 08832 Tubará (1 pol.); 11001 Bogotá (1123 pol.); 13001 Cartagena de Indias (221 pol.); 13244 El Carmen de Bolívar (2 pol.); 13836 Turbaco (2 pol.); 15001 Tunja (159 pol.); 15051 Arcabuco (1 pol.); 15087 Belén (2 pol.); 15180 Chiscas (1 pol.); 15238 Duitama (71 pol.); 15276 Floresta (2 pol.); 15407 Villa de Leyva (2 pol.); 15425 Macanal (1 pol.); 15516 Paipa (1 pol.); 15533 Paya (1 pol.); 15693 Santa Rosa de Viterbo (1 pol.); 15720 Sativanorte (2 pol.); 15759 Sogamoso (1 pol.); 15798 Tenza (1 pol.); 17001 Manizales (115 pol.); 17088 Belalcázar (2 pol.); 18001 Florencia (239 pol.); 19001 Popayán (387 pol.); 19137 Caldono (6 pol.); 19256 El Tambo (15 pol.); 19318 Guapí (20 pol.); 19392 La Sierra (9 pol.); 19455 Miranda (5 pol.); 19513 Padilla (5 pol.); 19517 Páez (11 pol.); 19532 Patía (21 pol.); 19533 Piamonte (4 pol.); 19573 Q1256377 (34 pol.); 19698 Santander de Quilichao (42 pol.); 19845 Villa Rica (13 pol.); 20001 Valledupar (4 pol.); 20250 El Paso (1 pol.); 20517 Pailitas (1 pol.); 20570 Pueblo Bello (2 pol.); 23001 Montería (228 pol.); 23807 Tierralta (1 pol.); 25175 Chía (209 pol.); 25214 Q579820 (1 pol.); 25260 El Rosal (1 pol.); 25269 Facatativá (1 pol.); 25290 Fusagasugá (144 pol.); 25297 Gachetá (1 pol.); 25307 Girardot (57 pol.); 25377 La Calera (12 pol.); 25430 Madrid (4 pol.); 25473 Mosquera (1 pol.); 25740 Sibaté (17 pol.); 25754 Soacha (642 pol.); 25817 Tocancipá (1 pol.); 25845 Une (2 pol.); 25898 Zipacón (1 pol.); 27495 Nuquí (2 pol.); 27660 San José del Palmar (6 pol.); 41319 Guadalupe (1 pol.); 41359 Isnos (2 pol.); 41378 La Argentina (1 pol.); 41551 Pitalito (120 pol.); 44001 Riohacha (95 pol.); 44847 Uribia (1 pol.); 47001 Santa Marta (273 pol.); 47245 El Banco (1 pol.); 47798 Tenerife (1 pol.); 50001 Villavicencio (536 pol.); 50568 Puerto Gaitán (1 pol.); 52001 Pasto (176 pol.); 52083 Belén (4 pol.); 52260 El Tambo (1 pol.); 52356 Ipiales (3 pol.); 52838 Túquerres (1 pol.); 54001 Q216847 (386 pol.); 54673 San Cayetano (1 pol.); 54874 Villa del Rosario (1 pol.); 63001 Armenia (498 pol.); 63111 Buenavista (10 pol.); 63130 Calarcá (109 pol.); 63190 Circasia (44 pol.); 63212 Córdoba (17 pol.); 63272 Filandia (21 pol.); 63302 Génova (13 pol.); 63401 La Tebaida (63 pol.); 63470 Montenegro (49 pol.); 63594 Quimbaya (54 pol.); 63690 Salento (8 pol.); 66001 Pereira (538 pol.); 66170 Dosquebradas (130 pol.); 66682 Santa Rosa de Cabal (1 pol.); 68001 Bucaramanga (217 pol.); 68079 Barichara (1 pol.); 68190 Cimitarra (25 pol.); 68229 Curití (1 pol.); 68235 El Carmen de Chucurí (1 pol.); 68276 Floridablanca (36 pol.); 68370 Jordán (1 pol.); 68418 Los Santos (1 pol.); 68547 Piedecuesta (161 pol.); 68689 San Vicente de Chucurí (2 pol.); 68861 Vélez (27 pol.); 70215 Corozal (19 pol.); 70418 Los Palmitos (3 pol.); 70473 Morroa (21 pol.); 70713 San Onofre (5 pol.); 73001 Ibagué (441 pol.); 73449 Melgar (1 pol.); 73675 San Antonio (1 pol.); 76001 Cali (409 pol.); 76020 Alcalá (12 pol.); 76036 Andalucía (15 pol.); 76041 Ansermanuevo (11 pol.); 76054 Argelia (7 pol.); 76100 Bolívar (13 pol.); 76109 Buenaventura (109 pol.); 76111 Buga (45 pol.); 76113 Bugalagrande (11 pol.); 76122 Caicedonia (36 pol.); 76126 Calima (9 pol.); 76130 Candelaria (37 pol.); 76147 Cartago (201 pol.); 76233 Dagua (20 pol.); 76243 El Águila (3 pol.); 76246 El Cairo (7 pol.); 76248 El Cerrito (20 pol.); 76250 El Dovio (18 pol.); 76275 Florida (14 pol.); 76306 Ginebra (19 pol.); 76318 Guacarí (13 pol.); 76364 Jamundí (165 pol.); 76400 La Unión (16 pol.); 76403 La Victoria (6 pol.); 76497 Obando (12 pol.); 76520 Palmira (115 pol.); 76563 Pradera (9 pol.); 76606 Restrepo (20 pol.); 76616 Riofrío (12 pol.); 76622 Roldanillo (25 pol.); 76670 San Pedro (8 pol.); 76736 Sevilla (40 pol.); 76823 Toro (7 pol.); 76828 Trujillo (18 pol.); 76834 Tuluá (78 pol.); 76845 Ulloa (17 pol.); 76863 Versalles (8 pol.); 76890 Yotoco (5 pol.); 76892 Yumbo (35 pol.); 76895 Zarzal (21 pol.); 85001 Yopal (3 pol.); 85139 Maní (1 pol.); 85410 Tauramena (1 pol.); 85440 Villanueva (1 pol.); 86573 Puerto Leguízamo (11 pol.); 95001 San José del Guaviare (2 pol.)

### Municipios solo con lista oficial de nombres (79, todos de Antioquia)

05002 Abejorral; 05021 Alejandría; 05030 Amagá; 05031 Amalfi; 05034 Andes; 05036 Angelópolis; 05038 Angostura; 05042 Santa Fe de Antioquia; 05044 Anzá; 05051 Arboletes; 05055 Argelia; 05059 Armenia; 05086 Belmira; 05091 Betania; 05093 Betulia; 05101 Ciudad Bolívar; 05107 Briceño; 05113 Buriticá; 05125 Caicedo; 05138 Cañasgordas; 05142 Caracolí; 05145 Caramanta; 05147 Carepa; 05150 Carolina del Príncipe; 05190 Cisneros; 05206 Concepción; 05209 Concordia; 05234 Dabeiba; 05240 Ebéjico; 05264 Entrerríos; 05282 Fredonia; 05284 Frontino; 05306 Giraldo; 05308 Girardota; 05315 Guadalupe; 05318 Guarne; 05321 Guatapé; 05347 Heliconia; 05353 Hispania; 05361 Ituango; 05364 Jardín; 05380 La Estrella; 05390 La Pintada; 05400 La Unión; 05425 Maceo; 05467 Montebello; 05475 Murindó; 05480 Mutatá; 05483 Nariño; 05490 Necoclí; 05501 Olaya; 05541 El Peñol; 05543 Peque; 05576 Pueblorrico; 05585 Puerto Nare; 05652 San Francisco; 05658 San José de la Montaña; 05659 San Juan de Urabá; 05660 San Luis; 05664 San Pedro de los Milagros; 05667 San Rafael; 05674 San Vicente Ferrer; 05679 Santa Bárbara; 05690 Santo Domingo; 05697 El Santuario; 05736 Segovia; 05756 Sonsón; 05761 Sopetrán; 05789 Támesis; 05809 Titiribí; 05819 Toledo; 05854 Valdivia; 05856 Valparaíso; 05858 Vegachí; 05861 Venecia; 05873 Vigía del Fuerte; 05885 Yalí; 05893 Yondó; 05895 Zaragoza

### Municipios solo con puntos (184)

05004 Abriaquí; 05040 Anorí; 05079 Barbosa; 05088 Bello; 05134 Campamento; 05154 Caucasia; 05172 Chigorodó; 05197 Cocorná; 05237 Donmatías; 05250 El Bagre; 05310 Gómez Plata; 05313 Granada; 05368 Jericó; 05411 Liborina; 05495 Nechí; 05604 Remedios; 05607 El Retiro; 05642 Salgar; 05647 San Andrés de Cuerquia; 05649 San Carlos; 05656 San Jerónimo; 05790 Tarazá; 05792 Tarso; 05837 Turbo; 05842 Uramita; 05847 Urrao; 05890 Yolombó; 08141 Candelaria; 08558 Polonuevo; 08634 Sabanagrande; 08685 Santo Tomás; 13052 Arjona; 13248 El Guamo; 13468 Santa Cruz de Mompós; 13654 San Jacinto; 13673 Santa Catalina; 15022 Almeida; 15176 Chiquinquirá; 15223 Cubará; 15572 Puerto Boyacá; 15673 San Mateo; 15740 Siachoque; 15753 Soatá; 15757 Socha; 17174 Chinchiná; 17380 La Dorada; 17614 Riosucio; 17616 Risaralda; 17653 Salamina; 17873 Villamaría; 19050 Argelia; 19075 Balboa; 19100 Bolívar; 19110 Buenos Aires; 19142 Caloto; 19300 Guachené; 19418 López de Micay; 19780 Suárez; 19807 Timbío; 19809 Timbiquí; 19824 Totoró; 20013 Agustín Codazzi; 23162 Cereté; 23466 Montelíbano; 23555 Planeta Rica; 25001 Agua de Dios; 25099 Bojacá; 25126 Cajicá; 25151 Cáqueza; 25168 Chaguaní; 25181 Choachí; 25183 Chocontá; 25200 Cogua; 25286 Funza; 25295 Gachancipá; 25312 Granada; 25320 Guaduas; 25386 La Mesa; 25402 La Vega; 25486 Nemocón; 25488 Nilo; 25530 Paratebueno; 25535 Pasca; 25572 Puerto Salgar; 25743 Silvania; 25745 Simijaca; 25758 Sopó; 25772 Suesca; 25785 Tabio; 25793 Tausa; 25797 Tena; 25799 Tenjo; 25839 Ubalá; 25843 Ubaté; 25873 Villapinzón; 25875 Villeta; 25899 Zipaquirá; 27001 Quibdó; 41001 Neiva; 41016 Aipe; 41020 Algeciras; 41524 Palermo; 41791 Tarqui; 44035 Albania; 44430 Maicao; 44874 Villanueva; 47058 Ariguaní; 47745 Sitionuevo; 47980 Zona Bananera; 50006 Acacías; 50573 Puerto López; 50577 Puerto Lleras; 52573 Puerres; 52835 Tumaco; 54377 Labateca; 54385 La Esperanza; 54405 Los Patios; 54498 Ocaña; 54518 Pamplona; 63548 Pijao; 66383 La Celia; 66440 Marsella; 68081 Barrancabermeja; 68132 California; 68307 Girón; 68377 La Belleza; 68406 Lebrija; 68432 Málaga; 68524 Palmas del Socorro; 68533 Páramo; 68575 Puerto Wilches; 68705 Santa Bárbara; 68755 Socorro; 68770 Suaita; 68820 Tona; 68855 Valle de San José; 70001 Sincelejo; 70235 Galeras; 70400 La Unión; 70670 Sampués; 70702 San Juan de Betulia; 70820 Tolú; 73030 Ambalema; 73043 Anzoátegui; 73055 Armero; 73067 Ataco; 73124 Cajamarca; 73148 Carmen de Apicalá; 73152 Casabianca; 73168 Chaparral; 73200 Coello; 73217 Coyaima; 73226 Cunday; 73268 El Espinal; 73270 Falan; 73283 Fresno; 73319 Guamo; 73347 Herveo; 73349 Honda; 73408 Lérida; 73411 Líbano; 73443 Mariquita; 73461 Murillo; 73504 Ortega; 73520 Palocabildo; 73555 Planadas; 73563 Prado; 73585 Purificación; 73624 Rovira; 73678 San Luis; 73686 Santa Isabel; 73770 Suárez; 73854 Valle de San Juan; 73861 Venadillo; 73870 Villahermosa; 73873 Villarrica; 81001 Arauca; 81065 Arauquita; 85010 Aguazul; 85162 Monterrey; 88001 San Andrés; 91001 Leticia; 91540 Puerto Nariño; 97001 Mitú

### Pendiente

- Capitales sin polígonos de barrio: Neiva (113 puntos), Sincelejo (185 puntos), Quibdó, Arauca, San Andrés, Leticia y Mitú (solo puntos), y Mocoa, Inírida y Puerto Carreño (sin datos). Valledupar tiene solo 4 polígonos y Yopal 3.
- Risaralda (CARDER) y Caldas (Corpocaldas): sus servidores no respondieron. Faltan listas oficiales de nombres para esos departamentos y para el resto del país fuera de Antioquia.
- Santa Rosa de Cabal tiene solo 1 polígono.


## Actualización 1 de enero de 2027, tarde: barrios de toda Colombia

Pedido: "la idea es barrios de toda colombia" y "que salgan al hacer zoom". Objetivo: que todos los municipios tengan barrios en polígono en su cabecera urbana.

### Resultado (lista del juego, 1.104 municipios)

| Precisión del municipio (`barrios_precision`) | Municipios |
|---|---|
| `oficial`: polígonos de barrios de fuentes oficiales | 91 |
| `osm`: polígonos de barrios de OpenStreetMap u Overture | 33 |
| `aproximado`: polígonos aproximados con nombres reales | 241 (131 por Voronoi de puntos, 110 con nombres oficiales sin ubicación) |
| `sector_dane`: secciones urbanas del DANE numeradas, sin nombres oficiales | 739 |
| sin datos | 0 |

Los 18 códigos restantes del índice son áreas no municipalizadas (Amazonas, Guainía y Vaupés). No tienen cabecera urbana en el IGAC ni zona urbana de cabecera en el DANE, así que quedan `sin_datos`, con un archivo vacío.

### Cómo se decidió cada municipio

1. **Polígonos reales.** Si el municipio tiene polígonos de barrios que cubren al menos el 25 % del casco urbano, o al menos 10 polígonos, o al menos 6 polígonos oficiales, se conservan tal cual. Precisión `oficial` si la fuente es oficial; `osm` si es OpenStreetMap, Overture o Wikidata. Overture se basa sobre todo en OSM.
2. **Solo puntos o nombres ubicados.** Si hay al menos 2 barrios con ubicación (puntos de OSM o Wikidata, puntos "Barrio" del IGAC 1:100.000, o puntos oficiales de alcaldías) dentro del casco, se hace un diagrama de Voronoi de esos puntos y se recorta al casco urbano. Precisión `aproximado`, método `voronoi`. Los límites no son reales; los nombres sí.
3. **Solo nombres sin ubicación.** Si hay una lista oficial de nombres de barrios, el casco urbano se reparte en tantos sectores como nombres, agrupando las manzanas urbanas del DANE MGN 2025 (o las secciones urbanas si no alcanzan). Si hay menos unidades que nombres, el casco se divide geométricamente. Los nombres se asignan en orden alfabético a los sectores ordenados de norte a sur. Precisión `aproximado`, método `sectores_dane_nombres`. **La ubicación de cada nombre dentro del casco no es oficial.**
4. **Sin ningún nombre.** Se usan las secciones urbanas de la cabecera del DANE MGN 2025, numeradas "Sector 1", "Sector 2"... Precisión `sector_dane`, con `nota`: "sin nombres oficiales". Si el municipio tiene una sola sección, queda un solo "Sector 1" que es todo el casco.

En los casos 2, 3 y 4 se conservan los elementos anteriores (puntos y polígonos pequeños de OSM) marcados con `referencia: true`, para no perderlos. Para dibujar los barrios al hacer zoom conviene usar los elementos sin `referencia`.

Casco urbano: polígonos de cabecera (clase 1) de los cascos urbanos del IGAC, tomados de la copia de trabajo. Para el único municipio sin casco IGAC se usa la zona urbana de cabecera del DANE MGN 2025.

### Campos

Cada elemento tiene `fuente` y `precision` (`oficial`, `osm`, `aproximado` o `sector_dane`). Los aproximados tienen además `metodo`. En `indice.json`, cada municipio tiene `barrios_precision`, `barrios_fuentes`, `barrios_por_precision` y, si aplica, `barrios_metodo`, `barrios_principales` y `barrios_referencia_previos`.

### Fuentes nuevas de esta ronda

Polígonos oficiales (precisión `oficial`):
- Neiva: POT Neiva, capa Barrios (ArcGIS Online, Tarea3_AGS/FeatureServer/4), 261 barrios.
- Sincelejo: capa barrios_sincelejo (ArcGIS Online, MapPoligonosSin_WFL1/FeatureServer/0), 196.
- San Andrés: Barrios_San_Andres (ArcGIS Online, services5.arcgis.com/3WSxtO3ekeGcmqpo), 184.
- Quibdó: Barrios de Quibdó por comuna (ArcGIS Online, services4.arcgis.com/3OgCxmjOXo22H0MY), 60.
- Funza: Alcaldía de Funza, Barrios y urbanizaciones, 95 (y 5 en Mosquera).
- Los Patios: Alcaldía de Los Patios, Barrios_2024, 89 barrios (predios disueltos por nombre).
- Acacías: Alcaldía de Acacías, Coordenadas de barrios y veredas (datos.gov.co ujvc-hqy8), 93 polígonos armados con las coordenadas de sus vértices (MAGNA-SIRGAS origen Bogotá).
- Tumaco: ONU-Habitat, Barrios_cabecera_Tumaco, 83.
- Bello: Alcaldía de Bello, División político-administrativa, barrios, POT Acuerdo 033 de 2009 (datos.gov.co pnhh-ccwd), 118. Se excluyeron zonas sin desarrollar, industriales y comerciales.
- La Dorada: Alcaldía de La Dorada, capa Barrios, 59.
- Mocoa: capa Barrios del POT de Mocoa (ArcGIS Online, Mocoa__Putumayo_WFL1/FeatureServer/58), 49.
- La Estrella: LaEstrella_Barrios_Veredas, registros tipo Barrio, 49.
- Área metropolitana de Bucaramanga (BARRIOS_DIS_GIRON): Girón 26, y complementos en Floridablanca, Bucaramanga y Piedecuesta.
- Copacabana: 24. Rionegro (Antioquia): Limite_barrios, 15.

Listas oficiales de nombres (usadas para los aproximados):
- Antioquia: Catastro Antioquia, tabla mBarriosVeredas (ya estaba en `barrios_nombres/`).
- Risaralda: Gobernación, Nombre de barrios y veredas del departamento (datos.gov.co hg72-9nya), y Alcaldía de Dosquebradas (xnfr-r7re).
- Valledupar (emp6-672w), Guaviare (q883-h4e8), Facatativá (2j6i-5dcy), El Espinal (bm69-5m9v), Aipe (jprk-z59w), Tolú (njk4-ygvk), Guática (mtcm-3chh), Ciénaga (seen-i7v5), Arauca (cef2-7dsz), Belalcázar (icsu-xerg), Tauramena (wufs-5ifq), Miranda (jkiq-egut, con coordenadas) y Tangua (sby9-hwd2, con coordenadas). Todas de datos.gov.co.
- IGAC, cartografía base 1:100.000, puntos de nombres geográficos con código 8303 (Barrio).

Base para los sectores: DANE, Marco Geoestadístico Nacional 2025: zona urbana (305), sector urbano (246), sección urbana (214) y manzana (215).

Sin resultado: Sincelejo publica BARRIOS_COVID, pero pide token; se usó otra copia pública. Los servidores de CARDER (Risaralda) y Corpocaldas no respondieron. Para Leticia no se encontraron polígonos de barrios.

### Licencias y créditos

- OpenStreetMap: © colaboradores de OpenStreetMap, licencia ODbL 1.0. Aplica también a los aproximados hechos con puntos de OSM.
- Overture Maps: divisiones, licencia ODbL (vienen de OSM).
- Wikidata: CC0.
- DANE (MGN 2025): datos abiertos del DANE. Citar "Fuente: DANE, MGN 2025".
- IGAC (cascos urbanos y nombres geográficos 1:100.000): datos abiertos del IGAC, CC BY 4.0.
- datos.gov.co: datos abiertos del Estado colombiano (Ley 1712 de 2014). Se cita la entidad publicadora.
- Capas publicadas en ArcGIS Online por alcaldías y otras entidades: se cita la entidad y la URL del servicio en el campo `fuente`.
