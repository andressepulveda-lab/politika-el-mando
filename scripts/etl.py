#!/usr/bin/env python3
"""ETL de fuentes oficiales colombianas hacia JSON jugable.

Descarga (si hace falta) y consolida:
- DANE DIVIPOLA municipios y departamentos (datos.gov.co gdxc-w37w, vcjz-niiq)
- DANE proyecciones de población municipal 2018-2042
- ART municipios PDET (idrk-ba8y)
- CGR certificación Ley 617 (vztn-viv4), última vigencia disponible
- INS IRCA (nxt2-39c3), última vigencia municipal
- DNP Medición de Desempeño Municipal (nkjx-rsq7), vigencia 2020
- DNP Operaciones Efectivas de Caja 2024 (municipios y departamentos)
- SECOP II contratos electrónicos (jbjy-vk9h), firmas desde 2024-01-01
- geoBoundaries COL ADM1/ADM2 simplificado (fuente IGAC / DANE)

Las cifras oficiales se marcan con fuente. Lo que falte se estima y se marca
como estimado: nunca se presenta una estimación como dato oficial.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "public" / "data"

SOURCES = {
    "divipola_mpios.json": "https://www.datos.gov.co/resource/gdxc-w37w.json?$limit=5000",
    "divipola_dptos.json": "https://www.datos.gov.co/resource/vcjz-niiq.json?$limit=100",
    "pdet.json": "https://www.datos.gov.co/resource/idrk-ba8y.json?$limit=500",
    "ley617.json": "https://www.datos.gov.co/resource/vztn-viv4.json?$limit=20000",
    "irca.json": "https://www.datos.gov.co/resource/nxt2-39c3.json?$limit=50000",
    "mdm.json": "https://www.datos.gov.co/resource/nkjx-rsq7.json?$limit=50000",
    "poblacion.xlsx": "https://www.dane.gov.co/files/censo2018/proyecciones-de-poblacion/Municipal/PPED-AreaMun-2018-2042_VP.xlsx",
    "oec_mun.xlsx": "https://colaboracion.dnp.gov.co/CDT/Desarrollo%20Territorial/CIFFIT_ArchivosConsolidados/HistoricoOEC_Con_SGR_Para_Municipios_Periodo_2000_2024.xlsx",
    "oec_dep.xlsx": "https://colaboracion.dnp.gov.co/CDT/Desarrollo%20Territorial/CIFFIT_ArchivosConsolidados/OEC_2000_2024_Departamentos.xlsx",
    "adm1.geojson": "https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/COL/ADM1/geoBoundaries-COL-ADM1_simplified.geojson",
    "adm2.geojson": "https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/COL/ADM2/geoBoundaries-COL-ADM2_simplified.geojson",
}

SECOP_QUERY = (
    "https://www.datos.gov.co/resource/jbjy-vk9h.json?"
    + urllib.parse.urlencode(
        {
            "$select": "ciudad,departamento,modalidad_de_contratacion,count(*) as contratos,sum(valor_del_contrato) as valor",
            "$where": "fecha_de_firma >= '2024-01-01T00:00:00.000'",
            "$group": "ciudad,departamento,modalidad_de_contratacion",
            "$limit": "50000",
        }
    )
)

# Ley 617 de 2000, arts. 6 y 7 (municipios) y arts. 4 y 5 (departamentos).
MUNI_CAP = {
    "Especial": 50,
    "Primera": 65,
    "Segunda": 70,
    "Tercera": 70,
    "Cuarta": 80,
    "Quinta": 80,
    "Sexta": 80,
}
DEP_CAP = {"Especial": 50, "Primera": 55, "Segunda": 60, "Tercera": 60, "Cuarta": 70}

REGION = {
    "05": "andino",
    "08": "caribe",
    "11": "ciudad",
    "13": "caribe",
    "15": "andino",
    "17": "cafetero",
    "18": "amazonia",
    "19": "pacifico",
    "20": "caribe",
    "23": "caribe",
    "25": "andino",
    "27": "pacifico",
    "41": "andino",
    "44": "caribe",
    "47": "caribe",
    "50": "llano",
    "52": "pacifico",
    "54": "andino",
    "63": "cafetero",
    "66": "cafetero",
    "68": "andino",
    "70": "caribe",
    "73": "andino",
    "76": "cafetero",
    "81": "llano",
    "85": "llano",
    "86": "amazonia",
    "88": "caribe",
    "91": "amazonia",
    "94": "amazonia",
    "95": "amazonia",
    "97": "amazonia",
    "99": "llano",
}

# Municipios costeros o de frontera usados solo como regla territorial de juego,
# no como estadística oficial. La lista se limita a casos inequívocos.
BORDERISH = {
    "88001",
    "88564",
    "52835",
    "54810",
    "54405",
    "54001",
    "81001",
    "91001",
    "94001",
    "97001",
    "99001",
    "99524",
    "18001",
    "27001",
    "76109",
    "47001",
    "13001",
    "08001",
}


def fetch(url: str, dest: Path) -> None:
    if dest.exists() and dest.stat().st_size > 100:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "CuatrienioETL/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp:
        dest.write_bytes(resp.read())


def norm(value: str) -> str:
    text = unicodedata.normalize("NFD", value or "")
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = text.upper()
    text = text.replace("D.C.", "DC").replace("D C", "DC")
    return re.sub(r"[^A-Z0-9]", "", text)


def title_es(value: str) -> str:
    small = {"de", "del", "la", "las", "los", "y", "el"}
    parts = re.split(r"(\s+)", (value or "").strip().lower())
    out = []
    for i, part in enumerate(parts):
        if not part.strip():
            out.append(part)
            continue
        if i > 0 and part in small:
            out.append(part)
        else:
            out.append(part[:1].upper() + part[1:])
    text = "".join(out)
    return text.replace("D.c.", "D.C.").replace("Bogotá, D.c.", "Bogotá D.C.")


def num(value) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        if isinstance(value, float) and math.isnan(value):
            return None
        return float(value)
    text = str(value).strip().replace(",", ".")
    if text in {"", "NA", "ND", "None"}:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def coord(value: str) -> float:
    return float(str(value).replace(",", "."))


def round_geom(geom, nd=3):
    def walk(node):
        if isinstance(node, (list, tuple)):
            if node and isinstance(node[0], (int, float)):
                return [round(float(node[0]), nd), round(float(node[1]), nd)]
            return [walk(child) for child in node]
        return node

    coordinates = walk(geom["coordinates"])
    # d3-geo espera anillos exteriores antihorarios. geoBoundaries suele venir al revés
    # y entonces cada polígono se dibuja como el complemento (un rectángulo).
    if geom["type"] == "Polygon":
        coordinates = [list(reversed(ring)) for ring in coordinates]
    elif geom["type"] == "MultiPolygon":
        coordinates = [[list(reversed(ring)) for ring in poly] for poly in coordinates]
    return {"type": geom["type"], "coordinates": coordinates}


def concejo_seats(pop: int) -> int:
    # Ley 136 de 1994, art. 22.
    if pop <= 5000:
        return 7
    if pop <= 10000:
        return 9
    if pop <= 20000:
        return 11
    if pop <= 50000:
        return 13
    if pop <= 100000:
        return 15
    if pop <= 250000:
        return 17
    if pop <= 1000000:
        return 19
    return 21


def asamblea_seats(pop: int) -> int:
    # Rango constitucional (art. 299): 11 a 31. Escala de juego por población
    # departamental; no es el acto de la Registraduría de una elección concreta.
    if pop < 300000:
        return 11
    if pop < 700000:
        return 13
    if pop < 1000000:
        return 15
    if pop < 1500000:
        return 17
    if pop < 2000000:
        return 21
    if pop < 4000000:
        return 26
    return 31


def load_population() -> dict[str, dict]:
    import openpyxl

    wb = openpyxl.load_workbook(RAW / "poblacion.xlsx", read_only=True, data_only=True)
    ws = wb["PobMunicipalxÁrea"]
    out: dict[str, dict] = {}
    for i, row in enumerate(ws.iter_rows(values_only=True)):
        if i < 9 or not row or row[2] is None:
            continue
        code = str(row[2]).zfill(5)
        year = int(row[4])
        area = str(row[5])
        total = int(row[6] or 0)
        if year != 2026:
            continue
        slot = out.setdefault(code, {"total": None, "cabecera": None, "rural": None, "year": 2026})
        if area == "Total":
            slot["total"] = total
        elif area == "Cabecera Municipal":
            slot["cabecera"] = total
        elif "Rural" in area:
            slot["rural"] = total
    return out


def load_oec_mun() -> dict[str, dict]:
    import openpyxl

    wb = openpyxl.load_workbook(RAW / "oec_mun.xlsx", read_only=True, data_only=True)
    ws = wb.active
    out = {}
    for i, row in enumerate(ws.iter_rows(values_only=True)):
        if i < 17 or not row or row[1] is None or row[3] != 2024:
            continue
        code = str(row[1]).zfill(5)
        # Cifras en millones de pesos corrientes. Se guardan en pesos.
        def pesos(idx):
            value = num(row[idx])
            return None if value is None else round(value * 1_000_000)

        out[code] = {
            "year": 2024,
            "ingresosTotales": pesos(4),
            "ingresosCorrientes": pesos(5),
            "tributarios": pesos(6),
            "predial": pesos(7),
            "ica": pesos(8),
            "sobretasaGasolina": pesos(9),
            "otrosTributarios": pesos(10),
            "noTributarios": pesos(11),
            "transferenciasCorrientes": pesos(12),
            "transferenciasNacionCorrientes": pesos(13),
            "gastosTotales": pesos(15),
            "funcionamiento": pesos(17),
            "regalias": pesos(24),
            "transferenciasNacionCapital": pesos(25),
            "cofinanciacion": pesos(26),
            "inversion": pesos(29),
            "deficit": pesos(31),
            "creditoNeto": pesos(33),
        }
    return out


def load_oec_dep() -> dict[str, dict]:
    import openpyxl

    wb = openpyxl.load_workbook(RAW / "oec_dep.xlsx", read_only=True, data_only=True)
    ws = wb[wb.sheetnames[0]]
    out = {}
    for i, row in enumerate(ws.iter_rows(values_only=True)):
        if i < 16 or not row or row[0] is None or row[2] != 2024:
            continue
        code = str(row[0]).zfill(2)

        def pesos(idx):
            value = num(row[idx])
            return None if value is None else round(value * 1_000_000)

        out[code] = {
            "year": 2024,
            "ingresosTotales": pesos(3),
            "ingresosCorrientes": pesos(4),
            "tributarios": pesos(5),
            "cerveza": pesos(6),
            "licores": pesos(7),
            "cigarrillos": pesos(8),
            "registro": pesos(9),
            "vehiculos": pesos(10),
            "sobretasaGasolina": pesos(11),
            "funcionamiento": pesos(20),
            "transferenciasNacionCapital": pesos(29),
            "cofinanciacion": pesos(31),
            "regalias": pesos(32),
            "gastosTotales": pesos(18),
        }
    return out


def latest_ley617(rows: list[dict]) -> dict[str, dict]:
    best: dict[str, dict] = {}
    for row in rows:
        chip = str(row.get("codigochip") or "")
        year = str(row.get("vigencia") or "")
        if not chip or not year:
            continue
        prev = best.get(chip)
        if prev is None or year > str(prev.get("vigencia")):
            best[chip] = row
    return best


def match_ley617(name: str, dept: str, kind: str, index: dict[str, dict]) -> dict | None:
    target = norm(name)
    dept_n = norm(dept)
    if target.startswith("BOGOTA") and kind == "municipio":
        for row in index.values():
            if norm(str(row.get("nombremunicipiodepartamento") or "")).startswith("BOGOTA"):
                return row
    candidates = []
    for row in index.values():
        label = str(row.get("nombremunicipiodepartamento") or "")
        label_n = norm(label)
        is_dep = label_n.startswith("DEPARTAMENTO")
        if kind == "departamento" and not is_dep:
            continue
        if kind == "municipio" and is_dep:
            continue
        dept_field = norm(str(row.get("departamento") or ""))
        dept_ok = kind == "departamento" or dept_n[:5] in dept_field or dept_field[:5] in dept_n or "DISTRITO" in dept_field
        if target and target in label_n and dept_ok:
            candidates.append(row)
    if not candidates:
        return None
    candidates.sort(key=lambda row: len(norm(str(row.get("nombremunicipiodepartamento") or ""))))
    return candidates[0]


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        print("fetch", name)
        fetch(url, RAW / name)
    secop_path = RAW / "secop_mod.json"
    if not secop_path.exists():
        print("fetch secop")
        fetch(SECOP_QUERY, secop_path)

    mpios = json.loads((RAW / "divipola_mpios.json").read_text())
    dptos = json.loads((RAW / "divipola_dptos.json").read_text())
    pdet_rows = json.loads((RAW / "pdet.json").read_text())
    ley_rows = json.loads((RAW / "ley617.json").read_text())
    irca_rows = json.loads((RAW / "irca.json").read_text())
    mdm_rows = json.loads((RAW / "mdm.json").read_text())
    secop_rows = json.loads(secop_path.read_text())

    pop = load_population()
    oec_m = load_oec_mun()
    oec_d = load_oec_dep()
    ley_index = latest_ley617(ley_rows)
    pdet = {str(r["cod_muni"]).zfill(5): r for r in pdet_rows}

    irca_latest: dict[str, dict] = {}
    for row in irca_rows:
        code = str(row.get("municipiocodigo") or "")
        if not code or code == "#TODOS":
            continue
        year = str(row.get("a_o") or "")
        prev = irca_latest.get(code)
        if prev is None or year > str(prev.get("a_o")):
            irca_latest[code.zfill(5)] = row

    mdm_latest: dict[str, dict] = {}
    for row in mdm_rows:
        if row.get("indicador") != "MDM" or not row.get("dato"):
            continue
        code = str(row.get("codigo_entidad") or "").zfill(5)
        year = str(row.get("anio") or "")
        prev = mdm_latest.get(code)
        if prev is None or year > str(prev.get("anio")):
            mdm_latest[code] = row

    secop_by_name: dict[tuple[str, str], dict] = defaultdict(lambda: {"contratos": 0, "valor": 0.0, "modalidades": defaultdict(lambda: {"contratos": 0, "valor": 0.0})})
    for row in secop_rows:
        key = (norm(str(row.get("ciudad") or "")), norm(str(row.get("departamento") or "")))
        contratos = int(float(row.get("contratos") or 0))
        valor = float(row.get("valor") or 0)
        bucket = secop_by_name[key]
        bucket["contratos"] += contratos
        bucket["valor"] += valor
        mod = str(row.get("modalidad_de_contratacion") or "No definido")
        bucket["modalidades"][mod]["contratos"] += contratos
        bucket["modalidades"][mod]["valor"] += valor

    # Department population = sum of DIVIPOLA units with 2026 projection.
    dep_pop = defaultdict(int)
    municipalities = []
    missing_pop = 0
    for row in mpios:
        kind = row.get("tipo_municipio")
        if kind not in {"Municipio", "Isla"}:
            continue
        code = str(row["cod_mpio"]).zfill(5)
        dpto = str(row["cod_dpto"]).zfill(2)
        p = pop.get(code, {})
        total = p.get("total")
        if not total:
            missing_pop += 1
            total = 0
        dep_pop[dpto] += total or 0
        # San Andrés isla (DIVIPOLA 88001, tipo Isla) entra en la población.
        # No entra al catálogo de alcaldías: OEC municipal y Ley 617 no traen ficha propia.
        if kind == "Isla":
            continue
        municipalities.append((row, code, dpto, p, total or 0))

    # Category medians from official OEC, used only when a figure is missing.
    cat_samples: dict[str, list[float]] = defaultdict(list)

    territories = []
    for row, code, dpto, p, total in municipalities:
        name = title_es(row["nom_mpio"])
        dept_name = title_es(row["dpto"])
        ley = match_ley617(row["nom_mpio"], row["dpto"], "municipio", ley_index)
        categoria = (ley or {}).get("categoria") or None
        limite = num((ley or {}).get("limitelegalgastodepartamentomunicipio"))
        if limite is None and categoria in MUNI_CAP:
            limite = MUNI_CAP[categoria]
        icld = num((ley or {}).get("totalicldnetodepartamentomunicipio"))
        gf = num((ley or {}).get("totalgastosfuncionamientodepartamentomunicipio"))
        gf_ratio = num((ley or {}).get("indicadorley617gficlddepartamentomunicipio"))
        oec = oec_m.get(code)
        irca = irca_latest.get(code)
        mdm = mdm_latest.get(code)
        sec = secop_by_name.get((norm(row["nom_mpio"]), norm(row["dpto"])))
        if sec is None:
            sec = secop_by_name.get((norm(name), norm(dept_name)))
        if sec is None and code == "11001":
            for key, bucket in secop_by_name.items():
                if key[0] in {"BOGOTA", "BOGOTADC", "DISTRITOCAPITAL"} or "DISTRITO" in key[1]:
                    if sec is None:
                        sec = {"contratos": 0, "valor": 0.0, "modalidades": defaultdict(lambda: {"contratos": 0, "valor": 0.0})}
                    sec["contratos"] += bucket["contratos"]
                    sec["valor"] += bucket["valor"]
                    for mod, vals in bucket["modalidades"].items():
                        sec["modalidades"][mod]["contratos"] += vals["contratos"]
                        sec["modalidades"][mod]["valor"] += vals["valor"]

        rural_share = None
        if p.get("total") and p.get("rural") is not None:
            rural_share = round(p["rural"] / p["total"], 4)

        facts = {
            "population": {
                "value": total or None,
                "cabecera": p.get("cabecera"),
                "rural": p.get("rural"),
                "year": 2026,
                "source": "DANE, proyecciones municipales por área, CNPV 2018, serie 2018-2042 (actualización 2025)",
                "status": "oficial" if total else "faltante",
            },
            "irca": None,
            "mdm": None,
            "ley617": None,
            "oec": None,
            "secop": None,
        }
        if irca and num(irca.get("irca")) is not None:
            facts["irca"] = {
                "value": num(irca.get("irca")),
                "nivel": irca.get("nivel_de_riesgo"),
                "urbano": num(irca.get("ircaurbano")),
                "rural": num(irca.get("ircarural")),
                "year": int(irca.get("a_o")),
                "source": "INS SIVICAP, IRCA promedio anual (datos.gov.co nxt2-39c3)",
                "status": "oficial",
            }
        if mdm:
            facts["mdm"] = {
                "value": round(float(mdm["dato"]), 2),
                "year": int(mdm["anio"]),
                "grupo": mdm.get("etiqueta"),
                "source": "DNP, Medición de Desempeño Municipal (datos.gov.co nkjx-rsq7)",
                "status": "oficial",
            }
        if ley:
            facts["ley617"] = {
                "categoria": categoria,
                "limiteFuncionamientoPct": limite,
                "icld": None if icld is None else round(icld),
                "gastosFuncionamiento": None if gf is None else round(gf),
                "gfSobreIcldPct": gf_ratio,
                "year": int(ley.get("vigencia")),
                "source": "Contraloría General de la República, certificación Ley 617 (datos.gov.co vztn-viv4)",
                "status": "oficial",
            }
        if oec:
            facts["oec"] = {
                **oec,
                "source": "DNP, Operaciones Efectivas de Caja municipales 2024, cifras convertidas de millones a pesos",
                "status": "oficial",
            }
            if categoria and oec.get("ingresosTotales"):
                cat_samples[categoria].append(oec["ingresosTotales"])
        if sec and sec["contratos"]:
            mods = {
                k: {"contratos": v["contratos"], "valor": round(v["valor"])}
                for k, v in sorted(sec["modalidades"].items(), key=lambda kv: -kv[1]["contratos"])[:8]
            }
            facts["secop"] = {
                "contratosDesde2024": sec["contratos"],
                "valorDesde2024": round(sec["valor"]),
                "modalidades": mods,
                "source": "Colombia Compra Eficiente, SECOP II contratos electrónicos (datos.gov.co jbjy-vk9h), firmas desde 2024-01-01, agregados por ciudad y departamento de la entidad",
                "status": "oficial",
            }

        territories.append(
            {
                "id": code,
                "kind": "municipio",
                "name": name,
                "departmentId": dpto,
                "departmentName": "Bogotá D.C." if dpto == "11" else dept_name,
                "lat": coord(row["latitud"]),
                "lon": coord(row["longitud"]),
                "region": "ciudad" if code in {"11001", "05001", "08001", "76001", "13001"} else REGION.get(dpto, "andino"),
                "pdet": code in pdet,
                "pdetSubregion": (pdet.get(code) or {}).get("nom_subreg"),
                "border": code in BORDERISH or dpto in {"88", "91", "94", "97", "99"},
                "ruralShare": rural_share,
                "seats": concejo_seats(total or 1),
                "facts": facts,
            }
        )

    # Estimate missing fiscal anchors from category medians, clearly marked.
    medians = {}
    for cat, values in cat_samples.items():
        values = sorted(values)
        medians[cat] = values[len(values) // 2]

    dept_irca = defaultdict(list)
    dept_mdm = defaultdict(list)
    for t in territories:
        if t["facts"]["irca"]:
            dept_irca[t["departmentId"]].append(t["facts"]["irca"]["value"])
        if t["facts"]["mdm"]:
            dept_mdm[t["departmentId"]].append(t["facts"]["mdm"]["value"])

    for t in territories:
        cat = (t["facts"]["ley617"] or {}).get("categoria") or "Sexta"
        if t["facts"]["oec"] is None:
            median = medians.get(cat) or medians.get("Sexta") or 8_000_000_000
            t["facts"]["oec"] = {
                "year": 2024,
                "ingresosTotales": round(median),
                "predial": None,
                "ica": None,
                "source": "Estimado con la mediana de ingresos OEC 2024 de municipios de la misma categoría Ley 617. No es una cifra oficial de este municipio.",
                "status": "estimado",
            }
        if t["facts"]["ley617"] is None:
            t["facts"]["ley617"] = {
                "categoria": cat,
                "limiteFuncionamientoPct": MUNI_CAP.get(cat, 80),
                "icld": None,
                "source": "Categoría no hallada en la certificación CGR descargada; se aplica el tope legal de la categoría estimada. No es la certificación oficial de este municipio.",
                "status": "estimado",
            }
        if t["facts"]["irca"] is None:
            vals = dept_irca.get(t["departmentId"]) or [20]
            t["facts"]["irca"] = {
                "value": round(sorted(vals)[len(vals) // 2], 2),
                "nivel": "Estimado",
                "year": 2025,
                "source": "IRCA municipal no disponible en la última vigencia INS; se usa la mediana departamental. No es el IRCA oficial de este municipio.",
                "status": "estimado",
            }
        if t["facts"]["mdm"] is None:
            vals = dept_mdm.get(t["departmentId"]) or [50]
            t["facts"]["mdm"] = {
                "value": round(sorted(vals)[len(vals) // 2], 2),
                "year": 2020,
                "source": "MDM no disponible; se usa la mediana departamental DNP 2020. No es el puntaje oficial de este municipio.",
                "status": "estimado",
            }
        if t["facts"]["population"]["status"] != "oficial":
            t["facts"]["population"]["source"] = "Población DANE 2026 no cruzó con este código DIVIPOLA."
            t["facts"]["population"]["status"] = "faltante"

    departments = []
    dpto_meta = {str(r["codigo_departamento"]).zfill(2): r for r in dptos}
    for code, meta in sorted(dpto_meta.items()):
        name = "Bogotá D.C." if code == "11" else title_es(meta["nombre_departamento"])
        ley = match_ley617(meta["nombre_departamento"], meta["nombre_departamento"], "departamento", ley_index)
        oec = oec_d.get(code)
        pop_d = dep_pop.get(code) or 0
        departments.append(
            {
                "id": code,
                "kind": "departamento",
                "name": name,
                "departmentId": code,
                "departmentName": name,
                "lat": coord(meta["latitud"]),
                "lon": coord(meta["longitud"]),
                "region": "ciudad" if code == "11" else REGION.get(code, "andino"),
                "pdet": False,
                "border": code in {"88", "91", "94", "97", "99", "54", "81", "52", "27"},
                "ruralShare": None,
                "seats": 21 if code == "11" else asamblea_seats(pop_d or 1),
                "facts": {
                    "population": {
                        "value": pop_d or None,
                        "year": 2026,
                        "source": "Suma de proyecciones DANE 2026 de los municipios DIVIPOLA del departamento, incluida San Andrés isla cuando aplica",
                        "status": "oficial" if pop_d else "faltante",
                    },
                    "ley617": {
                        "categoria": (ley or {}).get("categoria"),
                        "limiteFuncionamientoPct": num((ley or {}).get("limitelegalgastodepartamentomunicipio"))
                        or DEP_CAP.get((ley or {}).get("categoria") or "", 70),
                        "icld": None if not ley else (None if num(ley.get("totalicldnetodepartamentomunicipio")) is None else round(num(ley.get("totalicldnetodepartamentomunicipio")))),
                        "gastosFuncionamiento": None if not ley else (None if num(ley.get("totalgastosfuncionamientodepartamentomunicipio")) is None else round(num(ley.get("totalgastosfuncionamientodepartamentomunicipio")))),
                        "gfSobreIcldPct": None if not ley else num(ley.get("indicadorley617gficlddepartamentomunicipio")),
                        "year": None if not ley else int(ley.get("vigencia")),
                        "source": "Contraloría General de la República, certificación Ley 617 (datos.gov.co vztn-viv4)"
                        if ley
                        else "Sin certificación departamental en el corte descargado",
                        "status": "oficial" if ley else "faltante",
                    },
                    "oec": (
                        {
                            **oec,
                            "source": "DNP, Operaciones Efectivas de Caja departamentos 2024, millones convertidos a pesos",
                            "status": "oficial",
                        }
                        if oec
                        else {
                            "year": 2024,
                            "ingresosTotales": None,
                            "source": "Bogotá D.C. no figura como gobernación en la OEC departamental; su ejecución está en la OEC municipal de Bogotá.",
                            "status": "faltante",
                        }
                    ),
                    "irca": None,
                    "mdm": None,
                    "secop": None,
                },
            }
        )

    # Attach Bogotá municipal OEC to the capital district department card when needed.
    bogota_m = next(t for t in territories if t["id"] == "11001")
    for dep in departments:
        if dep["id"] == "11":
            dep["facts"]["oec"] = bogota_m["facts"]["oec"]
            dep["facts"]["irca"] = bogota_m["facts"]["irca"]
            dep["facts"]["mdm"] = bogota_m["facts"]["mdm"]
            dep["facts"]["secop"] = bogota_m["facts"]["secop"]
            dep["facts"]["ley617"] = bogota_m["facts"]["ley617"]

    nation = {
        "id": "CO",
        "kind": "nacion",
        "name": "Presidencia de la República",
        "departmentId": "11",
        "departmentName": "Colombia",
        "lat": 4.65,
        "lon": -74.1,
        "region": "ciudad",
        "pdet": False,
        "border": True,
        "ruralShare": None,
        "seats": 102,
        "facts": {
            "population": {
                "value": sum(dep_pop.values()),
                "year": 2026,
                "source": "Suma de proyecciones DANE 2026 de los municipios DIVIPOLA, incluida San Andrés isla (88001)",
                "status": "oficial",
            },
            "pgn": {
                "year": 2026,
                "total": 546_975_198_920_436,
                "funcionamiento": 358_100_000_000_000,
                "deuda": 97_190_000_000_000,
                "inversion": 88_400_000_000_000,
                "source": "PGN 2026 liquidado por Decreto 1477 de 2025. Totales de funcionamiento, deuda e inversión según el texto aprobado reportado por Minhacienda / Congreso; el total corresponde a la ley de presupuesto 2026.",
                "status": "oficial",
            },
            "deudaPib": {
                "value": 62.91,
                "year": 2025,
                "source": "Deuda bruta del Gobierno Nacional Central, 31 dic 2025, Ministerio de Hacienda, serie difundida por Banco de la República",
                "status": "oficial",
            },
            "sgpNacional": {
                "year": 2026,
                "total": 88_352_506_170_320,
                "educacion": 49_616_610_963_034,
                "salud": 20_622_281_544_600,
                "agua": 4_556_339_605_748,
                "propositoGeneral": 9_787_692_486_422,
                "asignacionesEspeciales": 3_769_581_570_516,
                "source": "DNP SICODIS, distribución SGP vigencia 2026, consulta pública del histórico",
                "status": "oficial",
            },
        },
    }

    # GeoJSON: departments joined by normalized name; municipalities by name, with DIVIPOLA fallback later in the client via lat/lon.
    adm1 = json.loads((RAW / "adm1.geojson").read_text())
    dep_by_norm = {norm(d["name"]): d["id"] for d in departments}
    dep_by_norm[norm("Distrito Capital de Bogotá")] = "11"
    dep_by_norm[norm("Bogotá")] = "11"
    dep_by_norm[norm("San Andrés y Providencia")] = "88"
    dep_by_norm[norm("Archipiélago de San Andrés, Providencia y Santa Catalina")] = "88"
    dep_by_norm[norm("Norte de Santander")] = "54"
    dep_by_norm[norm("Valle del Cauca")] = "76"
    dep_features = []
    unmatched_dep = []
    for feat in adm1["features"]:
        raw_name = feat["properties"].get("shapeName") or ""
        code = dep_by_norm.get(norm(raw_name))
        if not code:
            # try contains
            for key, value in dep_by_norm.items():
                if key and (key in norm(raw_name) or norm(raw_name) in key):
                    code = value
                    break
        if not code:
            unmatched_dep.append(raw_name)
            continue
        dep_features.append(
            {
                "type": "Feature",
                "properties": {"id": code, "name": raw_name},
                "geometry": round_geom(feat["geometry"], 3),
            }
        )

    def centroid(geom):
        pts = []

        def walk(node):
            if isinstance(node, list) and node and isinstance(node[0], (int, float)):
                pts.append(node)
            elif isinstance(node, list):
                for child in node:
                    walk(child)

        walk(geom["coordinates"])
        if not pts:
            return None
        return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))

    adm2 = json.loads((RAW / "adm2.geojson").read_text())
    unused = {t["id"]: t for t in territories}
    muni_features = []
    matched = 0
    pending = []
    for feat in adm2["features"]:
        raw_name = feat["properties"].get("shapeName") or ""
        pending.append((feat, raw_name, centroid(feat["geometry"])))

    # First pass: unique normalized name.
    name_index = defaultdict(list)
    for t in territories:
        name_index[norm(t["name"])].append(t)
    assigned = {}
    for feat, raw_name, center in pending:
        key = norm(raw_name)
        cands = [t for t in name_index.get(key, []) if t["id"] in unused]
        if len(cands) == 1:
            assigned[id(feat)] = cands[0]
            unused.pop(cands[0]["id"], None)

    # Second pass: nearest DIVIPOLA point, for district names and duplicates.
    for feat, raw_name, center in pending:
        if id(feat) in assigned or center is None:
            continue
        best = None
        for t in unused.values():
            dist = (t["lon"] - center[0]) ** 2 + (t["lat"] - center[1]) ** 2
            if best is None or dist < best[0]:
                best = (dist, t)
        if best and best[0] < 0.35:
            assigned[id(feat)] = best[1]
            unused.pop(best[1]["id"], None)

    for feat, raw_name, center in pending:
        chosen = assigned.get(id(feat))
        props = {"name": raw_name}
        if chosen:
            props["id"] = chosen["id"]
            props["departmentId"] = chosen["departmentId"]
            matched += 1
        muni_features.append({"type": "Feature", "properties": props, "geometry": round_geom(feat["geometry"], 3)})

    catalog = {
        "generatedFrom": "scripts/etl.py",
        "counts": {
            "municipios": len(territories),
            "departamentos": len(departments),
            "pdet": sum(1 for t in territories if t["pdet"]),
            "missingPopulation": missing_pop,
            "geoDepartments": len(dep_features),
            "geoMunicipalitiesMatched": matched,
            "unmatchedDepartments": unmatched_dep,
        },
        "sources": [
            {"id": "divipola", "name": "DANE DIVIPOLA", "url": "https://www.datos.gov.co/resource/gdxc-w37w.json"},
            {"id": "dane-pop", "name": "DANE proyecciones municipales 2018-2042", "url": "https://www.dane.gov.co/files/censo2018/proyecciones-de-poblacion/Municipal/PPED-AreaMun-2018-2042_VP.xlsx"},
            {"id": "pdet", "name": "ART Municipios PDET", "url": "https://www.datos.gov.co/resource/idrk-ba8y.json"},
            {"id": "ley617", "name": "CGR certificación Ley 617", "url": "https://www.datos.gov.co/resource/vztn-viv4.json"},
            {"id": "irca", "name": "INS IRCA", "url": "https://www.datos.gov.co/resource/nxt2-39c3.json"},
            {"id": "mdm", "name": "DNP Medición de Desempeño Municipal", "url": "https://www.datos.gov.co/resource/nkjx-rsq7.json"},
            {"id": "oec", "name": "DNP Operaciones Efectivas de Caja 2024", "url": "https://www.dnp.gov.co/"},
            {"id": "secop", "name": "SECOP II contratos electrónicos", "url": "https://www.datos.gov.co/resource/jbjy-vk9h.json"},
            {"id": "geo", "name": "geoBoundaries COL ADM1/ADM2, fuente IGAC/DANE", "url": "https://www.geoboundaries.org/"},
            {"id": "pgn", "name": "PGN 2026, Decreto 1477 de 2025", "url": "https://www.minhacienda.gov.co/"},
            {"id": "sicodis", "name": "DNP SICODIS SGP 2026", "url": "https://sicodis.dnp.gov.co/"},
        ],
        "territories": territories,
        "departments": departments,
        "nation": nation,
    }

    (OUT / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")))
    (OUT / "departments.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": dep_features}, ensure_ascii=False, separators=(",", ":")))
    (OUT / "municipalities.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": muni_features}, ensure_ascii=False, separators=(",", ":")))
    print(json.dumps(catalog["counts"], ensure_ascii=False, indent=2))
    print("catalog MB", round((OUT / "catalog.json").stat().st_size / 1e6, 2))
    print("muni geo MB", round((OUT / "municipalities.geojson").stat().st_size / 1e6, 2))


if __name__ == "__main__":
    main()
