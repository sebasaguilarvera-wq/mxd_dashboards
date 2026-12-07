// Posicionamiento orgánico de pasillo.pe (Search Console). Solo lectura.
// ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (por defecto, últimos 7 días con dato). Trae también el periodo anterior de igual largo.
// Search Console publica con ~2 días de atraso. Variable: GA4_SERVICE_ACCOUNT_JSON (la cuenta mxd-reportes está en Search Console).
import { googleToken } from './_google.js';

const DIA = 86400000, FECHA = /^\d{4}-\d{2}-\d{2}$/;
const suma = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
const SITIO = 'sc-domain:pasillo.pe';
let cache = { k: '', t: 0, d: null };

async function gsc(tok, desde, hasta, dims, filas = 1000) {
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITIO)}/searchAnalytics/query`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate: desde, endDate: hasta, dimensions: dims, rowLimit: filas }),
  }).then((r) => r.json());
  if (r.error) throw new Error('Search Console: ' + r.error.message);
  return (r.rows || []).map((x) => ({ k: x.keys || [], clics: x.clicks, impresiones: x.impressions, ctr: x.ctr, puesto: x.position }));
}

export default async function handler(req, res) {
  const q = req.query || {};
  const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
  const hasta = FECHA.test(q.hasta) ? q.hasta : suma(hoy, -2);
  const desde = FECHA.test(q.desde) ? q.desde : suma(hasta, -6);
  const largo = Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA) + 1;
  const pHasta = suma(desde, -1), pDesde = suma(pHasta, -(largo - 1));
  const k = desde + hasta;
  if (!q.t && cache.k === k && Date.now() - cache.t < 15 * 60000) return res.status(200).json(cache.d);
  try {
    const tok = await googleToken('https://www.googleapis.com/auth/webmasters.readonly');
    const [tot, totP, dias, cons, consP] = await Promise.all([
      gsc(tok, desde, hasta, []), gsc(tok, pDesde, pHasta, []), gsc(tok, pDesde, hasta, ['date']),
      gsc(tok, desde, hasta, ['query']), gsc(tok, pDesde, pHasta, ['query']),
    ]);
    const resumen = (t, c) => ({ clics: t[0]?.clics || 0, impresiones: t[0]?.impresiones || 0, ctr: t[0]?.ctr || 0, puesto: t[0]?.puesto || null,
      busquedas: c.length, zona: c.filter((x) => x.puesto >= 4 && x.puesto <= 20).length });
    const d = {
      generado: new Date().toISOString(), hoy, desde, hasta, pDesde, pHasta,
      ahora: resumen(tot, cons), antes: resumen(totP, consP),
      dias: dias.map((x) => ({ dia: x.k[0], clics: x.clics, impresiones: x.impresiones, puesto: x.puesto })),
      zona: cons.filter((x) => x.puesto >= 4 && x.puesto <= 20).sort((a, b) => b.impresiones - a.impresiones)
        .map((x) => ({ busqueda: x.k[0], impresiones: x.impresiones, puesto: x.puesto, clics: x.clics })),
    };
    cache = { k, t: Date.now(), d };
    res.status(200).json(d);
  } catch (e) { res.status(500).json({ error: e.message }); }
}
