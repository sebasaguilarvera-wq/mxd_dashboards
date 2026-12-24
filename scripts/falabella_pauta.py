"""Arma assets/falabella_media.js: lo gastado en Falabella Media por campaña y producto (no sale por API, Sebastian sube los reportes).

Uso: python3 scripts/falabella_pauta.py
Con cada reporte nuevo de una campaña viva: bajarlo desde el día en que se prendió y cambiar el archivo y el "hasta" de su fila
(así no se pierde el gasto de los días que estaban a medias al bajarlo). Las fechas no se pueden pisar entre filas de la misma campaña.
- desde / hasta: días en que de verdad corrió la pauta dentro del reporte (se usa para repartir el gasto por día).
- menos: reportes ya cargados en otras filas; se restan del acumulado para dejar solo lo de estas fechas.
- sigue: True en la última fila de una campaña que continúa prendida (sus productos siguen contando como "en pauta").
"""
import csv, json, sys
from pathlib import Path

J = Path("/mnt/project-files/falabella/campana-juguetes")
V = Path("/mnt/project-files/_traspaso/07_archivos_proyecto/falabella/campanas")
H = J / "reportes_24dic"
BF_NOV = V / "campaign-report-MXD_BLACKFRIDAY_CLASSICWORLD_VENTA_24-30nov.xlsx"
NAV_16 = J / "reporte_campana_vieja_16-22dic.csv"
REPORTES = [
    dict(id="ago26", c="Campaña Samsara y Cocoon", m="ang", desde="2026-09-16", hasta="2026-10-16", f=V / "campaign-report-CAMPANA_26_16set-16oct.xlsx"),
    dict(id="bf26", c="Black Friday juguetes", m="cw", desde="2026-11-25", hasta="2026-11-30", f=BF_NOV),
    dict(id="bf26", c="Black Friday juguetes", m="cw", desde="2026-12-01", hasta="2026-12-01", f=H / "c8f2dcd7-campaign-report-MXD_BLACKFRIDAY_CLASSICWORLD_VENTA.xlsx", menos=[BF_NOV]),
    # La vieja dejó de salir el 18-dic, cuando empezó la v2: del 18 al 24 no sumó ni una impresión en León y Patos, y lo que le falta
    # al reporte 12-18 dic para llegar al total (S/4.43) es lo del 11-dic. Deducido de los reportes; Falabella no dice si está prendida.
    dict(id="nav-vieja", c="Navidad vieja (automática)", m="cw", desde="2026-12-11", hasta="2026-12-15", f=H / "264fc2b2-campaign-report-MXD_NAVIDAD_CLASSICWORLD_VENTA.csv", menos=[NAV_16]),
    dict(id="nav-vieja", c="Navidad vieja (automática)", m="cw", desde="2026-12-16", hasta="2026-12-18", f=NAV_16),
    dict(id="nav-v2", c="Navidad v2 (puja manual)", m="cw", desde="2026-12-18", hasta="2026-12-24", f=H / "d47d1fe4-campaign-report-MXD_NAVIDAD_v2_CLASSICWORLD_VENTA.csv", sigue=True),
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
    t, ps = filas(r["f"])
    antes = [filas(f) for f in r.get("menos", [])]

    def neto(k, pid=None):
        """Columna k del total (o de un producto) sin lo que ya está en otras filas."""
        y = float((t if pid is None else next(p for p in ps if p["SKU"] == pid))[k])
        y -= sum(float(q[k]) for tt, pp in antes for q in ([tt] if pid is None else pp) if pid is None or q["SKU"] == pid)
        if y < -0.005:
            sys.exit(f"{r['c']} {r['desde']}: {k} {pid or 'total'} sale negativo ({y:.2f}); el reporte no es acumulado")
        return round(y, 2)

    x |= dict(gasto=neto("Gasto"), clics=int(neto("Clics")), imp=int(neto("Impresiones")), atribuida=neto("Ventas"))
    x["prod"] = [dict(pid=p["SKU"], n=CORTO.get(p["SKU"], p["Nombre"].strip()), g=neto("Gasto", p["SKU"]), cl=int(neto("Clics", p["SKU"])), im=int(neto("Impresiones", p["SKU"])), u=int(neto("Cantidad", p["SKU"]))) for p in ps]
    dif = abs(sum(p["g"] for p in x["prod"]) - x["gasto"])
    if dif > 0.05:
        sys.exit(f"{r['c']} {r['desde']}: los productos no suman el total (diferencia S/{dif:.2f})")
    out.append(x)
js = "// Generado con scripts/falabella_pauta.py desde los reportes de Falabella Media. No editar a mano.\nwindow.FAL_MEDIA = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n"
Path("assets/falabella_media.js").write_text(js)
for x in out:
    print(x["c"], x["desde"], x["hasta"], x["gasto"], len(x["prod"]), "productos")
