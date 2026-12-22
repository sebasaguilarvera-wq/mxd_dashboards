// Marca de cada página de pasillo.pe, para filtrar SEO web por marca (pedido de Sebastian 21-dic).
// Ficha /products/<handle> → marca (vendor) del producto en Shopify. Colección /collections/<handle> → si el handle nombra una marca.
// Samsara y Cocoon van juntas, igual que en Falabella y Meta.
import { shopifyGql } from './_shopify.js';

const CANON = { 'classic world': 'Classic World', samsara: 'Samsara y Cocoon', cocoon: 'Samsara y Cocoon', cuktech: 'Cuktech', allpowers: 'ALLPOWERS',
  'arrurrú': 'Arrurrú', arrurru: 'Arrurrú', 'sun pro': 'Sun Pro', intibon: 'Intibon', 'la doña': 'La Doña', 'la dona': 'La Doña' };
// Merchant Center a veces manda la marca en minúsculas: se normaliza al nombre de Shopify
export const grupo = (vendor) => { const t = String(vendor || '').trim(); return t ? CANON[t.toLowerCase()] || t : null; };

const SLUGS = [
  [/classic-?world/, 'Classic World'], [/samsara|cocoon/, 'Samsara y Cocoon'], [/cuktech/, 'Cuktech'], [/allpowers/, 'ALLPOWERS'],
  [/arrurru/, 'Arrurrú'], [/sun-?pro/, 'Sun Pro'], [/intibon/, 'Intibon'], [/la-?dona/, 'La Doña'],
];

let cache = { t: 0, m: null };
export async function mapaMarcas() {
  if (cache.m && Date.now() - cache.t < 60 * 60000) return cache.m;
  const gql = await shopifyGql();
  const m = {};
  let after = null;
  do {
    const d = await gql('query($a:String){ products(first:250, after:$a){ pageInfo{ hasNextPage endCursor } nodes{ handle vendor } } }', { a: after });
    for (const p of d.products.nodes) m[p.handle] = grupo(p.vendor);
    after = d.products.pageInfo.hasNextPage ? d.products.pageInfo.endCursor : null;
  } while (after);
  cache = { t: Date.now(), m };
  return m;
}

// url completa (Search Console) o ruta (GA4 landingPage) → marca o null
export function marcaDePagina(url, mapa) {
  let p = String(url || '');
  try { if (/^https?:/.test(p)) p = new URL(p).pathname; } catch { /* ruta rara */ }
  p = decodeURIComponent(p.split('?')[0]).toLowerCase().replace(/^\/(en|es)(?=\/)/, '');
  const prod = p.match(/\/products\/([^/]+)/);
  if (prod) return mapa[prod[1]] || null;
  const col = p.match(/^\/collections\/([^/]+)/);
  if (col) { const s = SLUGS.find(([rx]) => rx.test(col[1])); return s ? s[1] : null; }
  return null;
}
