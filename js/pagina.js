(() => {
  const $ = (s, d = document) => d.querySelector(s), $$ = (s, d = document) => [...d.querySelectorAll(s)];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, ahorro = navigator.connection?.saveData;
  // Horario en hora de Colombia: [abre, cierra], de domingo a sabado.
  const HORARIO = [[13, 19], [8, 19], [8, 19], [8, 19], [8, 19], [8, 19], [8, 19]];
  const hora = h => (h % 12 || 12) + ':00 ' + (h < 12 ? 'a. m.' : 'p. m.'), art = h => (h % 12 === 1 ? 'la ' : 'las ');
  const ahora = new Date(Date.now() - 5 * 36e5), dia = ahora.getUTCDay(), h = ahora.getUTCHours() + ahora.getUTCMinutes() / 60, [abre, cierra] = HORARIO[dia];
  const est = $('#estado'), man = HORARIO[(dia + 1) % 7][0];
  est.dataset.abierto = h >= abre && h < cierra;
  est.textContent = h < abre ? 'Abrimos hoy a ' + art(abre) + hora(abre) : h < cierra ? 'Abierto ahora, hasta ' + art(cierra) + hora(cierra) : 'Abrimos mañana a ' + art(man) + hora(man);
  $('#ano').textContent = new Date().getFullYear();

  // Menu del celular
  const menu = $('.menu'), abrir = v => { menu.setAttribute('aria-expanded', v); document.body.classList.toggle('menu-abierto', v); };
  menu.addEventListener('click', () => abrir(menu.getAttribute('aria-expanded') !== 'true'));
  $('#enlaces').addEventListener('click', () => abrir(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-abierto')) { abrir(false); menu.focus(); } });

  // Video de la entrada: no se descarga con ahorro de datos ni con movimiento reducido.
  const video = $('#video-entrada'), pausa = $('#pausa');
  if (!quieto && !ahorro) {
    video.src = 'assets/video/' + (matchMedia('(min-width:800px)').matches ? 'escritorio' : 'celular') + '.mp4';
    let parado = false;
    const tocar = () => video.play().then(() => { pausa.hidden = false; }).catch(() => {});
    tocar();
    pausa.addEventListener('click', () => { parado = !parado; parado ? video.pause() : tocar(); pausa.textContent = parado ? 'Seguir video' : 'Pausar video'; });
    new IntersectionObserver(([e]) => { e.isIntersecting ? parado || tocar() : video.pause(); }).observe(video);
  }

  // Ventilador
  const comp = $('#comparar'), rango = $('input', comp), poner = v => comp.style.setProperty('--x', v + '%');
  let tocado = false;
  ['pointerdown', 'keydown', 'input'].forEach(n => rango.addEventListener(n, () => { tocado = true; poner(rango.value); }));
  if (!quieto) new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    o.disconnect();
    const t0 = performance.now(), paso = t => { if (tocado) return; const q = Math.min(1, (t - t0) / 1100); rango.value = 50 - 22 * Math.sin(Math.PI * q); poner(rango.value); if (q < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }, { threshold: .7 }).observe(comp);

  // Reels: se cargan al tocarlos y suena uno a la vez.
  const carril = $('#carril'), vista = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) e.target.pause(); }), { threshold: .25 });
  carril.addEventListener('click', ev => {
    const b = ev.target.closest('[data-reel]');
    if (!b) return;
    const v = document.createElement('video');
    Object.assign(v, { src: b.dataset.reel, controls: true, playsInline: true, poster: $('img', b).currentSrc });
    v.setAttribute('aria-label', b.getAttribute('aria-label').replace('Reproducir: ', ''));
    v.addEventListener('play', () => $$('video', carril).forEach(o => { if (o !== v) o.pause(); }));
    b.replaceWith(v); vista.observe(v); v.focus(); v.play().catch(() => {});
  });
  $$('[data-mover]').forEach(b => b.addEventListener('click', () => carril.scrollBy({ left: b.dataset.mover * carril.clientWidth * .8, behavior: quieto ? 'auto' : 'smooth' })));

})();
