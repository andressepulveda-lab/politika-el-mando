#!/usr/bin/env python3
"""Integra hitos nuevos del almacén Valle/Eje si traen coordenada, autor y licencia.

No inventa municipios pendientes. Solo convierte PNG que aún no están en el juego.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
STORE = Path("/cursor/stores/store-5b664994-cf69-4065-b535-afad6c773813/politika-hitos-valle-eje")
LANDMARKS = ROOT / "src" / "game" / "cityLandmarks.ts"
SPRITES = ROOT / "public" / "sprites" / "hitos"
MANIFEST = SPRITES / "manifest.json"


def slug(text: str) -> str:
    folded = text.normalize("NFD") if hasattr(text, "normalize") else text
    import unicodedata

    folded = unicodedata.normalize("NFD", text)
    folded = "".join(ch for ch in folded if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", folded.lower()).strip("-")


def main() -> int:
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else STORE
    manifest_path = source / "manifest.json"
    if not manifest_path.exists():
        print(f"sin manifiesto en {source}")
        return 0
    rows = json.loads(manifest_path.read_text())
    code = LANDMARKS.read_text()
    extra = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else []
    known_files = set(re.findall(r'file: "([^"]+)"', code))
    known_files.update(item.get("file", "") for item in extra)
    known_points = [
        (div, float(lat), float(lng))
        for div, lat, lng in re.findall(
            r'divipola: "(\d+)".*?lat: ([0-9.\-]+).*?lng: ([0-9.\-]+)',
            code,
            re.S,
        )
    ]
    added = []
    for row in rows:
        archivo = str(row.get("archivo") or "")
        lat = row.get("lat")
        lon = row.get("lon")
        autor = str(row.get("autor") or "").strip()
        licencia = str(row.get("licencia") or "").strip()
        nombre = str(row.get("nombre") or "").strip()
        divipola = str(row.get("divipola") or "").strip()
        if not archivo or lat is None or lon is None or not autor or not licencia or not nombre or not divipola:
            print(f"omitido sin fuente completa: {archivo or nombre or '?'}")
            continue
        webp = Path(archivo).with_suffix(".webp").name
        png = source / archivo
        # Honda, Mompox y Valledupar reemplazan el sprite o el punto anterior.
        replace = divipola in {"73349", "13468", "20001"}
        if not replace and (webp in known_files or (SPRITES / webp).exists()):
            continue
        if not replace and any(div == divipola and abs(lat0 - float(lat)) < 0.0004 and abs(lng0 - float(lon)) < 0.0004 for div, lat0, lng0 in known_points):
            print(f"ya estaba {divipola} {nombre}")
            continue
        if not png.exists():
            print(f"falta PNG: {archivo}")
            continue
        existed = (SPRITES / webp).exists()
        image = Image.open(png).convert("RGBA")
        image.save(SPRITES / webp, "WEBP", quality=86, method=6)
        osm = str(row.get("osm_id") or "").strip()
        fuente_coord = str(row.get("fuente_coordenadas") or "").strip()
        municipio = str(row.get("municipio") or "").strip()
        credit = f"{nombre}, {municipio}"
        if osm:
            credit += f" · coordenada {osm}"
        elif fuente_coord:
            credit += f" · {fuente_coord}"
        credit += f" · foto de referencia Wikimedia Commons, {licencia}, {autor} · sprite pintado"
        entry = {
            "id": f"{divipola}-{slug(nombre)}",
            "divipola": divipola,
            "name": nombre,
            "lat": float(lat),
            "lng": float(lon),
            "spanM": 42 if row.get("tipo") == "catedral" else 36,
            "file": webp,
            "credit": credit,
        }
        extra = [item for item in extra if item.get("file") != webp and item.get("id") != entry["id"]]
        extra.append(entry)
        known_files.add(webp)
        added.append(webp)
        print(f"{'reemplazado' if replace and existed else 'integrado'} {webp}")
    MANIFEST.write_text(json.dumps(extra, ensure_ascii=False, indent=2) + "\n")
    print(f"nuevos: {len(added)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
