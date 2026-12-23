// Estado EN VIVO de cada anuncio, conjunto y campaña en Meta (pedido de Sebastian 21-dic: "actualiza el estado del anuncio si está activo o no").
// Liviano y con caché de 1 minuto: /meta lo pide aparte del panel (que guarda 15 min) y lo repite cada 2 minutos.
// effective_status ya mira a los padres: si el conjunto o la campaña están en pausa, el anuncio sale ADSET_PAUSED / CAMPAIGN_PAUSED.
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

export default async function handler(req, res) {
  const out = { generado: new Date().toISOString(), anuncios: {}, conjuntos: {}, campanas: {}, error: null };
  if (!process.env.META_ACCESS_TOKEN || !process.env.META_AD_ACCOUNT_ID) {
    out.error = 'Falta conectar Meta';
    return res.status(200).json(out);
  }
  const cta = String(process.env.META_AD_ACCOUNT_ID), id = cta.startsWith('act_') ? cta : 'act_' + cta;
  try {
    const [ads, sets, camps] = await Promise.all([
      graph(`${id}/ads`, { fields: 'id,effective_status', limit: '500' }),
      graph(`${id}/adsets`, { fields: 'id,effective_status', limit: '500' }),
      graph(`${id}/campaigns`, { fields: 'id,effective_status', limit: '500' }),
    ]);
    for (const [arr, k] of [[ads, 'anuncios'], [sets, 'conjuntos'], [camps, 'campanas']]) for (const x of arr) out[k][x.id] = x.effective_status;
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  } catch (e) {
    out.error = e.message;
    res.setHeader('Cache-Control', 's-maxage=120'); // si Meta frena por límite de consultas, no insistir en cada visita
  }
  res.status(200).json(out);
}
