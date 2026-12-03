/* Abi y Tito en iglesiavictoria.com: arma la estantería de los 52 libros, la página de cada libro
   (con la clase completa para los maestros) y la página para donar.
   Los datos viven en libros.json, al lado de este archivo. */
(function () {
  var me = document.currentScript && document.currentScript.src;
  var BASE = me ? me.replace(/[^\/]*$/, '') : 'https://10xchurch-coder.github.io/la-mies/abi-y-tito/';
  var MEDIA = 'https://static.wixstatic.com/media/';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function img(id, w) { return MEDIA + id + '/v1/fill/w_' + w + ',h_' + w + ',al_c,q_85,enc_auto/tapa.jpg'; }
  function cat(data, b) { return data.categorias[b.cat - 1]; }
  function pesos(n) { return '$' + Math.round(n).toLocaleString('es-AR'); }
  function precio(cfg, k) {
    var usd = cfg.costos[k + '_usd'];
    return { usd: usd, ars: Math.round(usd * cfg.costos.dolar / 1000) * 1000 };
  }
  function bookUrl(b) { return b.listo ? '/' + b.pagina : '/libro.html?n=' + b.n; }

  function cover(b, c, big) {
    if (b.listo) {
      return '<div class="ayt-cover' + (big ? ' big' : '') + '" style="--c:' + c.color + '"><img src="' + img(b.tapa, big ? 720 : 360) +
        '" alt="Tapa del libro ' + esc(b.titulo) + '" loading="lazy"></div>';
    }
    if (b.portada) {
      return '<div class="ayt-cover' + (big ? ' big' : '') + '" style="--c:' + c.color + '"><img src="' + BASE + b.portada + (big ? '.jpg' : '-s.jpg') +
        '" alt="Tapa del libro ' + esc(b.titulo) + ', próximamente" loading="lazy"></div>';
    }
    return '<div class="ayt-cover soon' + (big ? ' big' : '') + '" style="--c:' + c.color + '" role="img" aria-label="Tapa del libro ' + esc(b.titulo) + ', próximamente">' +
      '<span class="badge">Próximamente</span><span class="k">Abi y Tito</span><span class="t">' + esc(b.titulo) +
      '</span><span class="n">Libro ' + b.n + '</span></div>';
  }

  function load(cb) {
    fetch(BASE + 'libros.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(cb)
      .catch(function () {
        var els = document.querySelectorAll('[data-ayt]');
        for (var i = 0; i < els.length; i++) els[i].innerHTML = '<p>No se pudo cargar la lista de libros. Probá de nuevo en un rato.</p>';
      });
  }


  function coverSrc(b, small) { return b.listo ? img(b.tapa, small ? 360 : 720) : BASE + b.portada + (small ? '-s.jpg' : '.jpg'); }
  /* ---------- Pared de tapas ---------- */
  function wall(el, data) {
    var order = [5, 1, 14, 27, 2, 40, 9, 22, 3, 45, 33, 4, 18, 50, 25, 7, 36, 52, 11, 30];
    el.innerHTML = order.map(function (n) { var b = data.libros[n - 1]; return '<img src="' + coverSrc(b, true) + '" alt="" loading="lazy">'; }).join('');
  }
  /* ---------- Los que ya salieron ---------- */
  function ready(el, data) {
    el.innerHTML = data.libros.filter(function (b) { return b.listo; }).map(function (b) {
      return '<a class="ayt-rcard" href="/' + b.pagina + '"><img src="' + coverSrc(b, false) + '" alt="Tapa del libro ' + esc(b.titulo) + '" loading="lazy"><div><small>Libro ' + b.n + ' · ' + esc(b.tema) +
        '</small><b>' + esc(b.titulo) + '</b><p>' + esc(b.desc) + '</p><span class="go">Leer gratis →</span></div></a>';
    }).join('');
  }
  /* ---------- Botones de trimestre ---------- */
  function qnav(el, data) {
    el.innerHTML = data.categorias.map(function (c) { return '<a href="#trimestre-' + c.id + '" style="--c:' + c.color + '">' + c.id + ' · ' + esc(c.name) + '</a>'; }).join('');
  }

  /* ---------- Estantería ---------- */
  function shelf(el, data) {
    var h = '';
    data.categorias.forEach(function (c) {
      var list = data.libros.filter(function (b) { return b.cat === c.id; });
      var ready = list.filter(function (b) { return b.listo; }).length;
      h += '<div class="ayt-cat" id="trimestre-' + c.id + '" style="--c:' + c.color + '"><div class="ayt-cat-head"><h3>' + esc(c.name) +
        '</h3><span>Trimestre ' + c.id + ' · libros ' + c.de + ' al ' + c.a + (ready ? ' · ' + ready + ' ya disponibles' : '') + '</span>' + (c.desc ? '<p>' + esc(c.desc) + '</p>' : '') + '</div><div class="ayt-grid">';
      list.forEach(function (b) {
        h += '<a class="ayt-item" href="' + bookUrl(b) + '">' + cover(b, c) + '<b>' + esc(b.titulo) + '</b><small>' +
          (b.listo ? 'Disponible · ' : 'Próximamente · clase lista · ') + esc(b.tema) + '</small></a>';
      });
      h += '</div></div>';
    });
    el.innerHTML = h;
  }

  /* ---------- Un libro ---------- */
  function book(el, data) {
    var n = parseInt(new URLSearchParams(location.search).get('n'), 10);
    var b = data.libros[n - 1];
    if (!b) { location.replace('/libros'); return; }
    if (b.listo) { location.replace('/' + b.pagina); return; }
    var c = cat(data, b), k = b.clase, cfg = data.config;
    var lib = precio(cfg, 'libro'), vid = precio(cfg, 'video');
    document.title = b.titulo + ' · Abi y Tito | Iglesia Bautista Victoria';
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', b.desc);
    el.style.setProperty('--c', c.color);
    var prev = data.libros[n - 2], next = data.libros[n];
    var h = '<div class="ayt-book"><div>' + cover(b, c, true) + '</div><div>' +
      '<span class="tag">Libro ' + b.n + ' · ' + esc(c.name) + '</span>' +
      '<h1>' + esc(b.titulo) + '</h1><p class="lede">' + esc(b.desc) + '</p>' +
      '<ul class="ayt-chips"><li>✔ Clase para niños: ya disponible</li><li class="off">Libro: próximamente</li>' +
      '<li class="off">Libro para colorear: próximamente</li><li class="off">Diapositivas: próximamente</li><li class="off">Video: próximamente</li></ul>' +
      '<div class="ayt-note"><b>El libro, el libro para colorear y las diapositivas salen próximamente.</b>' +
      'La clase para los maestros ya está lista abajo: la podés usar o imprimir hoy.</div>' +
      '<div class="ayt-actions"><a class="btn btn-sky" href="#clase">Ver la clase</a>' +
      '<a class="btn btn-line" href="/donar.html?libros=' + b.n + '">Ayudar a producir este libro</a></div>' +
      '</div></div>';

    h += '<article class="ayt-lesson" id="clase"><span class="tag">Material para la clase · 45 minutos · de 4 a 8 años</span>' +
      '<h2>Clase: ' + esc(b.tema) + '</h2>' +
      '<p><b>Objetivo:</b> ' + esc(k.objetivo) + '</p>' +
      '<h3>Versículo para memorizar</h3><blockquote class="ayt-verse">«' + esc(b.versiculo.texto) + '»<cite>' + esc(b.versiculo.ref) + ' (RVG)</cite></blockquote>' +
      '<h3>La historia de la Biblia: ' + esc(b.historia) + '</h3><p><b>Leer:</b> ' + esc(b.pasaje) + ' (RVG)</p><p>' + esc(k.relato) + '</p>' +
      '<h3>Lo que vamos a enseñar</h3><ol>' + k.puntos.map(function (p) { return '<li><b>' + esc(p.t) + '.</b> ' + esc(p.x) + '</li>'; }).join('') + '</ol>' +
      '<h3>Plan de la clase</h3><ul class="ayt-plan">' +
      '<li><em>5 min</em><span><b>Bienvenida.</b> Saludar a cada chico por nombre, cantar y orar juntos.</span></li>' +
      '<li><em>10 min</em><span><b>La historia de la Biblia.</b> Leer ' + esc(b.pasaje) + ' y contarla con palabras simples. Después, contar de qué se trata el libro de Abi y Tito.</span></li>' +
      '<li><em>5 min</em><span><b>El versículo.</b> ' + esc(k.juego_versiculo) + '</span></li>' +
      '<li><em>10 min</em><span><b>Juego.</b> ' + esc(k.juego) + '</span></li>' +
      '<li><em>10 min</em><span><b>Manualidad.</b> ' + esc(k.manualidad) + '</span></li>' +
      '<li><em>5 min</em><span><b>Repaso y oración.</b> Hacer las preguntas, repetir el versículo y orar por lo aprendido.</span></li></ul>' +
      '<h3>Preguntas para charlar</h3><ul>' + k.preguntas.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' +
      '<h3>Desafío para la semana en casa</h3><p>' + esc(k.desafio) + '</p>' +
      '<div class="ayt-actions"><button class="btn btn-sky" type="button" onclick="window.print()">Imprimir esta clase</button>' +
      '<a class="btn btn-line" href="https://wa.me/?text=' + encodeURIComponent('Clase gratis para chicos: «' + b.titulo + '» (Abi y Tito). ' + location.href.split('#')[0]) + '" target="_blank" rel="noopener">Compartir por WhatsApp</a></div>' +
      '</article>';

    h += '<div class="ayt-help"><h3>¿Querés que este libro salga antes?</h3><p>Producir el libro con su libro para colorear y diapositivas cuesta unos <b>' +
      pesos(lib.ars) + '</b> (USD ' + lib.usd + '). El video animado de unos 6 minutos cuesta unos <b>' + pesos(vid.ars) + '</b> (USD ' + vid.usd +
      '). Todo se regala gratis a familias e iglesias.</p><div class="btns"><a class="btn btn-sky" href="/donar.html?libros=' + b.n +
      '">Donar para este libro</a></div></div>';

    h += '<div class="ayt-actions" style="justify-content:space-between">' +
      (prev ? '<a class="btn btn-line" href="' + bookUrl(prev) + '">← ' + esc(prev.titulo) + '</a>' : '<span></span>') +
      (next ? '<a class="btn btn-line" href="' + bookUrl(next) + '">' + esc(next.titulo) + ' →</a>' : '') + '</div>';
    el.innerHTML = h;
    if (location.hash === '#clase') { var t = document.getElementById('clase'); if (t) t.scrollIntoView(); }
  }

  /* ---------- Donar ---------- */
  function donate(el, data) {
    var cfg = data.config, lib = precio(cfg, 'libro'), vid = precio(cfg, 'video');
    var pre = (new URLSearchParams(location.search).get('libros') || '').split(',').map(function (x) { return parseInt(x, 10); });
    var h = '<div class="ayt-costs">' +
      '<div class="ayt-cost"><span>Un libro</span><strong>' + pesos(lib.ars) + '</strong><span>USD ' + lib.usd + '. ' + esc(cfg.costos.libro_detalle) + '.</span></div>' +
      '<div class="ayt-cost"><span>Un video</span><strong>' + pesos(vid.ars) + '</strong><span>USD ' + vid.usd + '. ' + esc(cfg.costos.video_detalle) + '.</span></div>' +
      '<div class="ayt-cost"><span>Los 52 libros con video</span><strong>' + pesos((lib.ars + vid.ars) * 48 + vid.ars * 4) + '</strong><span>Los 48 libros que faltan, más los videos de los 52.</span></div></div>' +
      '<h3 style="margin-top:40px">Elegí qué querés ayudar a producir</h3><p>Marcá el libro, el video o los dos. El total se suma solo.</p>' +
      '<div class="ayt-quick"><button type="button" data-q="next">Los próximos 4 libros</button><button type="button" data-q="cat1">Todo el trimestre 1</button><button type="button" data-q="clear">Borrar todo</button></div>' +
      '<div class="ayt-pick">';
    data.categorias.forEach(function (c) {
      var list = data.libros.filter(function (b) { return b.cat === c.id; });
      h += '<details style="--c:' + c.color + '"' + (c.id === 1 || pre.some(function (n) { return n >= c.de && n <= c.a; }) ? ' open' : '') +
        '><summary>' + esc(c.name) + '<small>libros ' + c.de + ' al ' + c.a + '</small></summary>';
      list.forEach(function (b) {
        h += '<div class="ayt-row' + (b.listo ? ' done' : '') + '"><div class="nm">' + b.n + '. ' + esc(b.titulo) + '<small>' + esc(b.tema) + (b.listo ? ' · el libro ya está hecho' : '') + '</small></div>' +
          (b.listo ? '<span></span>' : '<label><input type="checkbox" data-n="' + b.n + '" data-k="libro"' + (pre.indexOf(b.n) >= 0 ? ' checked' : '') + '> Libro ' + pesos(lib.ars) + '</label>') +
          '<label><input type="checkbox" data-n="' + b.n + '" data-k="video"> Video ' + pesos(vid.ars) + '</label></div>';
      });
      h += '</details>';
    });
    h += '</div><div class="ayt-total" aria-live="polite"><div class="sum">Total: $0</div><div class="lst">Todavía no elegiste nada.</div><div class="btns"></div></div>';
    el.innerHTML = h;

    var sum = el.querySelector('.sum'), lst = el.querySelector('.lst'), btns = el.querySelector('.ayt-total .btns');
    function update() {
      var picks = [], total = 0;
      el.querySelectorAll('input[type=checkbox]:checked').forEach(function (i) {
        var b = data.libros[+i.dataset.n - 1], isV = i.dataset.k === 'video';
        total += isV ? vid.ars : lib.ars;
        picks.push((isV ? 'Video' : 'Libro') + ' ' + b.n + ' «' + b.titulo + '»');
      });
      sum.textContent = 'Total: ' + pesos(total);
      lst.textContent = picks.length ? picks.join(' · ') : 'Todavía no elegiste nada. También podés donar cualquier monto.';
      var mp = cfg.mercadopago, msg = '¡Hola! Doné para producir los libros de Abi y Tito' +
        (picks.length ? ': ' + picks.join(', ') + '. Total: ' + pesos(total) + '.' : '.');
      var b = '';
      if (mp.link) b += '<a class="btn btn-sky" href="' + esc(mp.link) + '" target="_blank" rel="noopener">Donar con Mercado Pago' + (total ? ' ' + pesos(total) : '') + '</a>';
      if (mp.alias) b += '<span class="ayt-alias">Alias para transferir sin comisión: ' + esc(mp.alias) + ' <button type="button" class="btn btn-ghost" data-copy="' + esc(mp.alias) + '" style="min-height:34px;padding:.2em .8em">Copiar</button></span>';
      if (!mp.link && !mp.alias) b += '<span class="ayt-alias">El link de Mercado Pago está por llegar. Escribinos y te lo pasamos.</span>';
      b += '<a class="btn btn-ghost" href="https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">Avisanos qué elegiste</a>';
      btns.innerHTML = b;
    }
    el.addEventListener('change', update);
    el.addEventListener('click', function (e) {
      var q = e.target.getAttribute && e.target.getAttribute('data-q');
      var cp = e.target.getAttribute && e.target.getAttribute('data-copy');
      if (cp) { navigator.clipboard && navigator.clipboard.writeText(cp); e.target.textContent = '¡Copiado!'; return; }
      if (!q) return;
      el.querySelectorAll('input[type=checkbox]').forEach(function (i) {
        var n = +i.dataset.n, book = data.libros[n - 1];
        if (q === 'clear') i.checked = false;
        if (q === 'next') i.checked = i.dataset.k === 'libro' && n >= 5 && n <= 8 && !book.listo ? true : i.checked;
        if (q === 'cat1') i.checked = n <= 13 ? true : i.checked;
      });
      update();
    });
    update();
  }


  /* ---------- Cuánto falta ---------- */
  function progress(el, data) {
    var total = data.libros.length, ready = data.libros.filter(function (b) { return b.listo; }).length;
    var videos = data.config.videos_listos || 0, classes = total;
    function bar(label, n, of, note) {
      var pct = Math.max(2, Math.round(n / of * 100));
      return '<div class="ayt-bar"><div class="top">' + label + '<span>' + n + ' de ' + of + (note ? ' · ' + note : '') +
        '</span></div><div class="track"><div class="fill" style="width:' + pct + '%"></div></div></div>';
    }
    el.innerHTML = '<div class="ayt-bars">' + bar('Clases para maestros escritas', classes, total, '¡listas!') +
      bar('Libros publicados', ready, total) + bar('Videos animados', videos, total, 'el primero está en camino') + '</div>';
  }
  function stats(el, data) {
    var total = data.libros.length, ready = data.libros.filter(function (b) { return b.listo; }).length;
    el.innerHTML = '<div class="ayt-stats"><div class="ayt-stat"><b>' + total + '</b><span>historias, una por semana</span></div>' +
      '<div class="ayt-stat"><b>' + ready + '</b><span>libros ya publicados</span></div>' +
      '<div class="ayt-stat"><b>' + total + '</b><span>clases ya escritas</span></div>' +
      '<div class="ayt-stat"><b>$0</b><span>para las familias: todo es gratis</span></div></div>';
  }

  load(function (data) {
    var map = { shelf: shelf, book: book, donate: donate, progress: progress, stats: stats, wall: wall, ready: ready, qnav: qnav };
    var els = document.querySelectorAll('[data-ayt]');
    for (var i = 0; i < els.length; i++) {
      var f = map[els[i].getAttribute('data-ayt')];
      if (f) f(els[i], data);
    }
  });
})();
