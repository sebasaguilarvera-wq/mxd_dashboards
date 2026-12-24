// Posicionamiento orgánico de pasillo.pe (Search Console). Solo lectura.
// ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (por defecto, últimos 7 días con dato). Trae también el periodo anterior de igual largo.
// Search Console publica con ~2 días de atraso. Variable: GA4_SERVICE_ACCOUNT_JSON (la cuenta mxd-reportes está en Search Console).
import { googleToken } from './_google.js';
import { ga4Cliente } from './_ga4.js';
import { mapaMarcas, marcaDePagina } from './_marcas.js';

const DIA = 86400000, FECHA = /^\d{4}-\d{2}-\d{2}$/;
const suma = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
const SITIO = 'sc-domain:pasillo.pe';
const cache = {}; // por rango y marca

// Origen de la visita (GA4, fuente/medio) en grupos simples. El orden es el de la leyenda.
const IA = /chatgpt|openai|gemini|perplexity|copilot|claude|bard|deepseek|meta\.ai/;
function origen(fuente, medio) {
  const f = fuente.toLowerCase(), m = medio.toLowerCase();
  if (IA.test(f)) return 'Asistentes de IA';
  if (/cpc|ppc|paid/.test(m)) return 'Pagado (anuncios)';
  if (m === 'organic' && f.includes('google')) return 'Google gratis';
  if (m === 'organic') return 'Otros buscadores';
  if (f.includes('shopify') || f === 'shop.app') return 'Shopify / Shop';
  if (/facebook|instagram|ig|fb|tiktok|whatsapp|wa\.me|youtube|pinterest|linkedin|t\.co|twitter/.test(f)) return 'Redes sociales';
  if (f === '(direct)') return 'Directo';
  return 'Otras webs';
}
async function origenes(desde, hasta, pDesde, pHasta, marca, mapa) {
  const rep = await ga4Cliente();
  // Con marca: solo visitas que entraron por una página de esa marca (GA4 landingPage)
  const dimsM = marca ? ['sessionSource', 'sessionMedium', 'landingPage'] : ['sessionSource', 'sessionMedium'];
  const deMarca = (rows, i) => (marca ? rows.filter((r) => marcaDePagina(r.d[i], mapa) === marca) : rows);
  const [a, b] = (await Promise.all([rep(dimsM, desde, hasta), rep(dimsM, pDesde, pHasta)])).map((x) => deMarca(x, 2));
  const g = {};
  const add = (rows, k) => rows.forEach((r) => { const o = origen(r.d[0], r.d[1]); g[o] ??= { origen: o, sesiones: 0, antes: 0, ventas: 0, ingresos: 0 };
    if (k === 'a') { g[o].sesiones += r.m[0]; g[o].ventas += r.m[2]; g[o].ingresos += r.m[3]; } else g[o].antes += r.m[0]; });
  add(a, 'a'); add(b, 'b');
  // Visitas desde IA en los últimos 90 días, por asistente y día (son pocas: se ven mejor en un rango largo).
  const ini = new Date(Date.parse(hasta) - 89 * DIA).toISOString().slice(0, 10);
  const ia = deMarca(await rep(marca ? ['date', 'sessionSource', 'landingPage'] : ['date', 'sessionSource'], ini, hasta), 2).filter((r) => IA.test(r.d[1].toLowerCase()))
    .map((r) => ({ dia: r.d[0].replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'), fuente: r.d[1], sesiones: r.m[0], ventas: r.m[2] }));
  // Embudo de las visitas de Google gratis: sesiones que vieron un producto, pusieron algo en el carrito o empezaron el pago
  const PASO = { view_item: 'vio', add_to_cart: 'carrito', begin_checkout: 'pago' }, embudo = { vio: 0, carrito: 0, pago: 0 };
  try {
    const ev = deMarca(await rep(marca ? ['sessionSource', 'sessionMedium', 'landingPage', 'eventName'] : ['sessionSource', 'sessionMedium', 'eventName'], desde, hasta, ['sessions']), 2);
    ev.forEach((r) => { const k = PASO[r.d[r.d.length - 1]]; if (k && origen(r.d[0], r.d[1]) === 'Google gratis') embudo[k] += r.m[0]; });
  } catch { /* sin embudo */ }
  return { lista: Object.values(g).sort((x, y) => y.sesiones - x.sesiones), ia, iaDesde: ini, embudo };
}

async function gsc(tok, desde, hasta, dims, filas = 1000) {
  if (filas > 25000) filas = 25000;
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
  const marca = String(q.marca || '').trim() || null;
  const k = desde + hasta + (marca || '');
  if (!q.t && cache[k] && Date.now() - cache[k].t < 15 * 60000) return res.status(200).json(cache[k].d);
  try {
    const tok = await googleToken('https://www.googleapis.com/auth/webmasters.readonly');
    let tot, totP, dias, cons, consP, orig;
    if (!marca) {
      [tot, totP, dias, cons, consP, orig] = await Promise.all([
        gsc(tok, desde, hasta, []), gsc(tok, pDesde, pHasta, []), gsc(tok, pDesde, hasta, ['date']),
        gsc(tok, desde, hasta, ['query']), gsc(tok, pDesde, pHasta, ['query']),
        origenes(desde, hasta, pDesde, pHasta).catch((e) => ({ error: e.message })),
      ]);
    } else {
      // Por marca: Search Console con la página donde salimos; cada página se asigna a una marca (ficha → marca del producto en Shopify).
      // El puesto se promedia pesado por impresiones, como lo hace Google.
      const mapa = await mapaMarcas();
      const suya = (rows) => rows.filter((x) => marcaDePagina(x.k[x.k.length - 1], mapa) === marca);
      const juntar = (rows, clave) => Object.values(rows.reduce((o, x) => {
        const c = clave(x), y = (o[c] ||= { k: [c], clics: 0, impresiones: 0, pp: 0 });
        y.clics += x.clics; y.impresiones += x.impresiones; y.pp += x.puesto * x.impresiones; return o;
      }, {})).map((y) => ({ ...y, ctr: y.impresiones ? y.clics / y.impresiones : 0, puesto: y.impresiones ? y.pp / y.impresiones : null }));
      const [pg, pgP, dp, qp, qpP, o] = await Promise.all([
        gsc(tok, desde, hasta, ['page'], 25000), gsc(tok, pDesde, pHasta, ['page'], 25000), gsc(tok, pDesde, hasta, ['date', 'page'], 25000),
        gsc(tok, desde, hasta, ['query', 'page'], 25000), gsc(tok, pDesde, pHasta, ['query', 'page'], 25000),
        origenes(desde, hasta, pDesde, pHasta, marca, mapa).catch((e) => ({ error: e.message })),
      ]);
      tot = juntar(suya(pg), () => 'total'); totP = juntar(suya(pgP), () => 'total');
      dias = juntar(suya(dp), (x) => x.k[0]).sort((a, b) => a.k[0].localeCompare(b.k[0]));
      cons = juntar(suya(qp), (x) => x.k[0]); consP = juntar(suya(qpP), (x) => x.k[0]);
      orig = o;
    }
    const resumen = (t, c) => ({ clics: t[0]?.clics || 0, impresiones: t[0]?.impresiones || 0, ctr: t[0]?.ctr || 0, puesto: t[0]?.puesto || null,
      busquedas: c.length, pag1: c.filter((x) => x.puesto <= 10).length, zona: c.filter((x) => x.puesto >= 4 && x.puesto <= 20).length });
    const d = {
      generado: new Date().toISOString(), hoy, desde, hasta, pDesde, pHasta, marca,
      ahora: resumen(tot, cons), antes: resumen(totP, consP),
      dias: dias.map((x) => ({ dia: x.k[0], clics: x.clics, impresiones: x.impresiones, puesto: x.puesto })),
      // Todas las búsquedas que Google deja ver, con su puesto antes y ahora.
      visibles: (() => {
        const ant = Object.fromEntries(consP.map((x) => [x.k[0], x.puesto]));
        return cons.map((x) => ({ busqueda: x.k[0], impresiones: x.impresiones, clics: x.clics, puesto: x.puesto, antes: ant[x.k[0]] ?? null }))
          .sort((a, b) => a.puesto - b.puesto || b.impresiones - a.impresiones);
      })(),
      escalera: (() => {
        const ant = Object.fromEntries(consP.map((x) => [x.k[0], x]));
        return cons.filter((x) => ant[x.k[0]] && x.impresiones + ant[x.k[0]].impresiones >= 4)
          .map((x) => ({ busqueda: x.k[0], antes: ant[x.k[0]].puesto, ahora: x.puesto, impresiones: x.impresiones, clics: x.clics }))
          .sort((a, b) => b.impresiones - a.impresiones).slice(0, 16);
      })(),
      origenes: orig.lista || orig, ia: orig.ia || [], iaDesde: orig.iaDesde, embudo: orig.embudo || null,
      zona: cons.filter((x) => x.puesto >= 4 && x.puesto <= 20).sort((a, b) => b.impresiones - a.impresiones)
        .map((x) => ({ busqueda: x.k[0], impresiones: x.impresiones, puesto: x.puesto, clics: x.clics, antes: consP.find((y) => y.k[0] === x.k[0])?.puesto ?? null })),
    };
    cache[k] = { t: Date.now(), d };
    res.status(200).json(d);
  } catch (e) { res.status(500).json({ error: e.message }); }
}
