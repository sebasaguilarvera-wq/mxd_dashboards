"""Arma assets/falabella_media.js: lo gastado en Falabella Media por campaña y producto (no sale por API, Sebastian sube los reportes).

Uso: python3 scripts/falabella_pauta.py
Con cada reporte nuevo: sumar una fila a REPORTES. Las fechas no se pueden pisar entre filas de la misma campaña
(el reporte de Falabella cubre 7 días corridos: bajar siempre la semana que sigue a la última cargada).
- desde / hasta: días en que de verdad corrió la pauta dentro del reporte (se usa para repartir el gasto por día).
- sigue: True en la última fila de una campaña que continúa prendida (sus productos siguen contando como "en pauta").
"""
import csv, json, sys
from pathlib import Path

J = Path("/mnt/project-files/falabella/campana-juguetes")
V = Path("/mnt/project-files/_traspaso/07_archivos_proyecto/falabella/campanas")
REPORTES = [
    dict(id="ago26", c="Campaña Samsara y Cocoon", m="ang", desde="2026-09-16", hasta="2026-10-16", f=V / "campaign-report-CAMPANA_26_16set-16oct.xlsx"),
    dict(id="bf26", c="Black Friday juguetes", m="cw", desde="2026-11-25", hasta="2026-11-30", f=V / "campaign-report-MXD_BLACKFRIDAY_CLASSICWORLD_VENTA_24-30nov.xlsx"),
    # Cierre de Black Friday: el total final fue S/43.57 (1-dic) y el reporte al 30-nov tenía S/36.96. No hay detalle por juguete.
    dict(id="bf26", c="Black Friday juguetes", m="cw", desde="2026-12-01", hasta="2026-12-01", gasto=6.61),
    dict(id="nav-vieja", c="Navidad vieja (automática)", m="cw", desde="2026-12-11", hasta="2026-12-15", f=J / "reporte_campana_9-15dic.csv"),
    dict(id="nav-vieja", c="Navidad vieja (automática)", m="cw", desde="2026-12-16", hasta="2026-12-21", f=J / "reporte_campana_vieja_16-22dic.csv", sigue=True),
    dict(id="nav-v2", c="Navidad v2 (puja manual)", m="cw", desde="2026-12-16", hasta="2026-12-21", f=J / "reporte_campana_v2_16-22dic.csv", sigue=True),
]
CORTO = {"132452521": "Caja Registradora", "132464790": "Bloques León", "132468908": "Set Musical Iris", "132468962": "Guitarra Tucán", "132469155": "Pista F1",
         "135474637": "Kit de Doctor", "135479811": "Cohete", "135533329": "Cubo Abeja", "135511850": "Patos", "135569238": "Frutas para Cortar",
         "132453252": "Banco Cohete", "135512005": "Andador 2 en 1"}


def filas(f):
    if f.suffix == ".xlsx":
        import openpyxl
        w = openpyxl.load_workbook(f, data_only=True)
        rows = [[("" if c is None else str(c)) for c in r] for r in w["Product Report"].iter_rows(values_only=True)]
        tot = [[str(c) for c in r] for r in w["Campaign Report"].iter_rows(values_only=True)]
        return dict(zip(tot[0], tot[1])), [dict(zip(rows[0], r)) for r in rows[1:]]
    L = list(csv.reader(open(f, encoding="utf-8-sig")))
    c, p = L.index(["Campaign Report"]), L.index(["Product Report"])
    return dict(zip(L[c + 1], L[c + 2])), [dict(zip(L[p + 1], r)) for r in L[p + 2:] if len(r) > 5]


out = []
for r in REPORTES:
    x = {k: r[k] for k in ("id", "c", "m", "desde", "hasta")}
    if r.get("sigue"):
        x["sigue"] = True
    if "f" in r:
        t, ps = filas(r["f"])
        x |= dict(gasto=float(t["Gasto"]), clics=int(float(t["Clics"])), imp=int(float(t["Impresiones"])), atribuida=float(t["Ventas"]))
        x["prod"] = [dict(pid=p["SKU"], n=CORTO.get(p["SKU"], p["Nombre"].strip()), g=float(p["Gasto"]), cl=int(float(p["Clics"])), im=int(float(p["Impresiones"]))) for p in ps]
        dif = abs(sum(p["g"] for p in x["prod"]) - x["gasto"])
        if dif > 0.05:
            sys.exit(f"{r['c']} {r['desde']}: los productos no suman el total (diferencia S/{dif:.2f})")
    else:
        x |= dict(gasto=r["gasto"], prod=[])
    out.append(x)
js = "// Generado con scripts/falabella_pauta.py desde los reportes de Falabella Media. No editar a mano.\nwindow.FAL_MEDIA = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n"
Path("assets/falabella_media.js").write_text(js)
for x in out:
    print(x["c"], x["desde"], x["hasta"], x["gasto"], len(x["prod"]), "productos")
