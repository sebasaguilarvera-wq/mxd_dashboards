// Datos del tablero /meta (ventas): Meta Ads cruzado con los pedidos de Shopify.
// ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (por defecto, últimos 28 días). Variables: META_ACCESS_TOKEN y META_AD_ACCOUNT_ID.
// "Meta dice" = compras que reporta el píxel. "Shopify dice" = pedidos reales cuya visita trae el UTM del anuncio.
// Embudo mixto (decidido con Sebastian 23-nov): impresiones y clics de Meta; visitas, producto, carrito y pago de la web (GA4 con UTM de Meta); venta de Shopify.
import { pedidosWeb } from './_pedidos.js';
import { ga4Cliente } from './_ga4.js';

const DIA = 86400000;
const lima = (d) => new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 10);
const sumarDias = (iso, n) => new Date(new Date(iso + 'T00:00:00Z').getTime() + n * DIA).toISOString().slice(0, 10);
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const VERSION = 'v21.0';

async function graph(path, params) {
  const out = [];
  let url = `https://graph.facebook.com/${VERSION}/${path}?${new URLSearchParams({ ...params, access_token: process.env.META_ACCESS_TOKEN })}`;
  while (url) {
    const r = await fetch(url).then((r) => r.json());
    if (r.error) throw new Error('Meta: ' + r.error.message);
    out.push(...(r.data || []));
    url = r.paging?.next || null;
  }
  return out;
}

// Pasos del embudo según el píxel
const PASOS = {
  visitas: ['landing_page_view'],
  vioProducto: ['offsite_conversion.fb_pixel_view_content', 'view_content', 'omni_view_content'],
  carrito: ['offsite_conversion.fb_pixel_add_to_cart', 'add_to_cart', 'omni_add_to_cart'],
  pago: ['offsite_conversion.fb_pixel_initiate_checkout', 'initiate_checkout', 'omni_initiated_checkout'],
  compras: ['offsite_conversion.fb_pixel_purchase', 'purchase', 'omni_purchase'],
};
const accion = (arr, tipos) => { for (const t of tipos) { const a = (arr || []).find((x) => x.action_type === t); if (a) return Number(a.value); } return 0; };
const fila = (d) => ({
  gasto: Number(d.spend || 0), impresiones: Number(d.impressions || 0), alcance: Number(d.reach || 0),
  clics: Number(d.inline_link_clicks || 0),
  ...Object.fromEntries(Object.entries(PASOS).map(([k, t]) => [k, accion(d.actions, t)])),
  valorMeta: accion(d.action_values, PASOS.compras),
  comprasCliente: accion(d.actions, [COMPRA_CLIENTE]), valorCliente: accion(d.action_values, [COMPRA_CLIENTE]),
});
// 17-dic (decisión de Sebastian): la pauta no aprende de compras de trabajadores. Shopify manda al píxel "CompraCliente"
// (toda compra salvo correo @tukuy.pe/@mxd.pe) = conversión personalizada 1688617429726897. Los conjuntos *_CLIENTES optimizan con ella:
// ahí "Meta dice" = esa conversión, no Purchase.
const COMPRA_CLIENTE = 'offsite_conversion.custom.1688617429726897';
const esClientes = (conjunto) => /_CLIENTES$/i.test(conjunto || '');
const CAMPOS = 'spend,impressions,reach,inline_link_clicks,actions,action_values';

async function meta(desde, hasta, desdeMes) {
  if (!process.env.META_ACCESS_TOKEN || !process.env.META_AD_ACCOUNT_ID) return null;
  const cta = String(process.env.META_AD_ACCOUNT_ID), id = cta.startsWith('act_') ? cta : 'act_' + cta;
  const rango = JSON.stringify({ since: desde, until: hasta });
  const [total, dias, meses, campanas, anuncios, diasCamp, mesesCamp] = await Promise.all([
    graph(`${id}/insights`, { fields: CAMPOS, time_range: rango }),
    graph(`${id}/insights`, { fields: CAMPOS, time_range: rango, time_increment: '1', limit: '500' }),
    graph(`${id}/insights`, { fields: CAMPOS, time_range: JSON.stringify({ since: desdeMes, until: hasta }), time_increment: 'monthly' }),
    graph(`${id}/insights`, { level: 'campaign', fields: 'campaign_id,campaign_name,objective,' + CAMPOS, time_range: rango, limit: '500' }),
    graph(`${id}/insights`, { level: 'ad', fields: 'campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,' + CAMPOS, time_range: rango, limit: '500' }),
    // Por campaña y día / mes: para que los filtros Marca y Objetivo también muevan la evolución diaria y el evolutivo mensual (21-dic)
    graph(`${id}/insights`, { level: 'campaign', fields: 'campaign_id,' + CAMPOS, time_range: rango, time_increment: '1', limit: '500' }),
    graph(`${id}/insights`, { level: 'campaign', fields: 'campaign_id,campaign_name,objective,' + CAMPOS, time_range: JSON.stringify({ since: desdeMes, until: hasta }), time_increment: 'monthly', limit: '500' }),
  ]);
  let info = {};
  try {
    const ads = await graph(`${id}/ads`, { fields: 'id,effective_status,created_time,updated_time,adset{start_time},creative{thumbnail_url,object_type,video_id}', limit: '500' });
    // Días activo (pedido de Sebastian 16-dic): desde que se creó el anuncio (o arrancó su conjunto, lo que sea después) hasta ahora; si está pausado, hasta su última edición
    info = Object.fromEntries(ads.map((a) => [a.id, { inicio: [a.created_time, a.adset?.start_time].filter(Boolean).map((t) => Date.parse(t)).reduce((x, y) => Math.max(x, y), 0) || null, editado: a.updated_time ? Date.parse(a.updated_time) : null, estado: a.effective_status, foto: a.creative?.thumbnail_url || null, formato: a.creative?.video_id ? 'VIDEO' : a.creative?.object_type || '' }]));
  } catch { /* sin permiso para leer creativos */ }
  return {
    total: total[0] ? fila(total[0]) : fila({}),
    dias: dias.map((d) => ({ f: d.date_start, ...fila(d) })),
    meses: meses.map((d) => ({ mes: d.date_start.slice(0, 7), ...fila(d) })),
    campanas: campanas.map((c) => ({ id: c.campaign_id, nombre: c.campaign_name, objetivo: c.objective || '', ...fila(c) })),
    diasCamp: diasCamp.map((d) => ({ f: d.date_start, id: d.campaign_id, ...fila(d) })),
    mesesCamp: mesesCamp.map((d) => ({ mes: d.date_start.slice(0, 7), id: d.campaign_id, nombre: d.campaign_name, objetivo: d.objective || '', ...fila(d) })),
    anuncios: anuncios.map((a) => { const f = fila(a); if (esClientes(a.adset_name)) { f.compras = f.comprasCliente; f.valorMeta = f.valorCliente; f.metaMide = 'cliente'; } return { id: a.ad_id, nombre: a.ad_name, campanaId: a.campaign_id, campana: a.campaign_name, conjunto: a.adset_name, ...f, ...(info[a.ad_id] || {}) }; }),
  };
}
// Campañas y total: "Meta dice" = suma de lo que dice cada anuncio (así los conjuntos *_CLIENTES cuentan solo compras de clientes)
function rehacerCompras(m) {
  if (!m) return m;
  for (const c of m.campanas) {
    const ads = m.anuncios.filter((a) => a.campanaId === c.id);
    if (ads.length) { c.compras = ads.reduce((t, a) => t + a.compras, 0); c.valorMeta = ads.reduce((t, a) => t + a.valorMeta, 0); }
  }
  if (m.campanas.length) { m.total.compras = m.campanas.reduce((t, c) => t + c.compras, 0); m.total.valorMeta = m.campanas.reduce((t, c) => t + c.valorMeta, 0); }
  return m;
}

// Embudo de la web (Google Analytics) solo del tráfico de Meta: visitas, vio producto, carrito e inicio de pago, por día, campaña y anuncio (utm_content)
const EVENTOS = { view_item: 'producto', add_to_cart: 'carrito', begin_checkout: 'pago', purchase: 'comprasGA', pas_interes: 'interes', pas_toco: 'toco' }; // pas_* los manda la tienda (snippets/pas-clarity.liquid) una vez por visita
const esMeta = (s, m) => /facebook|instagram|^fb$|^ig$|^msg$|^an$/i.test(s) || /paid_social|paid-social/i.test(m);
async function webMeta(desde, hasta) {
  const rep = await ga4Cliente();
  const dims = ['date', 'sessionSource', 'sessionMedium', 'sessionCampaignName', 'sessionManualAdContent'];
  const [ses, ev] = await Promise.all([rep(dims, desde, hasta, ['sessions', 'userEngagementDuration', 'engagedSessions']), rep([...dims, 'eventName'], desde, hasta, ['eventCount', 'sessions'])]);
  // Retención (pedido de Sebastian 16-dic): segundos de interacción por visita, sin Audience Network (source "an", apagado el 15-dic)
  const vacio = () => ({ visitas: 0, producto: 0, carrito: 0, pago: 0, comprasGA: 0, visRet: 0, seg: 0, interac: 0, interes: 0, toco: 0 });
  const out = { total: vacio(), dias: {}, campanas: {}, anuncios: {}, campDias: {} };
  const sumar = (d, k, v) => {
    const f = `${d[0].slice(0, 4)}-${d[0].slice(4, 6)}-${d[0].slice(6)}`, c = d[3].toLowerCase();
    for (const b of [out.total, (out.dias[f] ||= vacio()), (out.campanas[c] ||= vacio()), (out.anuncios[d[4].toLowerCase()] ||= vacio()), ((out.campDias[c] ||= {})[f] ||= vacio())]) b[k] += v;
  };
  for (const { d, m } of ses) if (esMeta(d[1], d[2])) {
    sumar(d, 'visitas', m[0]);
    if (!/^an$/i.test(d[1])) { sumar(d, 'visRet', m[0]); sumar(d, 'seg', m[1]); sumar(d, 'interac', m[2]); }
  }
  for (const { d, m } of ev) if (EVENTOS[d[5]] && esMeta(d[1], d[2]) && !(/^pas_/.test(d[5]) && /^an$/i.test(d[1]))) sumar(d, EVENTOS[d[5]], /^pas_/.test(d[5]) ? m[1] : m[0]); // pas_*: visitas con el evento, no veces (quien reabre el anuncio en Instagram lo manda otra vez)
  return out;
}

export default async function handler(req, res) {
  const hoy = lima(new Date());
  const hasta = FECHA.test(req.query.hasta || '') && req.query.hasta <= hoy ? req.query.hasta : hoy;
  let desde = FECHA.test(req.query.desde || '') ? req.query.desde : sumarDias(hasta, -27);
  if (desde > hasta) desde = hasta;
  const desdeMes = sumarDias(hasta, -185).slice(0, 8) + '01'; // evolutivo: 6 meses, independiente del filtro
  const out = { generado: new Date().toISOString(), hoy, desde, hasta, desdeMes, conToken: !!(process.env.META_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID), meta: null, pedidos: [], web: null, errores: [] };
  const [p, m, v] = await Promise.allSettled([pedidosWeb(desde < desdeMes ? desde : desdeMes), meta(desde, hasta, desdeMes), webMeta(desde, hasta)]);
  if (p.status === 'fulfilled') out.pedidos = p.value.filter((o) => o.canal === 'Meta' && o.f <= hasta); else out.errores.push('Shopify: ' + p.reason.message);
  if (m.status === 'fulfilled') out.meta = rehacerCompras(m.value); else out.errores.push(m.reason.message);
  if (v.status === 'fulfilled') out.web = v.value; else out.errores.push('Google Analytics: ' + v.reason.message);
  res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
  res.status(200).json(out);
}
