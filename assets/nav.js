// Menú "constelación" de MXD: barra oscura con el logo (vuelve al mapa de Inicio) y una fila de puntos, uno por tablero.
// Se carga justo después de <nav class="mxd-nav">…</nav>: conserva el .nav-st y el .nav-btn de cada página.
(() => {
  const CH = [
    { id: 'resumen', n: 'Resumen', href: '/resumen', c: '#f3f1ec', g: '' },
    { id: 'cw', n: 'Classic World', href: '/saga-cw', c: '#f27d48', g: 'saga' },
    { id: 'ang', n: 'Angeltex', href: '/saga-angeltex', c: '#4b93ec', g: 'saga' },
    { id: 'spauta', n: 'Pauta y orgánico', href: '/saga-pauta', c: '#e3a536', g: 'saga' },
    { id: 'web', n: 'Web y Google', href: '/web', c: '#2db38b', g: 'web' },
    { id: 'org', n: 'Posicionamiento orgánico', href: '/organico', c: '#6b93ff', g: 'web' },
    { id: 'meta', n: 'Meta', href: '/meta', c: '#3f92f7', g: 'web' },
    { id: 'pauta', n: 'Pauta en prueba', href: '/pauta', c: '#e8705c', g: 'prueba' },
  ];
  const GN = { saga: 'Saga Falabella', web: 'Web Pasillo' };
  const logo = (w) => `<svg class="mx-logo" width="${w}" height="${Math.round(w * 185 / 600)}" viewBox="0 0 600 185" aria-hidden="true"><g fill="none" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"><path stroke="#fff" d="M15,168 V61 A46,46 0 0 1 107,61 V168 M107,61 A46,46 0 0 1 199,61 V168"/><path class="mx-x" stroke="#4b9e52" d="M256,15 V21 A71,71 0 0 0 398,21 V15 M256,170 V163 A71,71 0 0 1 398,163 V170"/><path stroke="#fff" d="M454,15 H508 A77,77 0 0 1 508,169 H454 Z"/></g></svg>`;
  window.MXD_CH = CH; window.MXD_GN = GN; window.MXD_LOGO = logo;

  const nav = document.querySelector('nav.mxd-nav');
  if (!nav) return;
  const path = location.pathname.replace(/\/$/, '') || '/';
  const cur = CH.find((c) => c.href === path);
  const st = nav.querySelector('.nav-st');
  const btn = nav.querySelector('.nav-btn');
  nav.textContent = '';
  nav.classList.add('mx-nav');
  nav.setAttribute('aria-label', 'Tableros');

  const home = document.createElement('a');
  home.href = '/'; home.className = 'mx-home'; home.title = 'Inicio: mapa de canales';
  home.setAttribute('aria-label', 'Inicio: mapa de canales');
  home.innerHTML = logo(84);
  nav.append(home);

  const row = document.createElement('div');
  row.className = 'mx-row';
  let prev = null;
  CH.forEach((c, i) => {
    if (i > 0 && c.g !== prev) { const gap = document.createElement('span'); gap.className = 'mx-gap'; gap.setAttribute('aria-hidden', 'true'); row.append(gap); }
    prev = c.g;
    const a = document.createElement('a');
    a.href = c.href;
    a.className = 'mx-dot' + (cur && cur.id === c.id ? ' on' : '');
    a.style.setProperty('--c', c.c);
    a.style.setProperty('--i', i);
    const grupo = GN[c.g] ? GN[c.g] + ' · ' : '';
    a.innerHTML = `<i></i><span>${c.n}</span>`;
    if (cur && cur.id === c.id) { a.setAttribute('aria-current', 'page'); a.querySelector('i').style.viewTransitionName = 'dot-' + c.id; }
    a.setAttribute('aria-label', grupo + c.n);
    row.append(a);
  });
  nav.append(row);

  if (st) nav.append(st);
  if (btn) {
    btn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg><span>Actualizar</span>';
    btn.setAttribute('aria-label', 'Actualizar');
    btn.addEventListener('click', () => { btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin'); });
    nav.append(btn);
  }
})();
