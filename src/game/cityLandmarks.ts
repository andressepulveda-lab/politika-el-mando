export interface LandmarkSprite {
  id: string;
  name: string;
  lat: number;
  lng: number;
  spanM: number;
  image: HTMLImageElement;
  credit: string;
}

interface LandmarkDef {
  id: string;
  divipola: string;
  name: string;
  lat: number;
  lng: number;
  spanM: number;
  file: string;
  credit: string;
}

export const LANDMARKS: LandmarkDef[] = [
  {
    id: "cartago-catedral",
    divipola: "76147",
    name: "Catedral Nuestra Señora del Carmen",
    lat: 4.748674,
    lng: -75.915791,
    spanM: 42,
    file: "76147-catedral-nuestra-senora-del-carmen.webp",
    credit: "Catedral Nuestra Señora del Carmen, Cartago · coordenada way/108219058 · foto de referencia Wikimedia Commons, CC BY-SA 3.0, JuanesRivera · sprite pintado",
  },
  {
    id: "cartago-virrey",
    divipola: "76147",
    name: "Casa del Virrey",
    lat: 4.749842,
    lng: -75.914702,
    spanM: 36,
    file: "cartago-virrey.webp",
    credit: "Casa del Virrey · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Grialte · sprite pintado",
  },
  {
    id: "cartago-alcaldia",
    divipola: "76147",
    name: "Alcaldía Municipal de Cartago",
    lat: 4.747901,
    lng: -75.909592,
    spanM: 34,
    file: "cartago-alcaldia.webp",
    credit: "Alcaldía de Cartago · foto de referencia Wikimedia Commons, CC BY 3.0, Hoako · sprite pintado",
  },
  {
    id: "cartago-pobreza",
    divipola: "76147",
    name: "Basílica San Francisco · Nuestra Señora de la Pobreza",
    lat: 4.750339,
    lng: -75.911134,
    spanM: 38,
    file: "cartago-pobreza.webp",
    credit: "Templo de San Francisco · foto de referencia Wikimedia Commons, CC BY-SA 4.0 · sprite pintado",
  },
  {
    id: "cartago-galeria",
    divipola: "76147",
    name: "Plaza de mercado de Cartago",
    lat: 4.751363,
    lng: -75.923403,
    spanM: 40,
    file: "cartago-galeria.webp",
    credit: "Plaza de mercado de Cartago · huella OSM; no hay foto libre de la galería en Commons, el sprite es una galería pintada y no un calco de una foto",
  },
  {
    id: "cartago-puente",
    divipola: "76147",
    name: "Puente Bolívar sobre el río La Vieja",
    lat: 4.758104,
    lng: -75.898979,
    spanM: 48,
    file: "cartago-puente.webp",
    credit: "Puente Bolívar · coordenada OSM; la foto libre del río en Commons no muestra el puente, el sprite es un puente pintado",
  },
  {
    id: "cartago-peada",
    divipola: "76147",
    name: "Edificio Peada · Carrera 5 con calle 11",
    lat: 4.74934,
    lng: -75.91336,
    spanM: 28,
    file: "cartago-peada.webp",
    credit: "Edificio Peada, Carrera 5 con calle 11. OSM no trae la huella ni building:levels en ese punto: el tablero lo extruye a 9 pisos y marca la altura como estimada. No hay foto libre verificada en esta ronda; el sprite anterior parecía casa baja y ya no se usa como volumen",
  },
  {
    id: "arauca-alcaldia",
    divipola: "81001",
    name: "Alcaldía de Arauca",
    lat: 7.0842,
    lng: -70.7591,
    spanM: 30,
    file: "arauca-alcaldia.webp",
    credit: "Alcaldía de Arauca · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Luis9311 · Alcaldia Arauca.jpg · sprite pintado",
  },
  {
    id: "barichara-catedral",
    divipola: "68079",
    name: "Catedral de Barichara",
    lat: 6.636301,
    lng: -73.223745,
    spanM: 34,
    file: "barichara-catedral.webp",
    credit: "Catedral de Barichara · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Fabiantrd · Catedral de Barichara, Santander.jpg · sprite pintado",
  },
  {
    id: "barranquilla-alcaldia",
    divipola: "08001",
    name: "Alcaldía de Barranquilla",
    lat: 10.981691,
    lng: -74.778361,
    spanM: 38,
    file: "barranquilla-alcaldia.webp",
    credit: "Alcaldía de Barranquilla · foto de referencia Wikimedia Commons, dominio público, Jdvillalobos · Barranquilla - Alcaldía vieja.jpg · sprite pintado",
  },
  {
    id: "barranquilla-catedral",
    divipola: "08001",
    name: "Catedral Metropolitana María Reina",
    lat: 10.9885,
    lng: -74.790568,
    spanM: 44,
    file: "barranquilla-catedral.webp",
    credit: "Catedral Metropolitana María Reina · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Jdvillalobos · sprite pintado",
  },
  {
    id: "bogota-catedral",
    divipola: "11001",
    name: "Catedral Primada de Bogotá",
    lat: 4.597842,
    lng: -74.075147,
    spanM: 52,
    file: "bogota-catedral.webp",
    credit: "Catedral Primada de Bogotá · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Felipe Restrepo Acosta · sprite pintado",
  },
  {
    id: "bucaramanga-catedral",
    divipola: "68001",
    name: "Catedral de Bucaramanga",
    lat: 7.118976,
    lng: -73.122566,
    spanM: 40,
    file: "bucaramanga-catedral.webp",
    credit: "Catedral de la Sagrada Familia · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Suplecol · sprite pintado",
  },
  {
    id: "cali-catedral",
    divipola: "76001",
    name: "Catedral de San Pedro",
    lat: 3.451057,
    lng: -76.532522,
    spanM: 42,
    file: "76001-catedral-san-pedro.webp",
    credit: "Catedral de San Pedro, Cali · coordenada way/414254741 · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Hernán Ordóñez Valverde · sprite pintado",
  },
  {
    id: "cartagena-catedral",
    divipola: "13001",
    name: "Catedral de Santa Catalina de Alejandría",
    lat: 10.423666,
    lng: -75.550712,
    spanM: 42,
    file: "cartagena-catedral.webp",
    credit: "Catedral de Cartagena · foto de referencia Wikimedia Commons, dominio público · sprite pintado",
  },
  {
    id: "cartagena-reloj",
    divipola: "13001",
    name: "Torre del Reloj",
    lat: 10.42305,
    lng: -75.54915,
    spanM: 28,
    file: "cartagena-reloj.webp",
    credit: "Torre del Reloj · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Bernard Gagnon · sprite pintado",
  },
  {
    id: "cartagena-sanfelipe",
    divipola: "13001",
    name: "Castillo San Felipe de Barajas",
    lat: 10.422711,
    lng: -75.539367,
    spanM: 56,
    file: "cartagena-sanfelipe.webp",
    credit: "Castillo San Felipe de Barajas · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Bernard Gagnon · sprite pintado",
  },
  {
    id: "cucuta-gobernacion",
    divipola: "54001",
    name: "Gobernación de Norte de Santander",
    lat: 7.88328,
    lng: -72.502838,
    spanM: 34,
    file: "cucuta-gobernacion.webp",
    credit: "Gobernación de Norte de Santander · foto de referencia Wikimedia Commons, CC BY-SA 4.0, EEIM · sprite pintado",
  },
  {
    id: "giron-basilica",
    divipola: "68307",
    name: "Basílica de Girón",
    lat: 7.067891,
    lng: -73.170101,
    spanM: 34,
    file: "giron-basilica.webp",
    credit: "Basílica de Girón · foto de referencia Wikimedia Commons, CC BY-SA 2.0, Andres Tobon · sprite pintado",
  },
  {
    id: "leyva-alcaldia",
    divipola: "15407",
    name: "Alcaldía de Villa de Leyva",
    lat: 5.633937,
    lng: -73.522688,
    spanM: 28,
    file: "leyva-alcaldia.webp",
    credit: "Alcaldía de Villa de Leyva · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Bernard Gagnon · sprite pintado",
  },
  {
    id: "manizales-catedral",
    divipola: "17001",
    name: "Catedral de Manizales",
    lat: 5.067386,
    lng: -75.517323,
    spanM: 46,
    file: "manizales-catedral.webp",
    credit: "Catedral de Manizales · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Pablo toro · sprite pintado",
  },
  {
    id: "medellin-alcaldia",
    divipola: "05001",
    name: "Alcaldía de Medellín",
    lat: 6.244657,
    lng: -75.573732,
    spanM: 42,
    file: "medellin-alcaldia.webp",
    credit: "Alcaldía de Medellín · foto de referencia Wikimedia Commons, CC BY-SA 2.0, Edgar Jiménez · sprite pintado",
  },
  {
    id: "medellin-gobernacion",
    divipola: "05001",
    name: "Gobernación de Antioquia",
    lat: 6.244048,
    lng: -75.573544,
    spanM: 40,
    file: "medellin-gobernacion.webp",
    credit: "Gobernación de Antioquia · foto de referencia Wikimedia Commons, CC BY-SA 2.0, laloking97 · sprite pintado",
  },
  {
    id: "mitu-alcaldia",
    divipola: "97001",
    name: "Alcaldía de Mitú",
    lat: 1.258199,
    lng: -70.236697,
    spanM: 28,
    file: "mitu-alcaldia.webp",
    credit: "Alcaldía de Mitú · foto de referencia Wikimedia Commons, CC BY 3.0, CarlosE Duarte · sprite pintado",
  },
  {
    id: "mompox-barbara",
    divipola: "13468",
    name: "Iglesia de Santa Bárbara",
    lat: 9.236529,
    lng: -74.420507,
    spanM: 34,
    file: "mompox-barbara.webp",
    credit: "Iglesia de Santa Bárbara, Mompox · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Moto-gundy · sprite pintado",
  },
  {
    id: "monteria-catedral",
    divipola: "23001",
    name: "Catedral San Jerónimo de Montería",
    lat: 8.7554,
    lng: -75.88649,
    spanM: 40,
    file: "monteria-catedral.webp",
    credit: "Catedral San Jerónimo de Montería · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Vgallego66 · sprite pintado",
  },
  {
    id: "neiva-catedral",
    divipola: "41001",
    name: "Catedral de Neiva",
    lat: 2.925475,
    lng: -75.289035,
    spanM: 40,
    file: "neiva-catedral.webp",
    credit: "Catedral de Neiva · foto de referencia Wikimedia Commons, CC BY-SA 4.0, CesarRincon · sprite pintado",
  },
  {
    id: "popayan-puente",
    divipola: "19001",
    name: "Puente del Humilladero",
    lat: 2.444498,
    lng: -76.605094,
    spanM: 40,
    file: "popayan-puente.webp",
    credit: "Puente del Humilladero · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Isabela muñoz · sprite pintado",
  },
  {
    id: "sanandres-iglesia",
    divipola: "88001",
    name: "Iglesia Bautista de San Andrés",
    lat: 12.5847,
    lng: -81.7006,
    spanM: 28,
    file: "sanandres-iglesia.webp",
    credit: "Iglesia Bautista de San Andrés · foto de referencia Wikimedia Commons, CC BY-SA 4.0 · sprite pintado",
  },
  {
    id: "sangil-catedral",
    divipola: "68679",
    name: "Catedral de San Gil",
    lat: 6.555673,
    lng: -73.133454,
    spanM: 32,
    file: "sangil-catedral.webp",
    credit: "Catedral de San Gil · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Diego Jácome · sprite pintado",
  },
  {
    id: "santamarta-catedral",
    divipola: "47001",
    name: "Basílica de Santa Marta",
    lat: 11.24348,
    lng: -74.211066,
    spanM: 42,
    file: "santamarta-catedral.webp",
    credit: "Catedral Basílica de Santa Marta · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Felipe Restrepo Acosta · sprite pintado",
  },
  {
    id: "santamarta-gobernacion",
    divipola: "47001",
    name: "Gobernación del Magdalena",
    lat: 11.243908,
    lng: -74.214094,
    spanM: 32,
    file: "santamarta-gobernacion.webp",
    credit: "Gobernación del Magdalena · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Felipe Restrepo Acosta · sprite pintado",
  },
  {
    id: "tunja-catedral",
    divipola: "15001",
    name: "Catedral Basílica de Tunja",
    lat: 5.531904,
    lng: -73.360845,
    spanM: 44,
    file: "tunja-catedral.webp",
    credit: "Catedral de Tunja · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Baiji · Catedral-Tunja fachada.jpg · sprite pintado",
  },
  {
    id: "yopal-catedral",
    divipola: "85001",
    name: "Catedral San José de Yopal",
    lat: 5.349704,
    lng: -72.400026,
    spanM: 38,
    file: "yopal-catedral.webp",
    credit: "Catedral San José de Yopal · foto de referencia Wikimedia Commons, dominio público, Ricardo Bello · coordenada OSM way 213916351 · sprite pintado",
  },
  {
    id: "yopal-gobernacion",
    divipola: "85001",
    name: "Gobernación de Casanare",
    lat: 5.348621,
    lng: -72.401029,
    spanM: 32,
    file: "yopal-gobernacion.webp",
    credit: "Gobernación de Casanare · foto de referencia Wikimedia Commons, CC BY 4.0, Andrez 8976 la venganza · sprite pintado",
  },
  {
    id: "medellin-catedral",
    divipola: "05001",
    name: "Basílica Metropolitana de Medellín",
    lat: 6.253989,
    lng: -75.563895,
    spanM: 48,
    file: "medellin-catedral.webp",
    credit: "Basílica Metropolitana de Medellín · foto de referencia Wikimedia Commons, CC0, Fachada completa - C. de Medellín.jpg · sprite pintado",
  },
  {
    id: "medellin-museo",
    divipola: "05001",
    name: "Museo de Antioquia",
    lat: 6.252408,
    lng: -75.569145,
    spanM: 36,
    file: "medellin-museo.webp",
    credit: "Museo de Antioquia · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Felipe Restrepo Acosta · sprite pintado",
  },
  {
    id: "bogota-alcaldia",
    divipola: "11001",
    name: "Palacio Liévano · Alcaldía Mayor",
    lat: 4.598657,
    lng: -74.077309,
    spanM: 42,
    file: "bogota-alcaldia.webp",
    credit: "Palacio Liévano · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Bernard Gagnon · sprite pintado",
  },
  {
    id: "bogota-capitolio",
    divipola: "11001",
    name: "Capitolio Nacional",
    lat: 4.597212,
    lng: -74.076622,
    spanM: 48,
    file: "bogota-capitolio.webp",
    credit: "Capitolio Nacional · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Bernard Gagnon · sprite pintado",
  },
  {
    id: "popayan-catedral",
    divipola: "19001",
    name: "Catedral Basílica de Popayán",
    lat: 2.441105,
    lng: -76.60658,
    spanM: 44,
    file: "popayan-catedral.webp",
    credit: "Catedral de Popayán · foto de referencia Wikimedia Commons, CC BY-SA 2.0, Sol Robayo · sprite pintado",
  },
  {
    id: "pasto-catedral",
    divipola: "52001",
    name: "Catedral de Pasto",
    lat: 1.215727,
    lng: -77.279625,
    spanM: 40,
    file: "pasto-catedral.webp",
    credit: "Catedral de Pasto · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Gersonparra11 · sprite pintado",
  },
  {
    id: "honda-puente",
    divipola: "73349",
    name: "Puente Navarro",
    lat: 5.202424,
    lng: -74.732221,
    spanM: 40,
    file: "honda-puente.webp",
    credit: "Puente Navarro, Honda · foto de referencia Wikimedia Commons, CC BY-SA 4.0, MCIdiego08 · sprite pintado",
  },
  {
    id: "mocoa-catedral",
    divipola: "86001",
    name: "Catedral San Miguel de Mocoa",
    lat: 1.1460837,
    lng: -76.6483948,
    spanM: 36,
    file: "mocoa-catedral.webp",
    credit: "Catedral San Miguel de Mocoa · foto de referencia Wikimedia Commons, CC BY 2.0, Juan Camilo Macias · Mocoa Plaza Central 2013.jpg · coordenada OSM way 484397841 · sprite pintado",
  },
  {
    id: "sincelejo-catedral",
    divipola: "70001",
    name: "Catedral San Francisco de Asís",
    lat: 9.302894,
    lng: -75.3949227,
    spanM: 40,
    file: "sincelejo-catedral.webp",
    credit: "Catedral San Francisco de Asís, Sincelejo · foto de referencia Wikimedia Commons, CC0, Biopr eqnwer · Sincelejo, Sucre.jpg · OSM solo marca una huella de iglesia sin nombre en way 1412633043, junto al parque · sprite pintado",
  },
  {
    id: "santamarta-quinta",
    divipola: "47001",
    name: "Quinta de San Pedro Alejandrino",
    lat: 11.228101,
    lng: -74.17768,
    spanM: 40,
    file: "santamarta-quinta.webp",
    credit: "Quinta de San Pedro Alejandrino · foto de referencia Wikimedia Commons, CC BY-SA 3.0, SALOMON BERMUDEZ · Llegada a la Quinta de San Pedro Alejandrino.jpg · sprite pintado",
  },
  {
    id: "tunja-fundador",
    divipola: "15001",
    name: "Casa del Fundador Gonzalo Suárez Rendón",
    lat: 5.532201,
    lng: -73.360529,
    spanM: 32,
    file: "tunja-fundador.webp",
    credit: "Casa del Fundador Gonzalo Suárez Rendón · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Baiji · Casa del Fundador de Tunja.jpg · sprite pintado",
  },
  {
    id: "antioquia-puente",
    divipola: "05042",
    name: "Puente de Occidente",
    lat: 6.577959,
    lng: -75.798226,
    spanM: 44,
    file: "antioquia-puente.webp",
    credit: "Puente de Occidente · foto de referencia Wikimedia Commons, CC BY 2.0, Swedish Colombian · Puente de Occidente-top.jpg · el puente queda fuera del radio corto de la cabecera; la coordenada es la de OSM · sprite pintado",
  },
  {
    id: "riohacha-catedral",
    divipola: "44001",
    name: "Catedral Nuestra Señora de los Remedios",
    lat: 11.551777,
    lng: -72.9092179,
    spanM: 38,
    file: "riohacha-catedral.webp",
    credit: "Catedral Nuestra Señora de los Remedios · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Jdvillalobos · coordenada OSM way 156986476 · sprite pintado",
  },
  {
    id: "jardin-basilica",
    divipola: "05364",
    name: "Basílica de Jardín",
    lat: 5.598703,
    lng: -75.818539,
    spanM: 34,
    file: "jardin-basilica.webp",
    credit: "Basílica de Jardín · la foto libre disponible es la panorámica PanorámicaJardínAntioquia.jpg, dominio público; la fachada cercana en Commons es del interior. El sprite sigue las torres que se ven en esa panorámica y no es un calco de una foto de fachada · coordenada OSM · sprite pintado",
  },
  {
    id: "guatape-piedra",
    divipola: "05321",
    name: "Piedra del Peñol",
    lat: 6.220025,
    lng: -75.179433,
    spanM: 56,
    file: "guatape-piedra.webp",
    credit: "Piedra del Peñol · foto de referencia Wikimedia Commons, CC0, Sebastian Reategui · El Peñol de Guatapé (The Rock of Guatape) 2017-04-10.jpg · coordenada OSM node 3400741653 · la piedra queda a unos 2,5 km del pueblo, fuera del radio corto de la cabecera · sprite pintado",
  },
  {
    id: "quibdo-catedral",
    divipola: "27001",
    name: "Catedral San Francisco de Asís",
    lat: 5.691127,
    lng: -76.661396,
    spanM: 40,
    file: "quibdo-catedral.webp",
    credit: "Catedral San Francisco de Asís, Quibdó · foto de referencia Wikimedia Commons, CC BY 4.0, Danialejo16 · Catedral de San Francisco de Asís (Quibdó).jpg · sprite pintado",
  },
  {
    id: "pereira-catedral",
    divipola: "66001",
    name: "Catedral Nuestra Señora de la Pobreza",
    lat: 4.8146258,
    lng: -75.6954669,
    spanM: 42,
    file: "pereira-catedral.webp",
    credit: "Catedral de Nuestra Señora de la Pobreza · foto de referencia Wikimedia Commons, CC BY-SA 4.0, SajoR · Catedral de Pereira - Fachada 2.jpg · coordenada OSM way 384169521 · sprite pintado",
  },
  {
    id: "armenia-catedral",
    divipola: "63001",
    name: "Catedral La Inmaculada Concepción",
    lat: 4.5319659,
    lng: -75.6726794,
    spanM: 40,
    file: "armenia-catedral.webp",
    credit: "Catedral La Inmaculada Concepción, Armenia · foto de referencia Wikimedia Commons, CC BY-SA 4.0, XalD · coordenada OSM way 329626847 · sprite pintado",
  },
  {
    id: "villavicencio-catedral",
    divipola: "50001",
    name: "Catedral de Villavicencio",
    lat: 4.152054,
    lng: -73.638587,
    spanM: 42,
    file: "villavicencio-catedral.webp",
    credit: "Catedral de Nuestra Señora del Carmen, Villavicencio · foto de referencia Wikimedia Commons, CC0, Cristian27de · Catedral Parque.jpg · sprite pintado",
  },
  {
    id: "bucaramanga-alcaldia",
    divipola: "68001",
    name: "Alcaldía de Bucaramanga",
    lat: 7.117717,
    lng: -73.130041,
    spanM: 36,
    file: "bucaramanga-alcaldia.webp",
    credit: "Centro Administrativo Municipal de Bucaramanga · foto de referencia Wikimedia Commons, CC BY 4.0, Ángel Páez · Centro Administrativo Municipal de Bucaramanga.jpg · sprite pintado",
  },
  {
    id: "mompox-mercado",
    divipola: "13468",
    name: "Antiguo mercado de Mompox",
    lat: 9.241587,
    lng: -74.4233086,
    spanM: 40,
    file: "mompox-concepcion.webp",
    credit: "Antiguo mercado de Mompox · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Alfredodh · Farmer Market Mompox.jpg · coordenada OSM way 248414096 · sprite pintado. No es la iglesia de la Inmaculada Concepción",
  },
  {
    id: "salento-iglesia",
    divipola: "63690",
    name: "Parroquia Nuestra Señora del Carmen",
    lat: 4.6375073,
    lng: -75.5692445,
    spanM: 32,
    file: "salento-iglesia.webp",
    credit: "Parroquia Nuestra Señora del Carmen, Salento · la foto libre usada es la vista del pueblo View of Salento, Colombia 01.jpg, CC BY-SA 4.0, Bernard Gagnon; la torre se ve de lejos. El sprite sigue esa torre y no es un calco de una fachada cercana · coordenada OSM way 509344948 · sprite pintado",
  },
  {
    id: "florencia-catedral",
    divipola: "18001",
    name: "Catedral Nuestra Señora de Lourdes",
    lat: 1.61293,
    lng: -75.6151877,
    spanM: 40,
    file: "florencia-catedral.webp",
    credit: "Catedral Nuestra Señora de Lourdes, Florencia · foto de referencia Wikimedia Commons, CC0, Dante O.P · Catedral de Florencia Caqueta.jpg · coordenada OSM way 695513503 · sprite pintado",
  },
  {
    id: "ibague-catedral",
    divipola: "73001",
    name: "Catedral Metropolitana de Ibagué",
    lat: 4.4445099,
    lng: -75.242232,
    spanM: 42,
    file: "ibague-catedral.webp",
    credit: "Catedral Metropolitana de Ibagué · foto de referencia Wikimedia Commons, CC BY-SA 2.0, cesar augusto trujillo trujillo · coordenada OSM way 32322066 · sprite pintado",
  },
  {
    id: "cucuta-catedral",
    divipola: "54001",
    name: "Catedral San José de Cúcuta",
    lat: 7.886432,
    lng: -72.5033539,
    spanM: 40,
    file: "cucuta-catedral.webp",
    credit: "Catedral San José de Cúcuta · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Ruben Valero · Catedral De San Jose.JPG · coordenada OSM way 288629273 · sprite pintado",
  },
  {
    id: "mongui-basilica",
    divipola: "15466",
    name: "Basílica de Monguí",
    lat: 5.7217519,
    lng: -72.8489163,
    spanM: 40,
    file: "mongui-basilica.webp",
    credit: "Basílica y convento de Nuestra Señora de Monguí · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Kamilokardona · coordenada OSM way 1053502162 · sprite pintado",
  },
  {
    id: "leticia-catedral",
    divipola: "91001",
    name: "Catedral Nuestra Señora de la Paz",
    lat: -4.2124502,
    lng: -69.9421695,
    spanM: 34,
    file: "leticia-catedral.webp",
    credit: "Catedral Nuestra Señora de la Paz, Leticia · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Aliman5040 · Iglesia de la Paz, Leticia.JPG · coordenada OSM way 500808748 · sprite pintado",
  },
  {
    id: "valledupar-alcaldia",
    divipola: "20001",
    name: "Edificio Alfonso López Michelsen · Plaza Alfonso López",
    lat: 10.4776588,
    lng: -73.2438945,
    spanM: 40,
    file: "valledupar-alcaldia.webp",
    credit: "Edificio de la Plaza Alfonso López, Valledupar · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Petruss · Plaza Alfonso Lopez Valledupar.JPG · coordenada OSM way 163919443 de la alcaldía, junto a la plaza · sprite pintado",
  },
  {
    id: "valledupar-gobernacion",
    divipola: "20001",
    name: "Gobernación del Cesar",
    lat: 10.4733113,
    lng: -73.250897,
    spanM: 36,
    file: "valledupar-alcaldia.webp",
    credit: "Gobernación del Cesar · coordenada OSM way 687405768. No hubo foto libre verificada de la fachada en esta ronda; el sprite reutiliza el edificio cívico de la plaza y no es un calco de la gobernación",
  },
  {
    id: "inirida-catedral",
    divipola: "94001",
    name: "Catedral de Nuestra Señora del Carmen",
    lat: 3.8648029,
    lng: -67.9277812,
    spanM: 34,
    file: "carreno-catedral.webp",
    credit: "Catedral de Nuestra Señora del Carmen, Inírida · coordenada OSM way 865157078. No apareció foto libre de esta catedral; el sprite es una iglesia pintada y no un calco de su fachada",
  },
  {
    id: "inirida-alcaldia",
    divipola: "94001",
    name: "Alcaldía de Inírida",
    lat: 3.865403,
    lng: -67.926721,
    spanM: 30,
    file: "valledupar-alcaldia.webp",
    credit: "Alcaldía de Inírida · coordenada OSM way 865157079. Sin foto libre verificada; el sprite es un edificio cívico pintado, no la fachada",
  },
  {
    id: "inirida-gobernacion",
    divipola: "94001",
    name: "Gobernación de Guainía",
    lat: 3.8662166,
    lng: -67.9257867,
    spanM: 32,
    file: "valledupar-alcaldia.webp",
    credit: "Gobernación de Guainía · coordenada OSM way 96813869. Sin foto libre verificada; el sprite es un edificio cívico pintado, no la fachada",
  },
  {
    id: "inirida-rio",
    divipola: "94001",
    name: "Río Inírida",
    lat: 3.8676667,
    lng: -67.9316944,
    spanM: 46,
    file: "inirida-rio.webp",
    credit: "Río Inírida · foto de referencia Wikimedia Commons, CC BY-SA 4.0 · Atardecer rio inirida.jpg · coordenada OSM node 9438025649 del puerto · sprite pintado",
  },
  {
    id: "guaviare-iglesia",
    divipola: "95001",
    name: "Iglesia del centro de San José del Guaviare",
    lat: 2.5721994,
    lng: -72.6419024,
    spanM: 32,
    file: "carreno-catedral.webp",
    credit: "Iglesia del centro, San José del Guaviare · coordenada OSM way 119603145. No apareció foto libre de la fachada; el sprite es una iglesia pintada y no un calco",
  },
  {
    id: "guaviare-alcaldia",
    divipola: "95001",
    name: "Alcaldía de San José del Guaviare",
    lat: 2.5726797,
    lng: -72.6427892,
    spanM: 30,
    file: "valledupar-alcaldia.webp",
    credit: "Alcaldía de San José del Guaviare · coordenada OSM way 879012307. Sin foto libre verificada; el sprite es un edificio cívico pintado, no la fachada",
  },
  {
    id: "guaviare-gobernacion",
    divipola: "95001",
    name: "Centro Administrativo Departamental",
    lat: 2.5731658,
    lng: -72.6422301,
    spanM: 32,
    file: "valledupar-alcaldia.webp",
    credit: "Centro Administrativo Departamental del Guaviare · coordenada OSM node 1914935678. Sin foto libre verificada; el sprite es un edificio cívico pintado, no la fachada",
  },
  {
    id: "guaviare-rio",
    divipola: "95001",
    name: "Río Guaviare",
    lat: 2.5721406,
    lng: -72.6474506,
    spanM: 46,
    file: "guaviare-rio.webp",
    credit: "Río Guaviare · foto de referencia Wikimedia Commons, CC BY 3.0 · Atardecer del Rio Guaviare.JPG · coordenada OSM way 959538228 del puerto · sprite pintado",
  },
  {
    id: "carreno-catedral",
    divipola: "99001",
    name: "Catedral Nuestra Señora del Carmen",
    lat: 6.1847044,
    lng: -67.4826375,
    spanM: 34,
    file: "carreno-catedral.webp",
    credit: "Iglesia de Puerto Carreño · foto de referencia Wikimedia Commons, CC BY 3.0, CarlosE Duarte · Iglesia de Puerto Carreño - panoramio.jpg · coordenada OSM way 865185865 · sprite pintado",
  },
  {
    id: "carreno-gobernacion",
    divipola: "99001",
    name: "Gobernación del Vichada",
    lat: 6.1851677,
    lng: -67.4820283,
    spanM: 32,
    file: "valledupar-alcaldia.webp",
    credit: "Gobernación del Vichada · coordenada OSM way 444992317. Sin foto libre verificada; el sprite es un edificio cívico pintado, no la fachada",
  },
  {
    id: "carreno-rio",
    divipola: "99001",
    name: "Río Orinoco",
    lat: 6.1765278,
    lng: -67.4795833,
    spanM: 46,
    file: "guaviare-rio.webp",
    credit: "Río Orinoco en Puerto Carreño · coordenada OSM node 9438011222. La foto libre usada es el atardecer del río Guaviare, no el Orinoco; el sprite es un río pintado y no un calco del Orinoco",
  },
  {
    id: "76020-iglesia-perpetuo-socorro",
    divipola: "76020",
    name: "Iglesia Nuestra Señora del Perpetuo Socorro",
    lat: 4.6749125,
    lng: -75.781287,
    spanM: 36,
    file: "76020-iglesia-perpetuo-socorro.webp",
    credit: "Iglesia Nuestra Señora del Perpetuo Socorro, Alcalá · coordenada relation/21383022 · foto de referencia Wikimedia Commons, CC BY-SA 4.0, XalD · sprite pintado",
  },
  {
    id: "76845-parroquia-san-jose",
    divipola: "76845",
    name: "Parroquia San José",
    lat: 4.7031111,
    lng: -75.737343,
    spanM: 36,
    file: "76845-parroquia-san-jose.webp",
    credit: "Parroquia San José, Ulloa · coordenada way/323909727 · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Johnalex.monster · sprite pintado",
  },
  {
    id: "76041-parroquia-santa-ana",
    divipola: "76041",
    name: "Parroquia Santa Ana",
    lat: 4.795311,
    lng: -75.9945524,
    spanM: 36,
    file: "76041-parroquia-santa-ana.webp",
    credit: "Parroquia Santa Ana, Ansermanuevo · coordenada node/3100391881 · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Jennie Valdivieso Kondo (Jennie Kondo) · sprite pintado",
  },
  {
    id: "76823-parroquia-nuestra-senora-de-la-consolacion",
    divipola: "76823",
    name: "Parroquia Nuestra Señora de la Consolación",
    lat: 4.6083661,
    lng: -76.0826598,
    spanM: 36,
    file: "76823-parroquia-nuestra-senora-de-la-consolacion.webp",
    credit: "Parroquia Nuestra Señora de la Consolación, Toro · coordenada way/1559866285 · foto de referencia Wikimedia Commons, CC BY-SA 3.0, fredyossa · sprite pintado",
  },
  {
    id: "76403-iglesia-san-jose",
    divipola: "76403",
    name: "Iglesia San José",
    lat: 4.5227262,
    lng: -76.0361175,
    spanM: 36,
    file: "76403-iglesia-san-jose.webp",
    credit: "Iglesia San José, La Victoria · coordenada node/4782017742 · foto de referencia Wikimedia Commons, Public domain, Jyon · sprite pintado",
  },
  {
    id: "76834-parroquia-san-bartolome",
    divipola: "76834",
    name: "Parroquia San Bartolomé",
    lat: 4.0849968,
    lng: -76.1977186,
    spanM: 36,
    file: "76834-parroquia-san-bartolome.webp",
    credit: "Parroquia San Bartolomé, Tuluá · coordenada way/575422732 · foto de referencia Wikimedia Commons, CC BY 2.0, Andres Garzon · sprite pintado",
  },
  {
    id: "76111-catedral-san-pedro",
    divipola: "76111",
    name: "Catedral de San Pedro",
    lat: 3.8994903,
    lng: -76.3025486,
    spanM: 36,
    file: "76111-catedral-san-pedro.webp",
    credit: "Catedral de San Pedro, Buga · coordenada node/653984428 · foto de referencia Wikimedia Commons, CC BY-SA 3.0, Diego Carrejo Murillo · sprite pintado",
  },
  {
    id: "76111-basilica-senor-de-los-milagros",
    divipola: "76111",
    name: "Basílica Menor del Señor de los Milagros",
    lat: 3.8972328,
    lng: -76.3019917,
    spanM: 36,
    file: "76111-basilica-senor-de-los-milagros.webp",
    credit: "Basílica Menor del Señor de los Milagros, Buga · coordenada way/1202885973 · foto de referencia Wikimedia Commons, CC BY 3.0, Jordi Gomara (itaca2000) · sprite pintado",
  },
  {
    id: "76520-catedral-rosario-del-palmar",
    divipola: "76520",
    name: "Catedral de Nuestra Señora del Rosario del Palmar",
    lat: 3.5269112,
    lng: -76.3006526,
    spanM: 36,
    file: "76520-catedral-rosario-del-palmar.webp",
    credit: "Catedral de Nuestra Señora del Rosario del Palmar, Palmira · coordenada way/552002312 · foto de referencia Wikimedia Commons, CC BY 3.0, Yama2013 · sprite pintado",
  },
  {
    id: "76001-iglesia-la-ermita",
    divipola: "76001",
    name: "Iglesia La Ermita",
    lat: 3.4539857,
    lng: -76.5320233,
    spanM: 36,
    file: "76001-iglesia-la-ermita.webp",
    credit: "Iglesia La Ermita, Cali · coordenada way/208732806 · foto de referencia Wikimedia Commons, CC0, Juanes016 · sprite pintado",
  },
  {
    id: "76109-catedral-san-buenaventura",
    divipola: "76109",
    name: "Catedral de San Buenaventura",
    lat: 3.8896025,
    lng: -77.0769396,
    spanM: 36,
    file: "76109-catedral-san-buenaventura.webp",
    credit: "Catedral de San Buenaventura, Buenaventura · coordenada way/1301754170 · foto de referencia Wikimedia Commons, CC BY 4.0, Roboting · sprite pintado",
  },
  {
    id: "76736-basilica-san-luis-gonzaga",
    divipola: "76736",
    name: "Basílica San Luis Gonzaga",
    lat: 4.263764,
    lng: -75.9346725,
    spanM: 36,
    file: "76736-basilica-san-luis-gonzaga.webp",
    credit: "Basílica San Luis Gonzaga, Sevilla · coordenada way/358578454 · foto de referencia Wikimedia Commons, CC BY-SA 4.0, Heylandt · sprite pintado",
  },
  {
    id: "76622-iglesia-la-ermita",
    divipola: "76622",
    name: "Iglesia La Ermita",
    lat: 4.4119053,
    lng: -76.1575301,
    spanM: 36,
    file: "76622-iglesia-la-ermita.webp",
    credit: "Iglesia La Ermita, Roldanillo · coordenada way/697827667 · foto de referencia Wikimedia Commons, CC BY-SA 3.0, KaremBarreto · sprite pintado",
  },
  {
    id: "76113-iglesia-san-bernabe",
    divipola: "76113",
    name: "Iglesia principal San Bernabé",
    lat: 4.211199,
    lng: -76.1565018,
    spanM: 36,
    file: "76113-iglesia-san-bernabe.webp",
    credit: "Iglesia principal San Bernabé, Bugalagrande · coordenada way/568515017 · foto de referencia Wikimedia Commons, CC BY-SA 3.0, mibugalagrande.net · sprite pintado",
  },
  {
    id: "76130-iglesia-nuestra-senora-de-la-candelaria",
    divipola: "76130",
    name: "Iglesia Nuestra Señora de la Candelaria",
    lat: 3.4092961,
    lng: -76.3466253,
    spanM: 36,
    file: "76130-iglesia-nuestra-senora-de-la-candelaria.webp",
    credit: "Iglesia Nuestra Señora de la Candelaria, Candelaria · coordenada node/5357435667 · foto de referencia Wikimedia Commons, Public domain, Boninerd · sprite pintado",
  },
];

const cache = new Map<string, Promise<LandmarkSprite[]>>();
let extraDefs: Promise<LandmarkDef[]> | null = null;
let extraReady: LandmarkDef[] = [];

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}

function isLandmarkDef(value: unknown): value is LandmarkDef {
  if (!value || typeof value !== "object") return false;
  const item = value as LandmarkDef;
  return Boolean(item.id && item.divipola && item.name && item.file && item.credit && Number.isFinite(item.lat) && Number.isFinite(item.lng) && Number.isFinite(item.spanM));
}

function loadExtraLandmarks() {
  if (!extraDefs) {
    extraDefs = fetch("/sprites/hitos/manifest.json")
      .then(async (res) => (res.ok ? res.json() : []))
      .then((rows) => {
        extraReady = Array.isArray(rows) ? rows.filter(isLandmarkDef) : [];
        return extraReady;
      })
      .catch(() => {
        extraReady = [];
        return extraReady;
      });
  }
  return extraDefs;
}

async function defsFor(divipola: string) {
  const extra = await loadExtraLandmarks();
  const known = new Set(LANDMARKS.map((item) => item.id));
  const files = new Set(LANDMARKS.map((item) => item.file));
  const base = LANDMARKS.filter((item) => item.divipola === divipola);
  return [
    ...base,
    ...extra.filter((item) => {
      if (item.divipola !== divipola || known.has(item.id) || files.has(item.file)) return false;
      return !base.some((knownItem) => Math.hypot(knownItem.lat - item.lat, knownItem.lng - item.lng) < 0.0004);
    }),
  ];
}

export function landmarkFor(divipola: string, name: string | null | undefined) {
  if (!name) return null;
  const fold = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return [...LANDMARKS, ...extraReady].find((item) => item.divipola === divipola && fold.includes(item.name.slice(0, 12).toLowerCase())) ?? null;
}

export function landmarkCredits(divipola: string) {
  return [...LANDMARKS, ...extraReady].filter((item) => item.divipola === divipola).map((item) => item.credit);
}

export function paintedLandmark(id: string | null | undefined) {
  if (!id) return false;
  return LANDMARKS.some((item) => item.id === id) || extraReady.some((item) => item.id === id);
}

export async function landmarkAlbumSprite(divipola: string) {
  const marks = await defsFor(divipola);
  const civic = civicLandmark(marks);
  return civic ? `/sprites/hitos/${civic.file}` : null;
}

export function civicLandmark<T extends { name: string; lat: number; lng: number }>(marks: T[]) {
  const rank = (name: string) => {
    if (/catedral|bas[ií]lica/i.test(name)) return 0;
    if (/parroquia|iglesia/i.test(name)) return 1;
    if (/plaza|alcald/i.test(name)) return 2;
    return 3;
  };
  return [...marks].sort((a, b) => rank(a.name) - rank(b.name))[0] ?? null;
}

export function loadLandmarks(divipola: string) {
  const hit = cache.get(divipola);
  if (hit) return hit;
  const pending = defsFor(divipola).then(async (defs) => {
    const loaded = await Promise.all(defs.map(async (item) => {
      try {
        const image = await loadImage(`/sprites/hitos/${item.file}`);
        return { id: item.id, name: item.name, lat: item.lat, lng: item.lng, spanM: item.spanM, image, credit: item.credit };
      } catch {
        return null;
      }
    }));
    return loaded.filter((item): item is LandmarkSprite => item != null);
  });
  cache.set(divipola, pending);
  return pending;
}
