// Google Shopping / Merchant Center 5888477684 (Merchant API, solo lectura).
// Cuántos productos están aprobados, limitados o rechazados en los listados gratis de Google, y qué avisos tienen.
// Variable: GA4_SERVICE_ACCOUNT_JSON (mxd-reportes es Admin en Merchant Center; proyecto registrado 7-dic-2026).
import { googleToken } from './_google.js';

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
    const avisos = {};
    // Desde dic-2026 Shopify manda también una copia para otros países (otra fuente de datos). Solo contamos la de Perú.
    const fu = await fetch(`https://merchantapi.googleapis.com/datasources/v1/accounts/${CUENTA}/dataSources`, { headers: { Authorization: 'Bearer ' + tok } }).then((r) => r.json());
    const fuera = new Set((fu.dataSources || []).filter((x) => (x.primaryProductDataSource?.countries || []).some((c) => c !== 'PE')).map((x) => x.name));
    const intl = items.filter((p) => fuera.has(p.dataSource)).length;
    for (const p of items.filter((p) => !fuera.has(p.dataSource))) {
      const ps = p.productStatus || {}, attr = p.productAttributes || {};
      const d = (ps.destinationStatuses || []).find((x) => x.reportingContext === GRATIS) || {};
      const issues = (ps.itemLevelIssues || []).filter((i) => i.severity === 'DISAPPROVED');
      if ((d.disapprovedCountries || []).length) est.rechazados++;
      else if ((d.approvedCountries || []).length) issues.length ? est.limitados++ : est.aprobados++;
      else est.pendientes++;
      const vistos = new Set();
      for (const i of ps.itemLevelIssues || []) {
        if (vistos.has(i.description || i.code)) continue; vistos.add(i.description || i.code);
        const k = i.description || i.code; avisos[k] ??= { aviso: k, gravedad: i.severity, detalle: i.detail || '', productos: [] };
        avisos[k].n = (avisos[k].n || 0) + 1;
        const t = attr.title || p.offerId; if (!avisos[k].productos.includes(t) && avisos[k].productos.length < 30) avisos[k].productos.push(t);
      }
    }
    const d = { generado: new Date().toISOString(), total: items.length - intl, internacional: intl, ...est,
      avisos: Object.values(avisos).sort((a, b) => b.n - a.n) };
    cache = { t: Date.now(), d };
    res.status(200).json(d);
  } catch (e) { res.status(500).json({ error: e.message }); }
}
