// Bloque "¿Qué anuncio es bueno?" de /meta y /anuncios?ver=sesiones: 10 personitas por anuncio según lo que hizo la gente en la tienda.
// En vivo: eventos pas_interes (10 s mirando, o tocó) y pas_toco (tocó algo; desde el 23-dic 16:50 sin contar el aviso del correo) que la tienda manda a Google Analytics (snippets/pas-clarity.liquid).
// Antes de eso: foto fija de Clarity (assets/anuncio_bueno.json). Resultado: se lee de las personitas pintadas; menos de MIN visitas no alcanza para decidir.
window.AnuncioBueno = (() => {
  const MIN = 20, VER = 5, BUENO = 4, REGULAR = 2;
  const norm = (t) => String(t || '').trim().toLowerCase();
  const per = (c) => `<svg class="p" viewBox="0 0 26 35" aria-hidden="true" style="fill:var(--${c})"><circle cx="13" cy="7.5" r="6.5"/><path d="M2 33V25a9 9 0 0 1 9-9h4a9 9 0 0 1 9 9v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/></svg>`;
  let CFG = null, modo = null, vivo = { k: '', d: null }, ult = null;
  fetch('/assets/anuncio_bueno.json?v=' + Math.floor(Date.now() / 6e5)).then((r) => r.json()).then((j) => { CFG = j; ult && pintar(...ult); }).catch(() => {});

  // Reparte 10 personitas (compró, tocó, miró, se fue) por mayor resto, para que siempre sumen 10
  function diez(r) {
    const comp = Math.min(r.compro || 0, r.toco), partes = [comp, r.toco - comp, Math.max(0, r.interes - r.toco), Math.max(0, r.n - r.interes)];
    const x = partes.map((v) => v * 10 / r.n), b = x.map(Math.floor);
    x.map((v, i) => [v - b[i], i]).sort((p, q) => q[0] - p[0] || p[1] - q[1]).slice(0, 10 - b.reduce((s, v) => s + v, 0)).forEach(([, i]) => b[i]++);
    return b;
  }
  function resultado(r) {
    if (r.n < MIN) return ['poca', 'Aún poca gente'];
    const [c, t] = diez(r), k = c + t;
    return k >= BUENO ? ['bueno', 'Bueno'] : k >= REGULAR ? ['regular', 'Regular'] : ['flojo', 'Flojo'];
  }
  function filasClarity() {
    return Object.entries(CFG.clarity.anuncios).map(([k, v]) => ({ k, ...v, compro: 0, marca: k.startsWith('cw_') ? 'Classic World' : 'Samsara y Cocoon' }));
  }
  function filasVivo(d, marca) {
    const o = {};
    for (const a of d.meta?.anuncios || []) { const k = norm(a.nombre), x = (o[k] ||= { k, gasto: 0, marca: marca(a.campana), foto: a.foto }); x.gasto += a.gasto || 0; }
    return Object.values(o).map((x) => {
      const w = d.web?.anuncios?.[x.k], n = w?.visRet || 0, toco = Math.min(n, w?.toco || 0);
      return { ...x, n, toco, interes: Math.min(n, Math.max(toco, w?.interes || 0)), seg: n ? w.seg / n : null, compro: d.pedidos.filter((p) => norm(p.anuncio) === x.k && p.f >= d.desde && p.f <= d.hasta).length };
    });
  }

  function pintar(el, c) {
    ult = [el, c];
    if (!CFG) return;
    const { datos, ads, fecha, S, esc } = c, ini = CFG.enVivoDesde, cl = CFG.clarity;
    const desde = ini && datos.desde < ini ? ini : datos.desde, hayVivo = ini && datos.hasta >= ini;
    const m = !hayVivo ? 'clarity' : modo || 'vivo';
    let filas, periodo, nota = '';
    if (m === 'vivo') {
      const k = desde + '|' + datos.hasta;
      const d = desde === datos.desde ? datos : vivo.k === k ? vivo.d : null;
      if (!d && vivo.k !== k) {
        vivo = { k, d: null };
        fetch(`/api/meta_panel?desde=${desde}&hasta=${datos.hasta}`).then((r) => r.json()).then((j) => { if (vivo.k === k) { vivo.d = j; pintar(...ult); } }).catch(() => { if (vivo.k === k) vivo = { k: '', d: null }; });
      }
      filas = d ? filasVivo(d, c.marca) : null;
      periodo = `Del ${fecha(desde)} al ${fecha(datos.hasta)}`;
    } else { filas = filasClarity(); periodo = `Del ${fecha(cl.desde)} al ${fecha(cl.hasta)}, visitas grabadas con Clarity`; }
    const est = {}; ads.forEach((a) => { est[norm(a.nombre)] = a.estado; });
    const ficha = (r) => CFG.fichas[r.k] || {}, nom = (r) => ficha(r).nombre || r.k.toUpperCase().replace(/^(IMAGEN|VIDEO|CARRUSEL)-PASILLO-|^CW_/, '');
    const fila = (r) => {
      const b = diez(r), v = resultado(r), f = ficha(r), foto = f.codigo ? `/assets/anuncios/${f.codigo}.jpg` : r.foto;
      const tx = `De cada 10: ${b[0]} compraron, ${b[1]} tocaron algo, ${b[2]} se quedaron mirando y ${b[3]} se fueron rápido`;
      return `<div class="ab-r${v[0] === 'poca' ? ' pg' : ''}"><span class="ab-f" style="${foto ? `background-image:url('${esc(foto)}')` : ''}"></span><div class="ab-n">${f.codigo ? `<b>${f.codigo}</b> ` : ''}${esc(nom(r))}${est[r.k] ? `<br>${c.estTag(est[r.k])}` : ''}</div>` +
        `<div class="ab-10" role="img" aria-label="${tx}">${['compro', 'toco', 'miro', 'fue'].map((x, i) => per(x).repeat(b[i])).join('')}</div>` +
        `<div class="ab-ds"><div class="ab-d"><span>Promedio </span><b>${r.seg == null ? '—' : Math.round(r.seg)}</b>${r.seg == null ? '' : ' s'}</div><div class="ab-d"><b>${r.toco}</b> de ${r.n}<span> tocaron algo</span></div><div class="ab-d">${r.toco ? `<b>${S(r.gasto / r.toco, 2)}</b><span> por persona que tocó</span>` : 'Nadie tocó'}</div></div>` +
        `<span class="ab-v ${v[0]}">${v[1]}</span></div>`;
    };
    let cuerpo = '<p class="ab-x">Cargando las visitas…</p>';
    if (filas) {
      const vis = filas.filter((r) => !c.filtroMarca || r.marca === c.filtroMarca), marcas = [...new Set(vis.filter((r) => r.n).map((r) => r.marca))].sort((a, b) => b.localeCompare(a));
      cuerpo = marcas.map((mk) => {
        const g = vis.filter((r) => r.marca === mk), ok = g.filter((r) => r.n >= VER).sort((a, b) => (a.n < MIN) - (b.n < MIN) || b.toco / b.n - a.toco / a.n || b.n - a.n), pocos = g.filter((r) => r.n < VER);
        const t = g.reduce((s, r) => [s[0] + r.toco, s[1] + r.n], [0, 0]);
        return `<div class="ab-m"><h3>${esc(mk)}</h3><span class="sub">${t[0]} de ${t[1]} visitas tocaron algo</span></div>` +
          (ok.length ? `<div class="ab-r ab-h"><span></span><span></span><span>De cada 10 que entran</span><span>Promedio ${m === 'vivo' ? 'mirando' : 'usando'} la página</span><span>Tocaron algo</span><span>Costo por persona que tocó</span><span>Resultado</span></div>` + ok.map(fila).join('') : '') +
          (pocos.length ? `<p class="ab-x">Con menos de ${VER} visitas: ${pocos.map((r) => esc(ficha(r).codigo || nom(r))).join(', ')}.</p>` : '');
      }).join('') || '<p class="ab-x">Todavía no hay visitas de anuncios en estas fechas.</p>';
    }
    el.hidden = false;
    el.innerHTML = `<h2>¿Qué anuncio es bueno? El que tiene más azul oscuro</h2><p class="sub">${periodo}</p>` +
      (hayVivo ? `<div class="ab-per"><button type="button" data-m="vivo" aria-pressed="${m === 'vivo'}">En vivo, desde el ${fecha(ini)}</button><button type="button" data-m="clarity" aria-pressed="${m === 'clarity'}">Del ${fecha(cl.desde)} al ${fecha(cl.hasta)}</button></div>` : '<div style="height:12px"></div>') +
      `<div class="ab-k"><div>${per('fue')}<span><b>Se fue rápido</b>La página abrió; salió antes de 10 segundos sin tocar</span></div><div>${per('miro')}<span><b>Se quedó mirando</b>10 segundos o más, sin tocar</span></div><div>${per('toco')}<span><b>Tocó algo</b>Una foto, una talla o un botón, sin importar los segundos</span></div><div>${per('compro')}<span><b>Compró</b>Pedido en la tienda que llegó por ese anuncio</span></div></div>${cuerpo}` +
      `<p class="ab-x" style="margin-top:18px"><b>Bueno:</b> ${BUENO} o más de cada 10 tocan algo o compran. <b>Regular:</b> 2 o 3. <b>Flojo:</b> menos de 2. <b>Aún poca gente:</b> menos de ${MIN} visitas, no alcanza para decidir.</p><p class="ab-x">Compara cada anuncio con los de su marca: los de Classic World llevan a una lista de juguetes, donde hay que tocar para ver uno, y los de Samsara y Cocoon llevan directo al producto.</p><p class="ab-x"><b>Ojo:</b> hasta el 23 de diciembre a las 4:50 p. m., cerrar el aviso del correo también contaba como tocar, así que los toques de antes salen de más, sobre todo en Classic World.</p>`;
    el.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { modo = b.dataset.m; pintar(...ult); }; });
  }
  return { pintar, diez, resultado };
})();
