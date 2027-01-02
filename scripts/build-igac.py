#!/usr/bin/env python3
"""Prepara la cartografía IGAC 1:100.000 por municipio para el mapa del juego.

Filtra geometrías vacías, conserva solo los atributos que el mapa usa,
simplifica y redondea coordenadas. La salida va a public/__cursor/assets/igac
porque el juego la carga por URL y el paquete de publicación no la admite
dentro del límite de 50 MB.
"""

from __future__ import annotations

import json
import math
import os
from concurrent.futures import ProcessPoolExecutor, as_completed

STORE = os.environ.get(
    "IGAC_DIR",
    "/cursor/stores/store-5b664994-cf69-4065-b535-afad6c773813/politika-igac",
)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "__cursor", "assets", "igac")
LLUVIA = os.path.join(ROOT, "src", "game", "igacLluvia.ts")

# ~22 m. La fuente ya viene simplificada a 15 m; esto baja el peso de carga en móvil.
TOL_LINE = 0.00020
TOL_POLY = 0.00016
DECIMALS = 5

RURAL = {
    "Cerro",
    "Loma",
    "Cuchilla",
    "Peña",
    "Pena",
    "Serranía",
    "Serrania",
    "Páramo",
    "Paramo",
    "Alto",
    "Sitio",
    "Caserío",
    "Caserio",
    "Corregimiento",
    "Inspección de Policía",
    "Inspeccion de Policia",
    "Ciénaga",
    "Cienaga",
    "Laguna",
    "Quebrada",
    "Río",
    "Rio",
    "Caño",
    "Cano",
}


def clean_name(value):
    if value is None:
        return None
    text = str(value).strip()
    if not text or text == "None":
        return None
    return text


def clean_eje(value):
    text = clean_name(value)
    if not text:
        return None
    compact = text.replace(",", "").replace(".", "").replace(" ", "")
    if compact.isdigit():
        return None
    return text


def round_pt(pt):
    return [round(float(pt[0]), DECIMALS), round(float(pt[1]), DECIMALS)]


def dist_point_seg(point, start, end):
    dx = end[0] - start[0]
    dy = end[1] - start[1]
    length = dx * dx + dy * dy
    if length == 0:
        return math.hypot(point[0] - start[0], point[1] - start[1])
    t = max(0.0, min(1.0, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / length))
    return math.hypot(point[0] - (start[0] + t * dx), point[1] - (start[1] + t * dy))


def douglas_peucker(points, tolerance):
    if len(points) <= 2:
        return points
    stack = [(0, len(points) - 1)]
    keep = [False] * len(points)
    keep[0] = True
    keep[-1] = True
    while stack:
        start, end = stack.pop()
        max_dist = 0.0
        index = start
        for i in range(start + 1, end):
            dist = dist_point_seg(points[i], points[start], points[end])
            if dist > max_dist:
                max_dist = dist
                index = i
        if max_dist > tolerance:
            keep[index] = True
            stack.append((start, index))
            stack.append((index, end))
    return [point for point, flag in zip(points, keep) if flag]


def line_length_m(coords):
    total = 0.0
    for i in range(1, len(coords)):
        lng1, lat1 = coords[i - 1]
        lng2, lat2 = coords[i]
        kx = 111320 * math.cos(math.radians((lat1 + lat2) / 2))
        total += math.hypot((lng2 - lng1) * kx, (lat2 - lat1) * 110540)
    return total


def simplify_line(coords, tolerance):
    if not coords or len(coords) < 2:
        return None
    cleaned = []
    for pt in coords:
        if not isinstance(pt, (list, tuple)) or len(pt) < 2:
            continue
        rounded = round_pt(pt)
        if not cleaned or cleaned[-1] != rounded:
            cleaned.append(rounded)
    if len(cleaned) < 2:
        return None
    simplified = douglas_peucker(cleaned, tolerance)
    if len(simplified) < 2:
        return None
    if line_length_m(simplified) < 8:
        return None
    return simplified


def ring_area(ring):
    area = 0.0
    for i in range(1, len(ring)):
        area += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]
    return abs(area) / 2


def simplify_ring(ring, tolerance):
    if not ring or len(ring) < 4:
        return None
    cleaned = []
    for pt in ring:
        if not isinstance(pt, (list, tuple)) or len(pt) < 2:
            continue
        rounded = round_pt(pt)
        if not cleaned or cleaned[-1] != rounded:
            cleaned.append(rounded)
    if len(cleaned) >= 2 and cleaned[0] != cleaned[-1]:
        cleaned.append(cleaned[0])
    if len(cleaned) < 4:
        return None
    simplified = douglas_peucker(cleaned, tolerance)
    if simplified[0] != simplified[-1]:
        simplified.append(simplified[0])
    if len(simplified) < 4 or ring_area(simplified) < 1e-10:
        return None
    return simplified


def lines_of(geometry):
    if not geometry:
        return []
    kind = geometry.get("type")
    coords = geometry.get("coordinates")
    if not coords:
        return []
    if kind == "LineString":
        return [coords]
    if kind == "MultiLineString":
        return [line for line in coords if line]
    return []


def polygons_of(geometry):
    if not geometry:
        return []
    kind = geometry.get("type")
    coords = geometry.get("coordinates")
    if not coords:
        return []
    if kind == "Polygon":
        return [coords]
    if kind == "MultiPolygon":
        return [poly for poly in coords if poly]
    return []


def point_of(geometry):
    if not geometry or geometry.get("type") != "Point":
        return None
    coords = geometry.get("coordinates") or []
    if len(coords) < 2:
        return None
    return round_pt(coords)


def load_features(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as handle:
        data = json.load(handle)
    return data.get("features") or []


def build_municipality(code):
    base = os.path.join(STORE, "igac")
    drenajes = []
    for feature in load_features(os.path.join(base, "drenajes", f"{code}.geojson")):
        props = feature.get("properties") or {}
        name = clean_name(props.get("nombre"))
        kind = clean_name(props.get("tipo")) or "Drenaje sencillo"
        for line in lines_of(feature.get("geometry")):
            simplified = simplify_line(line, TOL_LINE)
            if not simplified:
                continue
            item = {"c": simplified, "t": kind}
            if name:
                item["n"] = name
            drenajes.append(item)

    doble = []
    for feature in load_features(os.path.join(base, "drenaje_doble", f"{code}.geojson")):
        props = feature.get("properties") or {}
        name = clean_name(props.get("nombre"))
        rings = []
        for polygon in polygons_of(feature.get("geometry")):
            outer = simplify_ring(polygon[0], TOL_POLY) if polygon else None
            if not outer:
                continue
            rings.append(outer)
        if not rings:
            continue
        item = {"r": rings}
        if name:
            item["n"] = name
        doble.append(item)

    cuerpos = []
    for feature in load_features(os.path.join(base, "cuerpos_agua", f"{code}.geojson")):
        props = feature.get("properties") or {}
        name = clean_name(props.get("nombre"))
        kind = clean_name(props.get("tipo")) or "Cuerpo de agua"
        rings = []
        for polygon in polygons_of(feature.get("geometry")):
            outer = simplify_ring(polygon[0], TOL_POLY) if polygon else None
            if outer:
                rings.append(outer)
        if not rings:
            continue
        item = {"t": kind, "r": rings}
        if name:
            item["n"] = name
        cuerpos.append(item)

    vias = []
    lluvia = {"sinPavimentar": 0, "soloSeco": 0, "ejes": []}
    for feature in load_features(os.path.join(base, "vias", f"{code}.geojson")):
        props = feature.get("properties") or {}
        eje = clean_eje(props.get("eje_vial")) or clean_eje(props.get("nombre"))
        tipo = clean_name(props.get("tipo_via"))
        superficie = clean_name(props.get("superficie"))
        acceso = clean_name(props.get("accesibilidad"))
        if superficie == "Sin pavimentar":
            lluvia["sinPavimentar"] += 1
        if acceso == "Transitable en tiempo seco":
            lluvia["soloSeco"] += 1
        if (superficie == "Sin pavimentar" or acceso == "Transitable en tiempo seco") and eje:
            if eje not in lluvia["ejes"] and len(lluvia["ejes"]) < 4:
                lluvia["ejes"].append(eje)
        for line in lines_of(feature.get("geometry")):
            simplified = simplify_line(line, TOL_LINE)
            if not simplified:
                continue
            item = {"c": simplified}
            if eje:
                item["e"] = eje
            if tipo:
                item["tv"] = tipo
            if superficie:
                item["s"] = superficie
            if acceso:
                item["a"] = acceso
            vias.append(item)

    nombres = []
    seen = set()
    for feature in load_features(os.path.join(base, "nombres_geograficos", f"{code}.geojson")):
        props = feature.get("properties") or {}
        name = clean_name(props.get("nombre"))
        kind = clean_name(props.get("tipo"))
        point = point_of(feature.get("geometry"))
        if not name or not kind or not point or kind not in RURAL:
            continue
        key = (name, kind, point[0], point[1])
        if key in seen:
            continue
        seen.add(key)
        nombres.append({"n": name, "t": kind, "p": point})

    pack = {
        "id": code,
        "d": drenajes,
        "dd": doble,
        "a": cuerpos,
        "v": vias,
        "g": nombres,
    }
    if not any((drenajes, doble, cuerpos, vias, nombres)):
        return code, None, lluvia
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"{code}.json")
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(pack, handle, ensure_ascii=False, separators=(",", ":"))
    return code, os.path.getsize(path), lluvia


def municipality_codes():
    folder = os.path.join(STORE, "igac", "drenajes")
    codes = []
    for name in os.listdir(folder):
        if name.endswith(".geojson"):
            codes.append(name[: -len(".geojson")])
    codes.sort()
    return codes


def write_lluvia(rows):
    lines = [
        "/** Resumen de vías IGAC 1:100.000. Solo atributos publicados: superficie y accesibilidad. */",
        "export interface IgacLluvia {",
        "  sinPavimentar: number;",
        "  soloSeco: number;",
        "  ejes: string[];",
        "}",
        "",
        "export const IGAC_LLUVIA: Record<string, IgacLluvia> = {",
    ]
    for code in sorted(rows):
        row = rows[code]
        if row["sinPavimentar"] <= 0 and row["soloSeco"] <= 0:
            continue
        ejes = json.dumps(row["ejes"], ensure_ascii=False)
        lines.append(
            f'  "{code}": {{ sinPavimentar: {row["sinPavimentar"]}, soloSeco: {row["soloSeco"]}, ejes: {ejes} }},'
        )
    lines.append("};")
    lines.append("")
    with open(LLUVIA, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


SHARD_LIMIT = 1_200_000


def municipal_files():
    if not os.path.isdir(OUT):
        return []
    names = []
    for name in os.listdir(OUT):
        if len(name) == 10 and name.endswith(".json") and name[:5].isdigit():
            names.append(name)
    names.sort()
    return names


def shard_files():
    if not os.path.isdir(OUT):
        return []
    return sorted(name for name in os.listdir(OUT) if name.startswith("s") and name.endswith(".json"))


def pack_shards():
    """Agrupa municipios en pocos archivos. La app publicada admite 2000 assets."""
    files = municipal_files()
    if not files:
        return 0
    index = {}
    shard = {}
    size = 0
    serial = 0

    def flush():
        nonlocal shard, size, serial
        if not shard:
            return
        name = f"s{serial:03d}"
        path = os.path.join(OUT, f"{name}.json")
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(shard, handle, ensure_ascii=False, separators=(",", ":"))
        for code in shard:
            index[code] = name
        serial += 1
        shard = {}
        size = 0

    for name in files:
        path = os.path.join(OUT, name)
        with open(path, encoding="utf-8") as handle:
            raw = handle.read()
        if shard and size + len(raw) > SHARD_LIMIT:
            flush()
        shard[name[:5]] = json.loads(raw)
        size += len(raw)
    flush()
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as handle:
        json.dump(index, handle, ensure_ascii=False, separators=(",", ":"))
    for name in files:
        os.remove(os.path.join(OUT, name))
    return serial


def main():
    municipal = municipal_files()
    sharded = os.path.exists(os.path.join(OUT, "index.json")) and len(shard_files()) >= 20
    if municipal and os.environ.get("IGAC_REBUILD") != "1" and os.path.exists(LLUVIA):
        packed = pack_shards()
        print(json.dumps({"igac": "agrupado", "lotes": packed}))
        return
    if sharded and os.environ.get("IGAC_REBUILD") != "1" and os.path.exists(LLUVIA):
        print(json.dumps({"igac": "assets-existentes"}))
        return
    if not os.path.isdir(os.path.join(STORE, "igac", "drenajes")):
        if municipal or sharded:
            print(json.dumps({"igac": "assets-existentes", "store": "ausente"}))
            return
        print(json.dumps({"igac": "ausente", "store": STORE}))
        return
    codes = municipality_codes()
    lluvia = {}
    written = 0
    raw = 0
    workers = min(8, os.cpu_count() or 2)
    with ProcessPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(build_municipality, code) for code in codes]
        for future in as_completed(futures):
            code, size, row = future.result()
            lluvia[code] = row
            if size:
                written += 1
                raw += size
    write_lluvia(lluvia)
    packed = pack_shards()
    print(json.dumps({
        "igac": "listo",
        "municipios": written,
        "lotes": packed,
        "raw_mb": round(raw / 1e6, 2),
        "lluvia": sum(1 for row in lluvia.values() if row["sinPavimentar"] or row["soloSeco"]),
    }))


if __name__ == "__main__":
    main()
