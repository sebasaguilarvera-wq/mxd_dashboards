// ¿Los anuncios de Meta llevan a páginas con stock? (pedido de Sebastian, 14-dic)
// Por anuncio: clics y gasto (Meta, si hay token), visitas, carritos y pagos (GA4 por utm_content),
// ventas reales (Shopify por utm_content) y el stock de la página a la que lleva (variantes de Shopify).
// ?desde=AAAA-MM-DD (por defecto, últimos 14 días). Variables opcionales: META_ACCESS_TOKEN y META_AD_ACCOUNT_ID.
import { shopifyGql } from './_shopify.js';
import { ga4Cliente } from './_ga4.js';
import { pedidosWeb } from './_pedidos.js';

const DIA = 86400000;
const lima = (d) => new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 10);
const sumarDias = (iso, n) => new Date(new Date(iso + 'T00:00:00Z').getTime() + n * DIA).toISOString().slice(0, 10);
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const esMeta = (s, m) => /facebook|instagram|^fb$|^ig$|^msg$|^an$/i.test(s) || /paid_social|paid-social/i.test(m);
const handleDe = (url) => (String(url || '').match(/\/products\/([^/?#]+)/) || [])[1] || null;
const clave = (s) => String(s || '').trim().toLowerCase();

async function graph(path, params) {
  const tok = process.env.META_ACCESS_TOKEN || process.env.META_PASILLO_TOKEN;
  const out = [];
  let url = `https://graph.facebook.com/v21.0/${path}?${new URLSearchParams({ ...params, access_token: tok })}`;
  while (url) {
    const r = await fetch(url).then((r) => r.json());
    if (r.error) throw new Error('Meta: ' + r.error.message);
    out.push(...(r.data || []));
    url = r.paging?.next || null;
  }
  return out;
}

const accion = (arr, tipos) => { for (const t of tipos) { const a = (arr || []).find((x) => x.action_type === t); if (a) return Number(a.value); } return 0; };

// Anuncios de Meta con su página de destino y sus números (null si no hay token)
async function metaAnuncios(desde, hasta) {
  if (!(process.env.META_ACCESS_TOKEN || process.env.META_PASILLO_TOKEN)) return null;
  const cta = String(process.env.META_AD_ACCOUNT_ID || 'act_1411544431156016');
  const id = cta.startsWith('act_') ? cta : 'act_' + cta;
  const [ads, ins] = await Promise.all([
    graph(`${id}/ads`, {
      fields: 'id,name,effective_status,adset{name},campaign{name},creative{thumbnail_url,asset_feed_spec{link_urls},object_story_spec{link_data{link}}}',
      effective_status: JSON.stringify(['ACTIVE', 'PAUSED', 'IN_PROCESS', 'PENDING_REVIEW', 'WITH_ISSUES', 'DISAPPROVED', 'ADSET_PAUSED', 'CAMPAIGN_PAUSED']),
      limit: '200',
    }),
    graph(`${id}/insights`, { level: 'ad', fields: 'ad_id,spend,impressions,inline_link_clicks,actions', time_range: JSON.stringify({ since: desde, until: hasta }), limit: '500' }),
  ]);
  const num = Object.fromEntries(ins.map((d) => [d.ad_id, {
    gasto: Number(d.spend || 0), impresiones: Number(d.impressions || 0), clics: Number(d.inline_link_clicks || 0),
    visitasMeta: accion(d.actions, ['landing_page_view']),
    comprasMeta: accion(d.actions, ['offsite_conversion.fb_pixel_purchase', 'purchase', 'omni_purchase']),
  }]));
  return ads.map((a) => {
    const link = a.creative?.asset_feed_spec?.link_urls?.[0]?.website_url || a.creative?.object_story_spec?.link_data?.link || '';
    return {
      id: a.id, nombre: a.name, estado: a.effective_status, conjunto: a.adset?.name || '', campana: a.campaign?.name || '',
      foto: a.creative?.thumbnail_url || null, handle: handleDe(link),
      ...(num[a.id] || { gasto: 0, impresiones: 0, clics: 0, visitasMeta: 0, comprasMeta: 0 }),
    };
  }).filter((a) => a.handle);
}

// Visitas, carritos y pagos de la web que traen el utm_content del anuncio
async function webPorAnuncio(desde, hasta) {
  const rep = await ga4Cliente();
  const [ses, ev] = await Promise.all([
    rep(['sessionSource', 'sessionMedium', 'sessionManualAdContent', 'landingPage'], desde, hasta, ['sessions']),
    rep(['sessionSource', 'sessionMedium', 'sessionManualAdContent', 'eventName'], desde, hasta, ['eventCount']),
  ]);
  const out = {};
  const b = (k) => (out[k] ||= { visitas: 0, carrito: 0, pago: 0, paginas: {} });
  for (const { d, m } of ses) {
    if (!esMeta(d[0], d[1]) || !d[2] || d[2] === '(not set)') continue;
    const x = b(clave(d[2])); x.visitas += m[0];
    const h = handleDe(d[3]); if (h) x.paginas[h] = (x.paginas[h] || 0) + m[0];
  }
  for (const { d, m } of ev) {
    if (!esMeta(d[0], d[1]) || !d[2] || d[2] === '(not set)') continue;
    if (d[3] === 'add_to_cart') b(clave(d[2])).carrito += m[0];
    if (d[3] === 'begin_checkout') b(clave(d[2])).pago += m[0];
  }
  return out;
}

// Stock de la página: combinaciones (variantes) con y sin stock, y qué opción está agotada del todo
async function stockPaginas(handles) {
  const gql = await shopifyGql();
  const out = {};
  for (const h of handles) {
    const p = (await gql(`query($h:String!){productByHandle(handle:$h){title status onlineStoreUrl featuredMedia{preview{image{url(transform:{maxWidth:160})}}}
      options{name values} variants(first:250){nodes{title inventoryQuantity availableForSale selectedOptions{name value}}}}}`, { h })).productByHandle;
    if (!p) { out[h] = { titulo: h, existe: false }; continue; }
    const vs = p.variants.nodes;
    const sin = vs.filter((v) => !v.availableForSale || v.inventoryQuantity <= 0);
    const pocas = vs.filter((v) => v.availableForSale && v.inventoryQuantity > 0 && v.inventoryQuantity <= 2);
    // Opción agotada del todo: todas las variantes con ese valor están sin stock (ej. "Color de medias: Negro")
    const agotadas = [];
    for (const o of p.options) {
      if (o.values.length < 2) continue;
      for (const val of o.values) {
        const con = vs.filter((v) => v.selectedOptions.some((s) => s.name === o.name && s.value === val));
        if (con.length && con.every((v) => !v.availableForSale || v.inventoryQuantity <= 0)) agotadas.push({ opcion: o.name, valor: val });
      }
    }
    out[h] = {
      titulo: p.title, existe: true, activo: p.status === 'ACTIVE', foto: p.featuredMedia?.preview?.image?.url || null,
      combinaciones: vs.length, sinStock: sin.length, pocas: pocas.length,
      unidades: vs.reduce((s, v) => s + Math.max(0, v.inventoryQuantity), 0),
      agotadas, ejemplosSin: sin.slice(0, 6).map((v) => v.title),
    };
  }
  return out;
}

// Semáforo: la principal razón de "clics sin venta" que vio Sebastian es el stock de la página
function semaforo(a, st) {
  const trafico = Math.max(a.clics || 0, a.visitas || 0);
  const pctSin = st?.combinaciones ? st.sinStock / st.combinaciones : 0;
  const stockMalo = st && (!st.existe || !st.activo || pctSin >= 0.25 || st.agotadas.length > 0);
  if (a.ventas > 0) return { k: 'vende', t: 'Vende' };
  if (trafico < 15) return stockMalo ? { k: 'ojo', t: 'Pocos datos, pero la página ya tiene agotados' } : { k: 'espera', t: 'Pocos datos todavía' };
  if (stockMalo) return { k: 'stock', t: 'Sin venta: revisar STOCK de la página' };
  return { k: 'anuncio', t: 'Sin venta con stock completo: revisar anuncio, precio o página' };
}

export default async function handler(req, res) {
  const hoy = lima(new Date());
  const hasta = hoy;
  const desde = FECHA.test(req.query.desde || '') && req.query.desde <= hoy ? req.query.desde : sumarDias(hoy, -13);
  const out = { generado: new Date().toISOString(), desde, hasta, conMeta: false, anuncios: [], paginas: {}, errores: [] };
  const [m, w, p] = await Promise.allSettled([metaAnuncios(desde, hasta), webPorAnuncio(desde, hasta), pedidosWeb(desde)]);
  const web = w.status === 'fulfilled' ? w.value : (out.errores.push('Google Analytics: ' + w.reason.message), {});
  const pedidos = p.status === 'fulfilled' ? p.value.filter((o) => o.canal === 'Meta') : (out.errores.push('Shopify: ' + p.reason.message), []);
  const ventas = {};
  for (const o of pedidos) { const k = clave(o.anuncio); if (!k) continue; (ventas[k] ||= { ventas: 0, soles: 0 }); ventas[k].ventas += 1; ventas[k].soles += o.venta; }

  let lista = [];
  if (m.status === 'fulfilled' && m.value) {
    out.conMeta = true;
    lista = m.value;
  } else {
    if (m.status === 'rejected') out.errores.push(m.reason.message);
    // Sin token de Meta: los anuncios salen de las visitas de la web (utm_content) y su página de entrada
    lista = Object.entries(web).map(([k, x]) => ({
      id: k, nombre: k.toUpperCase(), estado: '', conjunto: '', campana: '', foto: null,
      handle: Object.entries(x.paginas).sort((a, b) => b[1] - a[1])[0]?.[0] || null, gasto: null, impresiones: null, clics: null,
    })).filter((a) => a.handle);
  }
  const handles = [...new Set(lista.map((a) => a.handle))];
  try { out.paginas = await stockPaginas(handles); } catch (e) { out.errores.push('Shopify stock: ' + e.message); }
  out.anuncios = lista.map((a) => {
    const k = clave(a.nombre), x = web[k] || { visitas: 0, carrito: 0, pago: 0 }, v = ventas[k] || { ventas: 0, soles: 0 };
    const fila = { ...a, visitas: x.visitas, carrito: x.carrito, pago: x.pago, ventas: v.ventas, soles: v.soles };
    return { ...fila, semaforo: semaforo(fila, out.paginas[a.handle]) };
  }).sort((a, b) => (b.clics || b.visitas) - (a.clics || a.visitas) || a.nombre.localeCompare(b.nombre));
  res.setHeader('Cache-Control', req.query.t ? 'no-store' : 's-maxage=600, stale-while-revalidate=1800');
  res.status(200).json(out);
}
