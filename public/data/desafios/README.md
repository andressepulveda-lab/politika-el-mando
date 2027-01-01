# Polítika: El Mando — paquete de datos para "Desafíos de política pública"

Generado: 1 de enero de 2027 (hora de Colombia).

## Archivos

- `desafios-municipios.json`: `meta` (un registro por indicador con nombre, unidad, fuente, URL, año y cobertura) y `municipios` (llave = código DIVIPOLA de 5 dígitos). Incluye `nombre` y `departamento` en cada municipio.
- `desafios-catalogo.json`: 11 desafíos con problema (versión general y para niños), indicadores, opciones de política con costo estimado, actores, marco legal y casos reales con enlace.
- Este `README.md`.

La lista base es `politika-1103-plazas.json`: 1.103 municipios + San Andrés = 1.104 códigos.

## Cobertura por indicador (municipios con valor no nulo, de 1.104)

| Indicador | Nombre | Año | Unidad | Cobertura |
|---|---|---|---|---|
| `poblacion_2025` | Población total proyectada 2025 | 2025 | Personas | 1102 |
| `homicidios_casos_2025` | Homicidios, casos 2025 | 2025 | Casos | 1104 |
| `homicidios_tasa_2025` | Homicidios, tasa por 100.000 habitantes 2025 (calculada) | 2025 | Casos por 100.000 habitantes | 1102 |
| `hurto_personas_casos_2025` | Hurto a personas, casos 2025 | 2025 | Casos | 1104 |
| `hurto_personas_tasa_2025` | Hurto a personas, tasa por 100.000 habitantes 2025 (calculada) | 2025 | Casos por 100.000 habitantes | 1102 |
| `lesiones_personales_casos_2025` | Lesiones personales, casos 2025 | 2025 | Casos | 1104 |
| `lesiones_personales_tasa_2025` | Lesiones personales, tasa por 100.000 habitantes 2025 (calculada) | 2025 | Casos por 100.000 habitantes | 1102 |
| `delitos_sexuales_policia_casos_2025` | Delitos sexuales, casos 2025 | 2025 | Casos | 1104 |
| `delitos_sexuales_policia_tasa_2025` | Delitos sexuales, tasa por 100.000 habitantes 2025 (calculada) | 2025 | Casos por 100.000 habitantes | 1102 |
| `violencia_intrafamiliar_policia_casos_2025` | Violencia intrafamiliar (casos registrados por la Policía), casos 2025 | 2025 | Casos | 1104 |
| `violencia_intrafamiliar_policia_tasa_2025` | Violencia intrafamiliar (casos registrados por la Policía), tasa por 100.000 habitantes 2025 (calculada) | 2025 | Casos por 100.000 habitantes | 1102 |
| `violencia_pareja_medicinalegal_casos_2025` | Lesiones no fatales por violencia de pareja (Medicina Legal), casos 2025 (preliminar) | 2025 | Casos | 1104 |
| `violencia_pareja_medicinalegal_tasa_2025` | Lesiones no fatales por violencia de pareja (Medicina Legal), tasa por 100.000 habitantes 2025 (calculada, preliminar) | 2025 | Casos por 100.000 habitantes | 1102 |
| `examenes_presunto_delito_sexual_medicinalegal_casos_2025` | Exámenes médico-legales por presunto delito sexual (Medicina Legal), casos 2025 (preliminar) | 2025 | Casos | 1104 |
| `examenes_presunto_delito_sexual_medicinalegal_tasa_2025` | Exámenes médico-legales por presunto delito sexual (Medicina Legal), tasa por 100.000 habitantes 2025 (calculada, preliminar) | 2025 | Casos por 100.000 habitantes | 1102 |
| `tasa_homicidios_terridata_2025` | Tasa de homicidio intencional por cada 100.000 habitantes (tasa publicada) | 2025 | Casos por 100.000 habitantes | 812 |
| `tasa_hurto_personas_terridata_2025` | Tasa de hurto a personas por cada 100.000 habitantes (tasa publicada) | 2025 | Casos por 100.000 habitantes | 1007 |
| `tasa_violencia_intrafamiliar_terridata_2025` | Tasa de violencia intrafamiliar por cada 100.000 habitantes (tasa publicada) | 2025 | Casos por 100.000 habitantes | 1082 |
| `tasa_delitos_sexuales_terridata_2025` | Tasa de delitos sexuales por cada 100.000 habitantes (tasa publicada) | 2025 | Casos por 100.000 habitantes | 1025 |
| `tasa_violencia_interpersonal_terridata_2025` | Tasa de violencia interpersonal por cada 100.000 habitantes (tasa publicada) | 2025 | Casos por 100.000 habitantes | 1080 |
| `fecundidad_10_14_2023` | Tasa de fecundidad específica en mujeres de 10 a 14 años | 2023 | Nacidos vivos por cada 1.000 mujeres de 10 a 14 años (unidad deducida: TerriData dice "Nacidos vivos de mujeres entre 10 y 14 años"; el valor nacional 2023 es coherente con una tasa por 1.000) | 660 |
| `fecundidad_15_19_2023` | Tasa de fecundidad en mujeres entre 15 y 19 años | 2023 | Nacidos vivos por cada 1.000 mujeres entre 15 y 19 años | 1088 |
| `fecundidad_10_14_2024_preliminar` | Tasa de fecundidad específica en mujeres de 10 a 14 años (2024 preliminar) | 2024 preliminar | Nacidos vivos por cada 1.000 mujeres de 10 a 14 años (unidad deducida) | 622 |
| `fecundidad_15_19_2024_preliminar` | Tasa de fecundidad en mujeres entre 15 y 19 años (2024 preliminar) | 2024 preliminar | Nacidos vivos por cada 1.000 mujeres entre 15 y 19 años | 1083 |
| `desercion_escolar_2024` | Tasa de deserción intra-anual | 2024 | Porcentaje | 1104 |
| `cobertura_neta_educacion_2024` | Cobertura neta en educación | 2024 | Porcentaje | 1104 |
| `cobertura_bruta_educacion_2024` | Cobertura bruta en educación | 2024 | Porcentaje | 1104 |
| `cobertura_acueducto_rec_2024` | Cobertura de acueducto (REC) | 2024 | Porcentaje | 1053 |
| `cobertura_alcantarillado_rec_2024` | Cobertura de alcantarillado (REC) | 2024 | Porcentaje | 1052 |
| `cobertura_acueducto_censo_2018` | Cobertura de acueducto (Censo) | 2018 | Porcentaje | 1102 |
| `cobertura_alcantarillado_censo_2018` | Cobertura de alcantarillado (Censo) | 2018 | Porcentaje | 1102 |
| `irca_2025` | Índice de Riesgo de la Calidad del Agua (IRCA) | 2025 | Puntos IRCA (0-100) | 1019 |
| `irca_nivel_riesgo_2025` | Nivel de riesgo IRCA | 2025 | Categoría (Sin riesgo, Riesgo bajo, Riesgo medio, Riesgo alto, Inviable sanitariamente) | 1019 |
| `ipm_censo_2018` | Índice de Pobreza Multidimensional (IPM), Censo | 2018 | Porcentaje de personas en pobreza multidimensional | 1101 |
| `nbi_2018` | Índice de Necesidades Básicas Insatisfechas (NBI) | 2018 | Porcentaje de personas con NBI | 1101 |
| `migrantes_venezolanos_2021` | Número de venezolanos (proyección) | 2021 | Personas | 1065 |
| `pct_migrantes_venezolanos_2021` | Porcentaje de población migrante proveniente de Venezuela | 2021 | Porcentaje | 1096 |
| `pdet` | Municipio PDET | vigente | Sí/No | 1104 |
| `pdet_subregion` | Subregión PDET | vigente | Texto | 170 |
| `zomac` | Municipio ZOMAC | 2017 | Sí/No | 1104 |
| `victimas_ubicadas_2025` | Víctimas ubicadas (residentes en el municipio) | 2025 | Personas | 1102 |
| `victimas_desplazamiento_ubicadas_2025` | Víctimas de desplazamiento forzado ubicadas | 2025 | Personas | 1102 |
| `victimas_por_ocurrencia_2025` | Víctimas por ocurrencia (hechos ocurridos en el municipio) | 2025 | Hechos | 1102 |
| `categoria_iica_2023` | Categoría del Índice de Incidencia del Conflicto Armado (IICA) | 2023 | Categoría (Bajo, Medio Bajo, Medio, Alto, Muy Alto) | 1102 |
| `emergencias_ungrd_2025` | Emergencias registradas por la UNGRD en 2025 (todos los tipos) | 2025 | Eventos | 1104 |
| `eventos_naturales_ungrd_2025` | Eventos de origen natural registrados por la UNGRD en 2025 | 2025 | Eventos | 1104 |
| `pct_ocupados_formales_2025` | Porcentaje de personas ocupadas formalmente respecto a la población total | 2025 | Porcentaje | 23 |
| `estado_catastro_urbano_2024` | Estado del catastro urbano | 2024 | Texto (Actualizado Total, Actualizado Parcial, Desactualizado, ...) | 1102 |
| `estado_catastro_rural_2024` | Estado del catastro rural | 2024 | Texto | 1102 |
| `predial_per_capita_2024` | Ingresos per cápita por impuesto predial | 2024 | Pesos corrientes por habitante | 1102 |

## Fuentes

- **TerriData (DNP)**: descarga completa `https://terridata.dnp.gov.co/shared-assets/docs/descargas/txt/dimensiones/TerriData.txt.zip` (archivo del 7 de agosto de 2026). De ahí salen población 2025 (DANE), fecundidad adolescente (MSPS/DANE), coberturas de acueducto y alcantarillado (Superservicios REC y Censo 2018), IPM y NBI (CNPV 2018), migrantes venezolanos (Migración Colombia, 2021), víctimas (Unidad para las Víctimas), IICA, catastro (IGAC), predial per cápita y las tasas publicadas de seguridad.
- **Policía Nacional / MinDefensa en datos.gov.co (SIEDCO)**: homicidios `m8fd-ahd9`, hurto a personas `4rxi-8m8d`, lesiones personales `jr6v-i33g`, delitos sexuales `bz43-8ahq`, violencia intrafamiliar `gepp-dxcs`. Se sumaron los casos de 2025 por municipio.
- **Medicina Legal en datos.gov.co**: `79dd-d24f` (lesiones no fatales, preliminar enero 2025–septiembre 2026). Se contaron los casos de 2025 de "Lesiones no Fatales por Violencia de Pareja" y de "Exámenes Medicolegales por Presunto Delito Sexual".
- **MEN**: `nudc-7mev`, estadísticas de educación por municipio, 2024.
- **INS / SIVICAP**: `nxt2-39c3`, IRCA municipal 2025.
- **UNGRD**: `2343-nuqp`, emergencias 2025.
- **ART**: `idrk-ba8y`, 170 municipios PDET.
- **ZOMAC**: Decreto 1650 de 2017, Anexo 2 (344 municipios), texto en `https://www.medellin.gov.co/normograma/docs/astrea/docs/decreto_1650_2017.htm`.

## Decisiones y limitaciones

1. **Casos = 0 cuando el municipio no aparece.** Los datos de la Policía y de Medicina Legal son listas de casos. Si un municipio de la lista no tiene registros en 2025, se puso 0 casos. No es una imputación: significa que no hubo casos registrados. Las tasas se calcularon como casos / población DANE 2025 × 100.000 y quedan `null` si falta la población. Se incluyen además las tasas publicadas por TerriData, que dejan `null` a muchos municipios sin casos.
2. **Tasas calculadas vs. publicadas.** En Cartago y en la mayoría de municipios, la tasa calculada coincide con la publicada por TerriData (diferencias menores por redondeo o por revisiones posteriores de la Policía). Hay municipios puntuales con diferencias grandes; para comparar con cifras oficiales conviene mirar también la tasa TerriData.
3. **TerriData, indicador 060020026.** Está rotulado "Tasa de delitos sexuales", pero tiene exactamente los mismos valores que 060010026 "Violencia Psicológica (Violencias Basadas en Género)". Se contrastó con los casos de delitos sexuales de la Policía 2025 y coincide con delitos sexuales, así que se conservó como delitos sexuales.
4. **Embarazo adolescente.** No se pudieron descargar los microdatos de nacimientos del DANE (Estadísticas Vitales): la descarga en microdatos.dane.gov.co pide captcha y www.dane.gov.co respondió error 502. En su lugar se usan las **tasas de fecundidad** 10-14 y 15-19 publicadas por el MSPS con base en Estadísticas Vitales (vía TerriData), año definitivo 2023, más 2024 preliminar. **No hay conteos de nacimientos** por municipio. La fecundidad 10-14 falta en ~440 municipios; no se sabe si es porque hubo 0 nacimientos o porque el dato no se publicó, así que queda `null`.
5. **Unidad de fecundidad 10-14.** TerriData la rotula "Nacidos vivos de mujeres entre 10 y 14 años", pero los valores (Colombia 2023 = 1,98) corresponden a una tasa por 1.000 mujeres. Se documentó así.
6. **Migración.** El dato municipal más reciente descargable es de 2021 (Migración Colombia vía TerriData). El tablero actual de Migración Colombia no ofrece descarga tabular.
7. **Empleo e informalidad.** Solo hay dato municipal de ocupación formal para 23 ciudades. El "Índice de informalidad municipal" de la UPRA (2019) en datos.gov.co es de informalidad en la tenencia de la tierra, no laboral, y no se usó.
8. **Feminicidios.** No se incluyó una cifra municipal de feminicidios: el campo "Feminicidio" como circunstancia en los homicidios de Medicina Legal está muy incompleto (la mayoría de casos dice "Sin información").
9. **Población.** Faltan Nuevo Belén de Bajirá (27493) y San Andrés (88001), que no están en TerriData; por eso sus tasas quedan `null`.
10. **UNGRD.** Parte de los códigos DIVIPOLA del archivo venían dañados; se asignaron por nombre de departamento y municipio. 24 registros eran de nivel departamental y 7 de áreas no municipalizadas; no se asignaron. El conteo incluye todos los tipos de emergencia (también incendios estructurales y accidentes); `eventos_naturales_ungrd_2025` es el subconjunto natural.
11. **Deserción MEN.** En Cartago el campo `desercion` del MEN (5,18) coincide con la deserción del sector oficial de TerriData, no con la total (4,60).
12. **IRCA.** Cartago no aparece en el IRCA 2024 ni 2025.
13. **Tutazá.** El encargo pedía revisar Tutazá (15832), pero 15832 es **Tununguá** (Boyacá). Tutazá es **15839**. Se revisaron los tres.
14. **Salud mental y movilidad.** No se encontraron indicadores municipales limpios; los desafíos existen en el catálogo pero sin indicador propio.
15. **Costos del catálogo.** Todos los rangos de costo son estimaciones para el juego, no cifras oficiales.
