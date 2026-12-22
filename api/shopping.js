// Google Shopping / Merchant Center 5888477684 (Merchant API, solo lectura).
// Cuántos productos están aprobados, limitados o rechazados en los listados gratis de Google, y qué avisos tienen.
// Variable: GA4_SERVICE_ACCOUNT_JSON (mxd-reportes es Admin en Merchant Center; proyecto registrado 7-dic-2026).
import { googleToken } from './_google.js';
import { grupo } from './_marcas.js';

const CUENTA = '5888477684';
let cache = { t: 0, d: null };
const GRATIS = 'FREE_LISTINGS';

export default async function handler(req, res) {
  const q = req.query || {};
  if (!q.t && cache.d && Date.now() - cache.t < 30 * 60000) return res.status(200).json(cache.d);
  try {
    const tok = await googleToken('https://www.googleapis.com/auth/content');
    const items = []; let page = '';
    do {
      const r = await fetch(`https://merchantapi.googleapis.com/products/v1/accounts/${CUENTA}/products?pageSize=250${page ? '&pageToken=' + page : ''}`,
        { headers: { Authorization: 'Bearer ' + tok } }).then((r) => r.json());
      if (r.error) throw new Error('Merchant Center: ' + r.error.message);
      items.push(...(r.products || [])); page = r.nextPageToken || '';
    } while (page);
    const est = { aprobados: 0, limitados: 0, rechazados: 0, pendientes: 0 };
    const avisos = {}, porMarca = {}; // porMarca: lo mismo por marca (atributo brand = vendor de Shopify; Samsara y Cocoon juntas)
    // Desde dic-2026 Shopify manda también una copia para otros países (otra fuente de datos). Solo contamos la de Perú.
    const fu = await fetch(`https://merchantapi.googleapis.com/datasources/v1/accounts/${CUENTA}/dataSources`, { headers: { Authorization: 'Bearer ' + tok } }).then((r) => r.json());
    const fuera = new Set((fu.dataSources || []).filter((x) => (x.primaryProductDataSource?.countries || []).some((c) => c !== 'PE')).map((x) => x.name));
    const intl = items.filter((p) => fuera.has(p.dataSource)).length;
    for (const p of items.filter((p) => !fuera.has(p.dataSource))) {
      const ps = p.productStatus || {}, attr = p.productAttributes || {};
      const d = (ps.destinationStatuses || []).find((x) => x.reportingContext === GRATIS) || {};
      const issues = (ps.itemLevelIssues || []).filter((i) => i.severity === 'DISAPPROVED');
      const g = grupo(attr.brand) || 'Sin marca', pm = (porMarca[g] ||= { total: 0, aprobados: 0, limitados: 0, rechazados: 0, pendientes: 0, avisos: {} });
      const k0 = (d.disapprovedCountries || []).length ? 'rechazados' : (d.approvedCountries || []).length ? (issues.length ? 'limitados' : 'aprobados') : 'pendientes';
      est[k0]++; pm[k0]++; pm.total++;
      const vistos = new Set();
      for (const i of ps.itemLevelIssues || []) {
        if (vistos.has(i.description || i.code)) continue; vistos.add(i.description || i.code);
        const k = i.description || i.code; avisos[k] ??= { aviso: k, gravedad: i.severity, detalle: i.detail || '', productos: [] };
        avisos[k].n = (avisos[k].n || 0) + 1; pm.avisos[k] = (pm.avisos[k] || 0) + 1;
        const t = attr.title || p.offerId; if (!avisos[k].productos.includes(t) && avisos[k].productos.length < 30) avisos[k].productos.push(t);
      }
    }
    // Rendimiento en Google (Shopping, Imágenes, buscador) de los últimos 28 días.
    const rep = async (query) => (await fetch(`https://merchantapi.googleapis.com/reports/v1/accounts/${CUENTA}/reports:search`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) }).then((r) => r.json())).results || [];
    const hoy = new Date(Date.now() - 5 * 3600000), f = (n) => new Date(hoy - n * 86400000).toISOString().slice(0, 10);
    const rango = `date BETWEEN '${f(28)}' AND '${f(1)}'`;
    const [porDia, porProd, porDiaMarca] = await Promise.all([
      rep(`SELECT date, clicks, impressions FROM product_performance_view WHERE ${rango}`).catch(() => []),
      rep(`SELECT title, brand, clicks, impressions FROM product_performance_view WHERE ${rango} ORDER BY clicks DESC, impressions DESC LIMIT 300`).catch(() => []),
      rep(`SELECT date, brand, clicks, impressions FROM product_performance_view WHERE ${rango}`).catch(() => []),
    ]);
    const fecha = (o) => `${o.year}-${String(o.month).padStart(2, '0')}-${String(o.day).padStart(2, '0')}`;
    const rendimiento = {
      dias: porDia.map((x) => x.productPerformanceView).map((v) => ({ dia: fecha(v.date), clics: +v.clicks || 0, impresiones: +v.impressions || 0 })).sort((a, b) => a.dia.localeCompare(b.dia)),
      productos: porProd.map((x) => x.productPerformanceView).map((v) => ({ producto: v.title, marca: grupo(v.brand) || 'Sin marca', clics: +v.clicks || 0, impresiones: +v.impressions || 0 })).slice(0, 15),
      productosMarca: porProd.map((x) => x.productPerformanceView).map((v) => ({ producto: v.title, marca: grupo(v.brand) || 'Sin marca', clics: +v.clicks || 0, impresiones: +v.impressions || 0 })),
      diasMarca: porDiaMarca.map((x) => x.productPerformanceView).map((v) => ({ dia: fecha(v.date), marca: grupo(v.brand) || 'Sin marca', clics: +v.clicks || 0, impresiones: +v.impressions || 0 })),
    };
    const d = { generado: new Date().toISOString(), total: items.length - intl, internacional: intl, rendimiento, ...est, porMarca,
      avisos: Object.values(avisos).sort((a, b) => b.n - a.n) };
    cache = { t: Date.now(), d };
    res.status(200).json(d);
  } catch (e) { res.status(500).json({ error: e.message }); }
}
