// Recuadro "¿Por qué puede estar pasando?" (regla de Sebastian, 14-dic): junta las razones que mandan los hilos
// (assets/razones.json) con las que la página calcula en vivo (ej. stock de la página de un anuncio).
// Uso: Razones.pintar('id-del-div', ['meta', 'web'], [{estado:'frena', titulo:'…', detalle:'…', fuente:'En vivo'}])
(function () {
  const css = `
.rz{display:grid;gap:12px}
.rz-col{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.rz h3{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 6px}
.rz ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.rz li{display:grid;grid-template-columns:12px 1fr;gap:4px 10px;font-size:13px;line-height:1.35}
.rz li i{width:10px;height:10px;border-radius:50%;margin-top:4px;background:var(--c)}
.rz li b{font-weight:600}
.rz li small{grid-column:2;color:var(--muted);font-size:12px}
.rz .vacio{font-size:13px;color:var(--muted)}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const COL = { frena: '#c4523f', vigilar: '#c98a1e', arreglado: '#2c8a63', hito: '#5d82b0' };
  const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const dia = (iso) => iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('es-PE', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : '';
  let cache = null;
  async function lista() {
    if (!cache) cache = fetch('/assets/razones.json?v=' + Math.floor(Date.now() / 6e5)).then((r) => r.json()).then((d) => d.razones || []).catch(() => []);
    return cache;
  }
  const item = (r) => `<li style="--c:${COL[r.estado] || '#8a96a0'}"><i></i><span><b>${esc(r.titulo)}</b>${r.detalle ? ' ' + esc(r.detalle) : ''}</span>` +
    `<small>${r.estado === 'arreglado' ? 'Arreglado el ' + dia(r.arreglo) : r.fecha ? 'Desde el ' + dia(r.fecha) : ''}${r.fuente ? ' · ' + esc(r.fuente) : ''}</small></li>`;
  async function pintar(id, areas, extra = []) {
    const el = document.getElementById(id); if (!el) return;
    const todas = [...extra, ...(await lista()).filter((r) => (r.areas || []).some((a) => areas.includes(a)))];
    const ahora = todas.filter((r) => r.estado === 'frena' || r.estado === 'vigilar').sort((a, b) => (a.estado === 'frena' ? 0 : 1) - (b.estado === 'frena' ? 0 : 1));
    const antes = todas.filter((r) => r.estado === 'arreglado' || r.estado === 'hito').sort((a, b) => String(b.arreglo || b.fecha).localeCompare(String(a.arreglo || a.fecha)));
    el.innerHTML = `<div class="rz"><div class="rz-col">
      <div><h3>Puede estar frenando hoy</h3>${ahora.length ? '<ul>' + ahora.map(item).join('') + '</ul>' : '<p class="vacio">Nada reportado.</p>'}</div>
      <div><h3>Cambios recientes (para comparar antes y después)</h3>${antes.length ? '<ul>' + antes.map(item).join('') + '</ul>' : '<p class="vacio">Nada reportado.</p>'}</div>
    </div><div class="leg-w"><span><i style="background:${COL.frena}"></i>Frena ventas</span><span><i style="background:${COL.vigilar}"></i>Vigilar</span><span><i style="background:${COL.arreglado}"></i>Arreglado</span><span><i style="background:${COL.hito}"></i>Cambio que mueve los números</span></div></div>`;
  }
  // Fechas para marcar en los gráficos (arreglos y cambios): [{f, t}]
  async function marcas(areas) {
    return (await lista()).filter((r) => (r.areas || []).some((a) => areas.includes(a)) && (r.estado === 'arreglado' || r.estado === 'hito'))
      .map((r) => ({ f: r.arreglo || r.fecha, t: r.titulo }));
  }
  window.Razones = { pintar, marcas, lista };
})();
