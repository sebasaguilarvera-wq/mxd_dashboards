// Cuánto le queda a MXD de cada venta, con las mismas reglas de los otros tableros.
// Necesita antes: /assets/costos_cw.js, /assets/costos_angeltex.js y /assets/saga_cargos.js.
window.MARGEN = (() => {
  const IGV = 1.18;
  const REGLAS = {
    pasarela: 0.02,        // Mercado Pago en la web
    envioGratisDesde: 150, // la web regala el envío desde S/ 150
    courier: 10,           // lo que cuesta el courier cuando el envío es gratis
    costoSinDato: 0.5,     // si un producto no tiene costo cargado: 50% de la venta sin IGV (estimado)
    comCW: 0.15, comAng: 0.25,
    deliveryAng: 3.9,      // cofinanciamiento logístico por prenda si el SKU no salió en el reporte (packs: 4.90)
    deliveryCW: 0.083,     // delivery 7.1% + promo de envío 1.2%, sobre el precio con IGV
    subeDelivery: '2026-11-09',
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  const costoLinea = (l) => {
    const cw = window.COSTO_CW?.[String(l.sku).replace(/^CW/, '')];
    if (cw != null) return { c: cw * l.q, est: false };
    const an = window.COSTO_ANG?.[l.sku];
    if (an) return { c: an[0] * l.q, est: false };
    return { c: (l.v / IGV) * REGLAS.costoSinDato, est: true };
  };
  // Pedido de la web: { venta, envio, lineas:[{sku,q,v}] }
  function web(o) {
    const sin = o.venta / IGV;
    let costo = 0, est = false;
    for (const l of o.lineas || []) { const x = costoLinea(l); costo += x.c; est ||= x.est; }
    const pasarela = (o.venta + (o.envio || 0)) * REGLAS.pasarela;
    const envio = !o.envio && o.venta >= REGLAS.envioGratisDesde ? REGLAS.courier : 0;
    return { venta: o.venta, sinIgv: r2(sin), igv: r2(o.venta - sin), costo: r2(costo), cobro: r2(pasarela), envio, queda: r2(sin - costo - pasarela - envio), estimado: est };
  }
  // Ítem de Falabella Classic World (una unidad): { k, p }. Regla aprobada por Sebastian el 22-dic:
  // precio sin IGV − 23.3% del precio (15% comisión + 7.1% delivery + 1.2% promo de envío, del reporte de transacciones) − costo.
  const deliveryReal = (k) => window.SAGA_CARGOS?.delivery?.[k] ?? null;
  function sagaCW(i) {
    const sin = i.p / IGV, cu = window.COSTO_CW?.[String(i.k).replace(/^CW/, '')];
    const costo = cu != null ? cu : sin * REGLAS.costoSinDato, com = i.p * REGLAS.comCW, del = i.p * REGLAS.deliveryCW;
    return { venta: i.p, sinIgv: r2(sin), igv: r2(i.p - sin), costo: r2(costo), cobro: r2(com), envio: r2(del), queda: r2(sin - costo - com - del), estimado: cu == null };
  }
  // Ítem de Falabella Samsara y Cocoon: { f, k, p }. Precio − 25% de comisión − delivery fijo por venta − costo mayorista.
  // El delivery subió S/ 2 por venta el 9-nov-2026 (S/ 3.90 → S/ 5.90), según el reporte de transacciones.
  function sagaAng(i) {
    const c = window.COSTO_ANG?.[i.k];
    const u = c ? Math.max(1, Math.round(i.p / c[1])) : 1;
    const costo = c ? u * c[0] : i.p * 0.6, com = i.p * REGLAS.comAng;
    const del = (deliveryReal(i.k) ?? REGLAS.deliveryAng) + (i.f >= REGLAS.subeDelivery ? 2 : 0);
    return { venta: i.p, sinIgv: i.p, igv: 0, costo: r2(costo), cobro: r2(com), envio: r2(del), queda: r2(i.p - costo - com - del), estimado: !c };
  }
  return { REGLAS, web, sagaCW, sagaAng };
})();
