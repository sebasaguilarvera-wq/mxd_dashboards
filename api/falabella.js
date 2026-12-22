// Todas las ventas de Falabella en una sola respuesta para /falabella: Classic World, Samsara, Cocoon, Arrurrú y Creaplast.
// Precio = precio de la ficha al vender: si el cliente usó un cupón, Falabella devuelve la diferencia (visto en el reporte de transacciones, 10-nov).
import { productos, items, ESTADO } from './_falabella.js';

const MARCA = { 'CLASSIC WORLD': 'cw', SAMSARA: 'Samsara', COCOON: 'Cocoon', ARRURRU: 'arr', CREAPLAST: 'crea' };
const num = (x) => Number(x || 0);

export default async function handler(req, res) {
  try {
    const [P, I] = await Promise.all([productos(), items('2025-01-01')]);
    const por = Object.fromEntries(P.map((p) => [p.SellerSku, p]));
    // Códigos que cambiaron: CW54419 → 54419 (15-dic) y los de caja de Arrurrú "BV-100143 X12" → BV-100143
    const actual = (k) => (por[k] ? k : [k.replace(/^CW/, ''), k.replace(/ X\d+$/, '')].find((x) => por[x]) || k);
    const marca = (k, n) => MARCA[por[k]?.Brand] || (/^SAM/.test(k) ? 'Samsara' : /^BV/.test(k) ? 'arr' : /classic/i.test(n) ? 'cw' : /^\d{4}-[A-Z]/.test(k) ? 'Cocoon' : null);
    const ventas = I.map((i) => {
      const k = actual(i.Sku), cmr = i.VoucherAmountDetails || {};
      return { f: i.CreatedAt.slice(0, 10), h: i.CreatedAt.slice(11, 16), o: i.OrderId, k, b: marca(k, i.Name), n: por[k]?.Name || i.Name, e: ESTADO[i.Status] || (i.Status === 'ready_to_ship' ? 'Por enviar' : i.Status),
        p: Math.round((num(i.ItemPrice) - num(cmr.CmrDiscount) * num(cmr.CmrDiscountSellerFundedPct) / 100) * 100) / 100 };
    }).filter((v) => v.b).sort((a, b) => (a.f + a.h < b.f + b.h ? -1 : 1));
    const fichas = {};
    for (const p of P) {
      const bu = p.BusinessUnits.BusinessUnit;
      if (MARCA[p.Brand]) fichas[p.SellerSku] = { b: MARCA[p.Brand], m: p.ParentSku || p.SellerSku, n: p.Name, s: num(bu.Stock), act: bu.Status === 'active', pr: num(bu.SpecialPrice || bu.Price), pid: (String(p.Url || '').match(/\/product\/(\d+)/) || [])[1] || null, u: p.Url || null };
    }
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    res.status(200).json({ ventas, fichas, hoy: new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10), generado: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
