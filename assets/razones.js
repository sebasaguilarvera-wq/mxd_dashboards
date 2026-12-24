// Recuadro "¿Por qué puede estar pasando?" (regla de Sebastian, 14-dic): junta las razones que mandan los hilos
// (assets/razones.json) con las que la página calcula en vivo (ej. stock de la página de un anuncio).
// Rayas en gráficos por día (/organico y /web): Razones.rayar(id, areas, dias, x, y1, y2, atraso)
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
.rz .vacio{font-size:13px;color:var(--muted)}
.rz-ray{margin-top:12px}.rz-ray h3{font-size:13px;margin:0 0 6px;color:var(--muted);font-weight:600}
.rz-ray ul{list-style:none;margin:0;padding:0;display:grid;gap:6px;font-size:13px;line-height:1.4}
.rz-ray li{display:grid;grid-template-columns:20px 1fr;gap:8px}
.rz-ray i{font-style:normal;font-size:11px;font-weight:700;line-height:18px;width:18px;height:18px;border-radius:50%;text-align:center;background:var(--raya,#e9e6ff);color:var(--raya-t,#111)}
.rz-ray small{color:var(--muted);font-size:12px}`;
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
  // Fechas para marcar en los gráficos (arreglos y cambios): [{f, t, e}]
  async function marcas(areas) {
    return (await lista()).filter((r) => (r.areas || []).some((a) => areas.includes(a)) && (r.estado === 'arreglado' || r.estado === 'hito'))
      .map((r) => ({ f: r.arreglo || r.fecha, t: r.titulo, e: r.estado }));
  }
  // Raya numerada en un gráfico por día + lista debajo de lo que cambió ese día.
  // dias: ['2026-12-24', …] en el orden del gráfico · x(i): borde izquierdo del día i · y1, y2: alto de la raya · atraso: días que tarda el dato
  async function rayar(id, areas, dias, x, y1, y2, atraso = 0) {
    const el = document.getElementById(id), svg = el && el.querySelector('svg'); if (!svg || !dias.length) return;
    const ms = await marcas(areas); if (!svg.isConnected) return; // ya se volvió a pintar con otras fechas
    const ult = dias[dias.length - 1], hoy = new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10);
    const porDia = {}; ms.forEach((m) => { (porDia[m.f] ||= []).push((m.e === 'arreglado' ? 'Arreglado: ' : '') + m.t); });
    const fs = Object.keys(porDia).sort(), dentro = fs.filter((f) => dias.includes(f));
    // Lo que se cambió hace nada y el gráfico aún no alcanza a mostrar
    const falta = atraso ? fs.filter((f) => f > ult && f <= hoy && Date.parse(hoy) - Date.parse(ult) <= (atraso + 1) * 864e5) : [];
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('pointer-events', 'none');
    g.innerHTML = dentro.map((f, n) => { const v = x(dias.indexOf(f)); return `<line x1="${v}" x2="${v}" y1="${y1}" y2="${y2}" stroke="var(--raya,#e9e6ff)" stroke-width="1.5" stroke-dasharray="4 3"/><circle cx="${v}" cy="${y1}" r="8" fill="var(--raya,#e9e6ff)"/><text x="${v}" y="${y1 + 4}" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--raya-t,#111)">${n + 1}</text>`; }).join('');
    svg.appendChild(g);
    const fila = (f, n) => `<li><i>${n}</i><span><b>${dia(f)}</b> ${porDia[f].map(esc).join(' · ')}${n === '…' ? ` <small>La raya sale cuando Google publique ese día (${atraso} días de atraso).</small>` : ''}</span></li>`;
    let ul = el.querySelector('.rz-ray'); if (ul) ul.remove();
    if (dentro.length + falta.length) el.insertAdjacentHTML('beforeend', `<div class="rz-ray"><h3>Qué cambió y cuándo</h3><ul>${dentro.map((f, n) => fila(f, n + 1)).join('')}${falta.map((f) => fila(f, '…')).join('')}</ul></div>`);
  }
  window.Razones = { pintar, marcas, lista, rayar };
})();
