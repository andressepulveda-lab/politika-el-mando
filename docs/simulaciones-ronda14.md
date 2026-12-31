# Simulaciones de la Ronda 14

Polítika: El Mando. Mandatos de 16 trimestres, semilla determinista, motor en Node sin DOM.

## Metodología

El motor de reglas vive en `src/game` y corre en Node con `--experimental-strip-types`. El azar de cada partida es el xorshift de `engine.ts`. El arnés está en `scripts/simular.ts` y `scripts/sim-worker.ts`, con `worker_threads`.

Cada partida juega el briefing, las audiencias, la obra, los medios, el debate, una situación municipal cada cuatro trimestres sobre el mapa aproximado, el cierre, el cabildo y la votación. La victoria de tablero es terminar con puntaje de al menos 500, aprobación de al menos 48 y Ley 617 en regla. La barra que separa estrategias es Referente Territorial, puntaje de al menos 700.

Bots: ahorrador, constructor, populista, reactivo, institucional, corrupto, equilibrado, aleatorio, buscador de un paso y mezcla aleatoria de pesos.

Muestra estratificada por categoría, población, región, ruralidad, PDET y tipo de POT. Incluye Cartago, Villa de Leyva, Medellín, Tutazá y Buenaventura, los departamentos de Valle del Cauca, Antioquia, Boyacá, Chocó, La Guajira y Amazonas, y la Nación. Tres dificultades: estándar, crisis y realista. En la corrida posterior al ajuste la muestra suma 52 territorios e incluye la categoría Tercera, que faltaba en la línea base de 50 territorios.

El millón de partidas no se alcanzó. El conteo exacto de partidas completas usadas en este informe es **356.000**:

| Corrida | Partidas | Tiempo | Nota |
| --- | ---: | ---: | --- |
| Línea base | 180.000 | 1.421.170 ms | 4 procesos |
| 12 variantes de diseño | 96.000 | ver tabla de variantes | 8.000 cada una |
| Después del ajuste | 80.000 | 616.085 ms | 4 procesos |
| **Total** | **356.000** | | |

Una corrida anterior de 180.000 partidas terminó de jugar y se perdió al escribir el JSON. No entra en el conteo. Un piloto de 200 partidas tampoco entra.

## Línea base, 180.000 partidas

Terminaron 170.300. Las 9.700 incompletas son mandatos de gobernación: al abrir una reforma, la Asamblea votaba y el despacho volvía al briefing con las audiencias ya agotadas.

| Métrica | Valor |
| --- | ---: |
| Puntaje medio | 681,7 |
| Referente Territorial | 36,6% |
| Victoria de tablero | 82,4% |
| Colapso temprano | 0 |
| Remontadas | 11 |
| Trimestres en calma | 2,2% |
| Crisis o tensión desde el trimestre 3 | 100% |

| Estrategia | Puntaje | Referente | Puntaje en T4 | Elefantes | Contratación directa |
| --- | ---: | ---: | ---: | ---: | ---: |
| Buscador | 790,8 | 76,9% | 547,2 | 0,56 | 0,49 |
| Constructor | 789,9 | 76,7% | 558,6 | 0,76 | 0,99 |
| Institucional | 789,6 | 77,4% | 571,6 | 0,45 | 0,12 |
| Equilibrado | 785,6 | 76,4% | 546,4 | 0,55 | 0,49 |
| Mezcla | 673,4 | 36,1% | 523,0 | 0,90 | 2,74 |
| Aleatorio | 625,2 | 10,3% | 482,5 | 1,46 | 2,81 |
| Populista | 614,1 | 2,8% | 482,5 | 0,97 | 2,08 |
| Corrupto | 604,9 | 6,0% | 502,2 | 2,35 | 9,01 |
| Ahorrador | 573,0 | 1,6% | 468,6 | 0,25 | 0,11 |
| Reactivo | 570,2 | 1,3% | 469,5 | 0,49 | 1,14 |

El atajo ilegal no gana ni en el trimestre 4 ni al final. El institucional supera al corrupto en 184,8 puntos. El corrupto termina más obras y acumula más elefantes.

Dificultad: estándar 695,3; crisis 653,9; realista 695,8. Realista solo oculta pistas de audiencia, así que los bots puntúan igual que en estándar.

Territorio: municipio 701,0; departamento 573,5, contaminado por el atasco; Nación 500,2 y nunca llega a Referente. PDET 625,3 frente a 723,9 fuera de PDET. Cartago 741,8; Villa de Leyva 725,0; Medellín 741,6; Tutazá 727,1; Buenaventura 612,9.

La crisis permanente venía del FSRI. La política legal de arranque dejaba el fondo muy negativo porque el modelo no cubría el subsidio con la contribución. El déficit se acumulaba, la Superservicios alertaba y la intervención no se levantaba.

Decisiones muertas entre ganadores de Referente: rueda de prensa, debate por redes y la opción mínima de la situación. Decisiones casi obligatorias de esos ganadores: audiencia izquierda, medios con datos, saltar obra cuando no hay caja, debate con cifras, licitación, cabildo de vías, ruta institucional y las reformas.

Titulares distintos: 298. Las audiencias se repiten: hacienda, prensa, enlace, policía, JAC, concejo, ambiente y contratista.

El Ensayo de la línea base solo muestreó al ahorrador, por un error de índice. La brecha media fue 1,38 y no sirve para comparar estrategias.

## Variantes, 8.000 partidas cada una

Las variantes se montaron encima del motor anterior, antes del arreglo del FSRI. Por eso casi no mueven la tensión: la crisis de servicios ya ocupaba todos los trimestres.

| Variante | Puntaje | Referente | Crisis | Calma |
| --- | ---: | ---: | ---: | ---: |
| Situaciones más pesadas | 684,6 | 36,0% | 97,8% | 2,2% |
| Promesas más duras | 683,5 | 36,6% | 97,8% | 2,2% |
| Crisis encadenada | 683,7 | 36,6% | 97,8% | 2,2% |
| Caja más estrecha | 680,0 | 36,0% | 97,8% | 2,2% |
| Mandato de 4 trimestres | 515,4 | 0,3% | 88,5% | 11,5% |
| Cartas de política | 688,1 | 38,5% | 97,8% | 2,2% |
| Alerta anticipada | 683,4 | 36,6% | 97,8% | 2,2% |
| Rescate | 683,9 | 36,7% | 97,8% | 2,2% |
| Sinergia de barrio | 683,5 | 36,6% | 97,8% | 2,2% |
| Cierre electoral | 683,5 | 36,6% | 97,8% | 2,2% |
| Luna de miel | 683,5 | 36,6% | 97,8% | 2,2% |
| Sorpresa rara | 683,9 | 36,6% | 97,8% | 2,2% |

El mandato de 4 trimestres no reemplaza el cuatrienio: el puntaje cae a 515 y Referente queda en 0,3%. Más peso de situaciones, promesas más duras, crisis encadenadas y caja más estrecha no cambian el resultado lo bastante como para rediseñar el foco.

## Ajustes aplicados

Solo se aplicaron cambios respaldados por la línea base:

1. El balance jugable del FSRI se mide contra la política legal de arranque. Esa política ya no abre el mandato en déficit automático.
2. La intervención de Superservicios puede bajar a alerta si la salud de la empresa se recupera, no hay trimestre en déficit y el IRCA baja de 35.
3. Si la votación de una reforma de gobernación vuelve al briefing con las audiencias agotadas, se abre el trimestre siguiente. Una audiencia vacía pasa a la fase de obra.
4. Se incorporaron las mecánicas que el pedido priorizó y que no premian el atajo: una de tres cartas, alerta del trimestre siguiente, rescate opcional, aviso de casi, sinergia de barrio y la carrera contra la mejor partida propia.
5. Antes de confirmar una obra en SECOP se ven costo, plazo y riesgo de elefante.

No se rediseñaron pantallas de foco grande. Nación, PDET y Buenaventura siguen más difíciles; eso queda como recomendación.

## Después del ajuste, 80.000 partidas

| Métrica | Antes | Después |
| --- | ---: | ---: |
| Partidas terminadas | 170.300 / 180.000 | 80.000 / 80.000 |
| Puntaje medio | 681,7 | 711,8 |
| Referente Territorial | 36,6% | 45,9% |
| Victoria de tablero | 82,4% | 89,9% |
| Remontadas | 11 | 0 |
| Trimestres en calma | 2,2% | 28,7% |
| Riesgo medio en T16 | 4,55 | 2,56 |
| Crisis o tensión en T16 | 100% | 71,9% |
| Departamento, puntaje | 573,5 | 731,9 |
| Departamento, Referente | 0,1% | 44,5% |
| Nación, puntaje | 500,2 | 506,7 |
| Nación, Referente | 0,0% | 0,1% |
| Institucional | 789,6 | 844,2 |
| Corrupto | 604,9 | 618,9 |
| Brecha institucional menos corrupto | 184,8 | 225,3 |
| Corrupto en T4 | 502,2 | 509,3 |
| Institucional en T4 | 571,6 | 596,2 |

| Estrategia después | Puntaje | Referente | Puntaje en T4 |
| --- | ---: | ---: | ---: |
| Buscador | 845,3 | 90,5% | 564,0 |
| Institucional | 844,2 | 90,8% | 596,2 |
| Constructor | 843,7 | 90,2% | 578,3 |
| Equilibrado | 839,9 | 89,9% | 563,0 |
| Mezcla | 703,3 | 45,8% | 529,0 |
| Aleatorio | 638,7 | 22,4% | 488,5 |
| Corrupto | 618,9 | 17,2% | 509,3 |
| Populista | 618,8 | 2,7% | 483,3 |
| Ahorrador | 583,2 | 4,9% | 474,1 |
| Reactivo | 581,9 | 4,7% | 475,6 |

El corrupto sube poco y sigue lejos de Referente. En el trimestre 4 el institucional ya va 86,9 puntos adelante. Seguir la norma sigue pagando, y el atajo sigue dejando elefantes: 2,49 frente a 0,56 del institucional.

El alza general de puntaje viene de quitar la crisis falsa del FSRI, no de premiar al atajo. Ahorrador y reactivo siguen casi sin llegar a Referente. La barra de 700 sigue separando.

Dificultad después: estándar 724,8; crisis 685,5; realista 725,0.

Categorías después: Especial 754,0; Sexta 740,7; Cuarta 725,3; Segunda 720,9; Primera 705,1; Quinta 686,2; Tercera 673,4. PDET 642,2 frente a 736,7. Cartago 751,1; Villa de Leyva 742,8; Medellín 752,5; Tutazá 738,6; Buenaventura 631,1.

El rescate se aceptó en 9.159 partidas, 11,45%. Las remontadas medidas, aprobación bajo 42 y cierre sobre 50, quedaron en 0: después de corregir el FSRI la aprobación casi no cae a ese piso. El rescate sigue siendo opcional y no garantiza el mandato.

Las cartas las eligen los bots. Los ganadores de Referente concentran pliego, agua y alerta porque esas estrategias las prefieren cuando salen. El jugador ve tres cartas distintas cada trimestre y puede elegir cualquiera.

Ensayo después, 2.000 pares: brecha media 1,49. Por el ciclo de estrategias, esta muestra solo cubrió ahorrador 1,65, constructor 0,66, populista 2,55 y reactivo 1,08. La brecha es pequeña: repetir el trimestre con otra lectura cambia poco el puntaje.

Titulares distintos después: 3.209.

![Puntaje por estrategia](r14-puntaje-estrategia.png)

![Curva de tensión](r14-curva-tension.png)

![Equidad por categoría](r14-equidad-categoria.png)

![Crisis por trimestre](r14-crisis-trimestre.png)

## Las 20 mecánicas

| # | Mecánica | ¿Ya existía? | ¿Se implementó? | Efecto simulado |
| --- | --- | --- | --- | --- |
| 1 | Riesgo visible: directa frente a licitación | La modalidad y el elefante ya existían | Sí, el costo, el plazo y el riesgo se ven antes de confirmar | La licitación sigue siendo la vía de los ganadores. La directa sigue cara a largo plazo. |
| 2 | Aplazar y cobrar después | No, como apuesta explícita | No | Sin dato que justifique premiar la demora. |
| 3 | Racha | Sí, la racha del mandato | No se cambió | La racha ya corta. No hizo falta tocarla. |
| 4 | Momento justo en la situación | La situación ya tiene ventana | No | La variante de situaciones no movió el puntaje. |
| 5 | Una de tres cartas | No | Sí | La superposición previa subió el puntaje de 681,7 a 688,1. En el motor real las cartas conviven con el resto del ajuste; no se volvieron un bono único. |
| 6 | Sinergia de obras del mismo barrio | No | Sí | La superposición no movió la tensión mientras el FSRI dominaba. En el motor real la sinergia pide acueducto, salud y colegio terminados. |
| 7 | Contraataque por tipo de crisis | Parcial, en la ruta institucional | No | La ruta institucional ya es la que usan los ganadores. |
| 8 | Un recurso, dos usos | El capital político ya es escaso | No | No hay dato para partirlo en dos monedas. |
| 9 | Peligro anunciado | No | Sí | La superposición no se pudo medir con la crisis permanente. Después del ajuste, la alerta de La Niña o El Niño se muestra un trimestre antes. |
| 10 | Luna de miel | No | No | La superposición no cambió puntaje ni crisis. |
| 11 | Rescate de remontada | No | Sí, opcional y con deuda o alcance corto | Se usó en 11,45% de las partidas. No produjo remontadas medidas y no garantiza ganar. |
| 12 | Espacio que se cierra cerca de elecciones | No | No | La superposición no cambió el resultado. |
| 13 | Aviso de casi | El conteo de votos ya existía | Sí, el texto de votos faltantes y de puntos al siguiente rango | Cerca de la mitad de las partidas base tuvo voto cerrado o puntaje a 12 del siguiente rango. |
| 14 | Reintento de Ensayo en menos de un segundo | El Ensayo ya reintenta la misma situación | No se midió el tiempo de reintento en esta ronda | La brecha de Ensayo sigue baja. |
| 15 | Premio sorpresa raro | No | No | La superposición subió el puntaje 2,2 puntos. No se incorporó. |
| 16 | Carrera contra el fantasma | No | Sí, la mejor partida propia del mismo territorio | Es una marca local. No cambia las reglas del bot. |
| 17 | Atajos legales ocultos | JAC, APP y obras por impuestos no están como atajo jugable | No | Cualquier atajo nuevo tendría que perder a largo plazo, como ya pierde la contratación corrupta. |
| 18 | Tensión y descanso | No | El arreglo del FSRI devolvió trimestres en calma | La calma pasó de 2,2% a 28,7%. |
| 19 | Árbol de reformas | Sí | No se cambió | Las reformas siguen explicando parte del grupo dominante. |
| 20 | Sistemas que chocan | Servicios, seguridad y clima ya se cruzan | No se agregó un choque nuevo | El choque falso del FSRI era el que aplastaba la curva. |

Ninguna mecánica premia la corrupción a largo plazo. La contratación directa sigue siendo más rápida, con el riesgo visible antes de firmar, y pierde al cierre del mandato.

## Foco recomendado

El foco que los datos sostienen es el que ya se aplicó: quitar la crisis automática del FSRI, dejar terminar el mandato de gobernación y mostrar el riesgo de la obra antes de contratar. El cuatrienio de 16 trimestres se mantiene.

Quedan tres focos, con dato y sin rediseño en esta ronda:

1. La Nación termina cerca de 507 y casi nunca llega a Referente. El puntaje presidencial necesita otra escala o más decisiones propias.
2. PDET y Buenaventura siguen unos 90 puntos debajo del resto. La dificultad territorial es real y hoy pesa más que la estrategia.
3. Las audiencias y algunos titulares se repiten. La variedad de titulares subió después del ajuste, pero el elenco de audiencias sigue siendo el mismo.

No conviene acortar el mandato a cuatro trimestres, ni subir el peso de las situaciones, ni endurecer las promesas: esas variantes no mejoraron la curva mientras la crisis falsa seguía abierta, y el mandato corto vacía el puntaje.
