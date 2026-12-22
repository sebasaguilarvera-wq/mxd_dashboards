// SEO web (/organico y /web): filtro de marca compartido (pedido de Sebastian 21-dic: "adentro de cada uno filtrar cada marca").
// La marca viaja en la URL (?marca=) y en las pestañas de arriba, para pasar de Google a Ventas sin perderla.
window.SEOWEB = (() => {
  const MARCAS = ['Classic World', 'Samsara y Cocoon', 'Cuktech', 'ALLPOWERS', 'Arrurrú', 'Sun Pro', 'Intibon', 'La Doña'];
  // Igual que api/_marcas.js: Samsara y Cocoon van juntas y la marca se normaliza al nombre de Shopify
  const CANON = { 'classic world': 'Classic World', samsara: 'Samsara y Cocoon', cocoon: 'Samsara y Cocoon', cuktech: 'Cuktech', allpowers: 'ALLPOWERS',
    'arrurrú': 'Arrurrú', arrurru: 'Arrurrú', 'sun pro': 'Sun Pro', intibon: 'Intibon', 'la doña': 'La Doña', 'la dona': 'La Doña' };
  const grupo = (v) => { const t = String(v || '').trim(); return t ? CANON[t.toLowerCase()] || t : null; };
  function sync(v) {
    const u = new URL(location.href);
    v ? u.searchParams.set('marca', v) : u.searchParams.delete('marca');
    history.replaceState(null, '', u);
    document.querySelectorAll('.sub-tabs a[data-sub]').forEach((a) => {
      const x = new URL(a.getAttribute('href'), location.origin);
      v ? x.searchParams.set('marca', v) : x.searchParams.delete('marca');
      a.setAttribute('href', x.pathname + x.search);
    });
  }
  // Llena el select y devuelve una función que da la marca elegida ('' = todas)
  function init(sel, alCambiar) {
    sel.innerHTML = '<option value="">Todas las marcas</option>' + MARCAS.map((m) => `<option>${m}</option>`).join('');
    const q = new URLSearchParams(location.search).get('marca') || '';
    sel.value = MARCAS.includes(q) ? q : '';
    sync(sel.value);
    sel.addEventListener('change', () => { sync(sel.value); alCambiar(sel.value); });
    return () => sel.value;
  }
  return { MARCAS, grupo, init };
})();
