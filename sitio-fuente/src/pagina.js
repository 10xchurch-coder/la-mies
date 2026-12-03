(function(){
  'use strict';
  var c = window.LA_MIES || {}, doc = document;
  var q = function(s, r){ return [].slice.call((r || doc).querySelectorAll(s)); };
  var $ = function(id){ return doc.getElementById(id); };
  var quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function(v, a, b){ return v < a ? a : v > b ? b : v; };
  var suave = function(t){ return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  /* ---------- enlaces de la configuración ---------- */
  ['registro', 'entrar', 'privacidad', 'demo', 'demoHermano'].forEach(function(k){
    q('[data-cfg="' + k + '"]').forEach(function(e){ if (c[k]) e.href = c[k]; });
  });
  q('[data-cfg="mailto"]').forEach(function(e){ e.href = 'mailto:' + c.email + '?subject=' + encodeURIComponent('Pregunta sobre La Mies'); });
  q('[data-cfg="mailto-texto"]').forEach(function(e){ e.href = 'mailto:' + c.email; e.textContent = c.email; });
  var wa = (c.whatsapp || '').replace(/\D/g, '');
  q('[data-cfg="whatsapp"]').forEach(function(e){ if (wa){ e.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(c.mensajeWhatsApp || ''); e.hidden = false; } });
  ['instagram', 'facebook'].forEach(function(k){ q('[data-cfg="' + k + '"]').forEach(function(e){ if (c[k]){ e.href = c[k]; e.hidden = false; } }); });
  ['appStore', 'googlePlay'].forEach(function(k){ q('[data-cfg="' + k + '"]').forEach(function(e){ if (c[k]){ e.href = c[k]; e.hidden = false; } }); });
  if (c.appStore || c.googlePlay){ q('[data-tiendas="no"]').forEach(function(e){ e.hidden = true; }); q('[data-tiendas="si"]').forEach(function(e){ e.hidden = false; }); }

  /* ---------- aparecer al bajar ---------- */
  var ver = function(sel, cls, opt){
    var els = typeof sel === 'string' ? q(sel) : sel;
    if (!('IntersectionObserver' in window)){ els.forEach(function(e){ e.classList.add(cls); }); return; }
    var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting){ e.target.classList.add(cls); io.unobserve(e.target); } }); }, opt || { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function(e){ io.observe(e); });
  };
  ver('[data-v]', 'v');
  ver('.sem', 'v', { threshold: .3 });
  ver('#ruta', 'v', { threshold: .5 });
  ver('.est', 'on', { threshold: 0, rootMargin: '0px 0px -34% 0px' });

  /* ---------- lo que se mueve con la página ---------- */
  var av = $('avance'), cab = $('cab'), fijo = $('fijo'), par = q('[data-p]'), prob = q('.prob')[0], probE = q('.prob-e')[0], cam = $('cam'), camL = q('.cam-linea i')[0], enCola = false;
  function paso(){
    enCola = false;
    var y = window.scrollY, vh = window.innerHeight, h = doc.documentElement.scrollHeight - vh;
    av.style.transform = 'scaleX(' + (h > 0 ? y / h : 0) + ')';
    cab.classList.toggle('s', y > 40 || cab.classList.contains('ab'));
    var lst = $('lista'), lr = lst ? lst.getBoundingClientRect() : null;
    fijo.classList.toggle('s', y > vh * .7 && y < h - 520 && !(lr && lr.top < vh && lr.bottom > 0));
    if (prob && !quieto){
      var r = prob.getBoundingClientRect(), tot = r.height - vh;
      if (r.bottom > -100 && r.top < vh + 100){
        var p = clamp(-r.top / tot, 0, 1);
        probE.style.setProperty('--q', (1 - suave(clamp(p / .6, 0, 1))).toFixed(4));
        probE.style.setProperty('--u', suave(clamp((p - .3) / .3, 0, 1)).toFixed(4));
        probE.style.setProperty('--w', suave(clamp((p - .56) / .2, 0, 1)).toFixed(4));
      }
    }
    if (cam){
      var rc = cam.getBoundingClientRect();
      if (rc.bottom > 0 && rc.top < vh) camL.style.setProperty('--p', clamp((vh * .64 - rc.top) / rc.height, 0, 1).toFixed(4));
    }
    if (!quieto) par.forEach(function(e){
      var rr = e.parentNode.getBoundingClientRect();
      if (rr.bottom < -200 || rr.top > vh + 200) return;
      e.style.translate = '0 ' + ((rr.top + rr.height / 2 - vh / 2) * parseFloat(e.dataset.p)).toFixed(1) + 'px';
    });
  }
  addEventListener('scroll', function(){ if (!enCola){ enCola = true; requestAnimationFrame(paso); } }, { passive: true });

  /* ---------- menú del teléfono ---------- */
  var mb = $('menuB');
  if (mb){
    var menu = function(ab){ cab.classList.toggle('ab', ab); mb.setAttribute('aria-expanded', ab ? 'true' : 'false'); mb.setAttribute('aria-label', ab ? 'Cerrar el menú' : 'Abrir el menú'); paso(); };
    mb.addEventListener('click', function(){ menu(!cab.classList.contains('ab')); });
    q('#menuN a').forEach(function(a){ a.addEventListener('click', function(){ menu(false); }); });
    addEventListener('keydown', function(e){ if (e.key === 'Escape' && cab.classList.contains('ab')){ menu(false); mb.focus(); } });
    doc.addEventListener('click', function(e){ if (cab.classList.contains('ab') && !cab.contains(e.target)) menu(false); });
  }
  addEventListener('resize', paso);
  if (quieto && probE){ probE.style.setProperty('--q', '1'); probE.style.setProperty('--u', '1'); probE.style.setProperty('--w', '1'); }
  paso();

  /* ---------- videos: se cargan al acercarse y se reproducen cuando se ven ---------- */
  var chico = innerWidth < 700 || (navigator.connection && navigator.connection.saveData);
  function video(v){
    if (!v || !('IntersectionObserver' in window)) return;
    var cargar = function(){ if (v.dataset.poster && !v.poster) v.poster = v.dataset.poster; if (!v.getAttribute('src')){ v.src = (chico && v.dataset.srcM) || v.dataset.src; v.load(); } };
    var tocar = function(){ var pr = v.play(); if (pr && pr.catch) pr.catch(function(e){ if (e && e.name === 'NotAllowedError') v.controls = true; }); };   /* si el teléfono no deja que arranque solo (modo ahorro), aparece el botón de reproducir */
    v._cargar = cargar;
    new IntersectionObserver(function(es){ if (es[0].isIntersecting) cargar(); }, { rootMargin: '900px' }).observe(v);
    new IntersectionObserver(function(es){
      var e = es[es.length - 1];
      if (e.isIntersecting && !quieto){ cargar(); tocar(); } else if (!v.paused) v.pause();
    }, { threshold: .3 }).observe(v);
    if (quieto) v.controls = true;
  }
  var vh0 = $('vHero'), pie = q('#pie span')[0];
  video(vh0);
  var PIES = [[0, 'Una salida de verdad, en la app'], [2.3, 'Un toque para empezar'], [4.7, '¿Evangelismo o volantes?'], [5.9, 'El mapa marca cada cuadra caminada'], [11.9, 'El equipo se ve en vivo'], [16, 'Cada contacto queda anotado'], [22.6, 'El reloj y los metros corren solos'], [27.5, 'Contactos y promesas: se cuentan solos'], [35.9, 'Y queda marcado para toda la iglesia']];
  if (vh0 && pie) vh0.addEventListener('timeupdate', function(){
    var t = vh0.currentTime, k = 0;
    for (var i = 0; i < PIES.length; i++) if (t >= PIES[i][0]) k = i;
    if (pie.textContent !== PIES[k][1]) pie.textContent = PIES[k][1];
  });
  var vr = $('vRec'), caps = q('#caps button'), capK = -1;
  video(vr);
  if (vr && caps.length){
    vr.addEventListener('timeupdate', function(){
      var k = 0; caps.forEach(function(e, i){ if (vr.currentTime >= parseFloat(e.dataset.t) - .05) k = i; });
      if (k === capK) return; capK = k;
      caps.forEach(function(e, i){ e.classList.toggle('on', i === k); });
      var fila = caps[k].parentNode;   /* en teléfono la lista es una fila: se corre sola hasta el botón activo */
      if (fila.scrollWidth > fila.clientWidth + 4) fila.scrollTo({ left: caps[k].offsetLeft - (fila.clientWidth - caps[k].offsetWidth) / 2, behavior: quieto ? 'auto' : 'smooth' });
    });
    caps.forEach(function(e){ e.addEventListener('click', function(){
      vr._cargar && vr._cargar();
      var ir = function(){ vr.currentTime = parseFloat(e.dataset.t) + .1; var pr = vr.play(); if (pr && pr.catch) pr.catch(function(){}); };
      if (vr.readyState >= 1) ir(); else vr.addEventListener('loadedmetadata', ir, { once: true });
    }); });
    caps[0].classList.add('on');
  }

  /* ---------- evangelismo: el teléfono queda quieto y la pantalla cambia ---------- */
  var pasos = q('#pasos .paso'), pila = $('pila');
  if (pila && pasos.length){
    var caps2 = pasos.map(function(p, i){
      var o = p.querySelector('img'), im = new Image();
      im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = o.getAttribute('src'); im.width = 720; im.height = 1560;
      if (i === 0) im.className = 'on';
      pila.appendChild(im); return im;
    });
    var activo = function(k){ pasos.forEach(function(p, i){ p.classList.toggle('on', i === k); }); caps2.forEach(function(im, i){ im.classList.toggle('on', i === k); }); };
    if ('IntersectionObserver' in window){
      var ioP = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting && matchMedia('(min-width:961px)').matches) activo(pasos.indexOf(e.target)); }); }, { rootMargin: '-46% 0px -46% 0px', threshold: 0 });
      pasos.forEach(function(p){ ioP.observe(p); });
    }
  }

  /* ---------- asistencia: se puede tocar ---------- */
  var caras = $('caras'), cuenta = $('cuenta'), nota = $('asiNota');
  if (caras){
    var GENTE = ['Daniel', 'Nicolás', 'Lucía', 'Mateo', 'Sofía', 'Abril', 'Hugo', 'Marta', 'Lautaro', 'Raúl', 'Valentina', 'Diego'], tocado = false;
    var contar = function(){ cuenta.textContent = q('.cara.si', caras).length; };
    GENTE.forEach(function(n){
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'cara'; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<i>' + n.charAt(0) + '</i><span>' + n + '</span>';
      b.addEventListener('click', function(ev){
        if (ev.isTrusted && !tocado){ tocado = true; nota.textContent = 'Así de fácil'; }
        var si = b.classList.toggle('si'); b.setAttribute('aria-pressed', si ? 'true' : 'false'); contar();
      });
      caras.appendChild(b);
    });
    if (!quieto && 'IntersectionObserver' in window){
      var ioA = new IntersectionObserver(function(es){ es.forEach(function(e){
        if (!e.isIntersecting) return; ioA.disconnect();
        [0, 2, 3, 6, 10].forEach(function(k, n){ setTimeout(function(){ if (!tocado) caras.children[k].click(); }, 500 + n * 380); });
        setTimeout(function(){ if (!tocado) nota.textContent = 'Ahora tú: toca las caras'; }, 2700);
      }); }, { threshold: .55 });
      ioA.observe(caras);
    }
  }

  /* ---------- pestañas ---------- */
  function pestanas(lista, paneles, alCambiar){
    if (!lista) return;
    var bs = q('[role=tab]', lista);
    var ir = function(k, foco){
      bs.forEach(function(b, i){ b.setAttribute('aria-selected', i === k ? 'true' : 'false'); b.tabIndex = i === k ? 0 : -1; });
      alCambiar(k); if (foco) bs[k].focus();
    };
    bs.forEach(function(b, i){
      b.addEventListener('click', function(){ ir(i); });
      b.addEventListener('keydown', function(e){
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown'){ e.preventDefault(); ir((i + 1) % bs.length, true); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp'){ e.preventDefault(); ir((i + bs.length - 1) % bs.length, true); }
      });
    });
    ir(0);
  }
  var pcI = q('#pcImgs img');
  var pcListo = false;   /* la foto de una pestaña se pide recién cuando alguien la toca (no al abrir la página) */
  pestanas($('pcTabs'), null, function(k){ pcI.forEach(function(im, i){ im.classList.toggle('on', i === k); if (i === k && pcListo) im.loading = 'eager'; }); });
  pcListo = true;
  var rolP = q('#rolPan .rol-p');
  pestanas($('rolTabs'), null, function(k){ rolP.forEach(function(p, i){ p.hidden = i !== k; }); });

  /* ---------- precios: la cuenta ---------- */
  var R = $('cR');
  if (R){
    var PLANES = [[100, 29, 278, 348], [300, 59, 566, 708], [600, 99, 950, 1188], [1000, 150, 1440, 1800], [3000, 300, 2880, 3600]];
    var TR = [[0, 10], [20, 100], [40, 300], [60, 600], [80, 1000], [97, 3000]];
    var miles = function(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    var gente = function(v){
      if (v > 97) return 3001;
      for (var i = 1; i < TR.length; i++) if (v <= TR[i][0]){
        var a = TR[i - 1], b = TR[i], n = a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]);
        var paso = n < 100 ? 5 : n < 300 ? 10 : n < 1000 ? 20 : 100;
        return Math.round(n / paso) * paso;
      }
      return 3000;
    };
    var calc = function(){
      var v = +R.value, n = gente(v), mas = n > 3000;
      R.style.setProperty('--pc', v + '%');
      $('cN').textContent = mas ? 'Más de 3.000' : miles(n);
      $('cPlan').hidden = mas; $('cEsp').hidden = !mas; $('cBtn').hidden = mas;
      if (mas) return;
      var p = PLANES.filter(function(x){ return n <= x[0]; })[0];
      $('cK').textContent = 'Plan hasta ' + miles(p[0]) + ' personas activas';
      $('cM').textContent = 'US$' + miles(p[1]);
      $('cX').textContent = 'Unos US$' + (p[1] / n).toFixed(2).replace('.', ',') + ' por persona';
      $('cS').textContent = 'US$' + miles(p[3]);
      $('cA').textContent = 'US$' + miles(p[2]);
      $('cAh').textContent = 'Ahorras US$' + miles(p[3] - p[2]) + '. Son más de dos meses de regalo.';
    };
    R.addEventListener('input', calc); calc();
  }

  /* ---------- el mapa: una ciudad que se va marcando ---------- */
  function ciudad(svg, vivo){
    if (!svg) return null;
    var NS = 'http://www.w3.org/2000/svg', COLS = 13, ROWS = 10, X0 = -52, Y0 = -66, CW = 85, CH = 87, PAD = 8;
    var X = function(i){ return X0 + i * CW; }, Y = function(j){ return Y0 + j * CH; };
    var el = function(t, a, padre){ var e = doc.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); (padre || g).appendChild(e); return e; };
    var g = doc.createElementNS(NS, 'g'); g.setAttribute('transform', 'rotate(-8 500 380)'); svg.appendChild(g);
    var d = '', i, j;
    for (i = 0; i <= COLS; i++) d += 'M' + X(i) + ' ' + Y(0) + 'V' + Y(ROWS);
    for (j = 0; j <= ROWS; j++) d += 'M' + X(0) + ' ' + Y(j) + 'H' + X(COLS);
    el('path', { d: d, fill: 'none', stroke: 'rgba(255,255,255,.11)', 'stroke-width': 10 });
    el('path', { d: 'M' + X(0) + ' ' + Y(6) + 'H' + X(COLS), fill: 'none', stroke: 'rgba(255,255,255,.075)', 'stroke-width': 20 });
    el('rect', { x: X(6) + 11, y: Y(3) + 11, width: CW - 22, height: CH - 22, rx: 8, fill: 'rgba(82,201,138,.14)' });
    var capas = { volantes: el('g', {}), viejo: el('g', {}), mes: el('g', {}), semana: el('g', {}) };
    var COLOR = { semana: '#52C98A', mes: '#6B9BFF', viejo: '#8D9A92', volantes: '#F58A45' }, hechas = {};
    // una vereda: tipo 'h' u 'v', esquina (i,j), lado s (+1 / -1), dirección dir (+1 / -1)
    function vereda(capa, tipo, i, j, s, dir, fuera){
      var k = capa + tipo + i + '_' + j + '_' + s;
      if (hechas[k]) return hechas[k];
      var o = (fuera ? 6.6 : 3.4) * s, a, b;
      if (tipo === 'h'){ a = [X(i) + PAD, Y(j) + o]; b = [X(i + 1) - PAD, Y(j) + o]; } else { a = [X(i) + o, Y(j) + PAD]; b = [X(i) + o, Y(j + 1) - PAD]; }
      if (dir < 0){ var t = a; a = b; b = t; }
      var L = (tipo === 'h' ? CW : CH) - 2 * PAD;
      var ln = el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: COLOR[capa], 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': L, 'stroke-dashoffset': L }, capas[capa]);
      ln._L = L; return (hechas[k] = ln);
    }
    function barrio(c0, c1, r0, r1){
      var s = [], a, b;
      for (b = r0; b <= r1 + 1; b++) for (a = c0; a <= c1; a++) s.push(['h', a, b]);
      for (a = c0; a <= c1 + 1; a++) for (b = r0; b <= r1; b++) s.push(['v', a, b]);
      return s;
    }
    function pintar(capa, zona, espera, fuera){
      var cx = (X(zona[0]) + X(zona[1] + 1)) / 2, cy = (Y(zona[2]) + Y(zona[3] + 1)) / 2;
      barrio.apply(null, zona).forEach(function(sg){
        var mx = sg[0] === 'h' ? X(sg[1]) + CW / 2 : X(sg[1]), my = sg[0] === 'h' ? Y(sg[2]) : Y(sg[2]) + CH / 2;
        [1, -1].forEach(function(s){
          var ln = vereda(capa, sg[0], sg[1], sg[2], s, 1, fuera);
          if (!vivo || quieto){ ln.setAttribute('stroke-dashoffset', 0); return; }
          ln.style.transition = 'stroke-dashoffset .9s ease ' + (espera + Math.hypot(mx - cx, my - cy) * .0022).toFixed(2) + 's';
          requestAnimationFrame(function(){ requestAnimationFrame(function(){ ln.style.strokeDashoffset = 0; }); });
        });
      });
    }
    if (!vivo){ pintar('semana', [0, COLS - 1, 0, ROWS - 1], 0); return null; }
    pintar('viejo', [9, 12, 0, 2], .5);
    pintar('mes', [0, 2, 2, 5], .2);
    pintar('volantes', [5, 12, 6, 9], .8, true);
    if (quieto){ pintar('semana', [3, 8, 2, 5], 0); return null; }

    // los equipos: caminan en serpentina; cada uno va marcando las dos veredas
    function serpH(c0, c1, r0, r1, alReves){
      var s = [], adel = !alReves, a, b;
      for (b = r0; b <= r1; b++){
        if (adel) for (a = c0; a <= c1; a++) s.push(['h', a, b, 1]); else for (a = c1; a >= c0; a--) s.push(['h', a, b, -1]);
        if (b < r1) s.push(['v', adel ? c1 + 1 : c0, b, 1]);
        adel = !adel;
      }
      return s;
    }
    function serpV(c0, c1, r0, r1){
      var s = [], abajo = true, a, b;
      for (a = c0; a <= c1; a++){
        if (abajo) for (b = r0; b <= r1; b++) s.push(['v', a, b, 1]); else for (b = r1; b >= r0; b--) s.push(['v', a, b, -1]);
        if (a < c1) s.push(['h', a, abajo ? r1 + 1 : r0, 1]);
        abajo = !abajo;
      }
      return s;
    }
    var marcas = el('g', {}), pines = el('g', {});
    function equipo(ruta, vel, cada){
      var m = [1, -1].map(function(){ return el('circle', { r: 5, fill: '#fff', stroke: '#0D2A1C', 'stroke-width': 2, cx: -99, cy: -99 }, marcas); });
      var largo = ruta.map(function(sg){ return sg[0] === 'h' ? CW : CH; }), total = largo.reduce(function(a, b){ return a + b; }, 0);
      return { ruta: ruta, m: m, largo: largo, total: total, vel: vel, s: 0, k: -1, cada: cada, prox: cada * .6, fin: false };
    }
    var hud = { c: $('hudC'), k: $('hudK'), e: $('hudE') }, nC = 0, nK = 0;
    var E = [
      equipo(serpH(3, 7, 2, 6).concat([['v', 8, 6, 1]], serpH(3, 7, 7, 8, true)), 64, 250),
      equipo(serpV(3, 8, 2, 5), 56, 330),
      equipo(serpH(9, 11, 3, 6, true), 52, 290)
    ];
    function mover(e, dt){
      if (e.fin) return;
      e.s = Math.min(e.total, e.s + e.vel * dt);
      var acum = 0, k = 0;
      while (k < e.ruta.length - 1 && acum + e.largo[k] < e.s){ acum += e.largo[k]; k++; }
      for (var n = Math.max(0, e.k); n <= k; n++){
        var sg = e.ruta[n], L = e.largo[n], av = n < k ? L : e.s - (acum);
        [1, -1].forEach(function(sd){
          var ln = vereda('semana', sg[0], sg[1], sg[2], sd, sg[3]);
          var off = ln._L * (1 - clamp((av - PAD) / ln._L, 0, 1));
          if (off < parseFloat(ln.getAttribute('stroke-dashoffset'))) ln.setAttribute('stroke-dashoffset', off.toFixed(1));
        });
        if (n < k && n >= e.k && n !== e._cont){ e._cont = n; nC++; if (hud.c) hud.c.textContent = nC; }
      }
      e.k = k;
      var sg2 = e.ruta[k], t = clamp((e.s - acum) / e.largo[k], 0, 1), dir = sg2[3], px, py;
      if (sg2[0] === 'h'){ px = dir > 0 ? X(sg2[1]) + CW * t : X(sg2[1] + 1) - CW * t; py = Y(sg2[2]); e.m[0].setAttribute('cx', px); e.m[0].setAttribute('cy', py - 5); e.m[1].setAttribute('cx', px); e.m[1].setAttribute('cy', py + 5); }
      else { px = X(sg2[1]); py = dir > 0 ? Y(sg2[2]) + CH * t : Y(sg2[2] + 1) - CH * t; e.m[0].setAttribute('cx', px - 5); e.m[0].setAttribute('cy', py); e.m[1].setAttribute('cx', px + 5); e.m[1].setAttribute('cy', py); }
      if (e.s >= e.prox && t > .25 && t < .75){
        e.prox += e.cada; nK++;
        var lado = nK % 2 ? 12 : -12, cx = sg2[0] === 'h' ? px : px + lado, cy = sg2[0] === 'h' ? py + lado : py;
        var onda = el('circle', { cx: cx, cy: cy, r: 4, fill: 'none', stroke: '#EDBE4F', 'stroke-width': 2 }, pines);
        el('circle', { cx: cx, cy: cy, r: 3.8, fill: '#EDBE4F', stroke: '#0D2A1C', 'stroke-width': 1.4 }, pines);
        if (onda.animate) onda.animate([{ r: 4, opacity: .9 }, { r: 22, opacity: 0 }], { duration: 1300, easing: 'ease-out', fill: 'forwards' });
        if (hud.k) hud.k.textContent = nK;
        if (hud.e) hud.e.textContent = Math.ceil(nK * .72);
      }
      if (e.s >= e.total) e.fin = true;
    }
    var antes = 0, anda = false, visible = true, empezo = 0;
    function cuadro(ahora){
      if (!anda) return;
      if (!empezo) empezo = ahora;
      var dt = Math.min(.05, (ahora - (antes || ahora)) / 1000); antes = ahora;
      if (ahora - empezo > 900) E.forEach(function(e){ mover(e, dt); });
      if (E.every(function(e){ return e.fin; })){ anda = false; return; }
      requestAnimationFrame(cuadro);
    }
    function arrancar(){ if (!anda && visible && !doc.hidden && !E.every(function(e){ return e.fin; })){ anda = true; antes = 0; requestAnimationFrame(cuadro); } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function(es){ visible = es[0].isIntersecting; if (visible) arrancar(); else anda = false; }, { threshold: .05 }).observe(svg);
    doc.addEventListener('visibilitychange', function(){ if (doc.hidden) anda = false; else arrancar(); });
    arrancar();
    return E;
  }
  ciudad($('ciudad'), true);
  var c2 = $('ciudad2');
  if (c2){
    if ('IntersectionObserver' in window){ var io2 = new IntersectionObserver(function(es){ if (es[0].isIntersecting){ io2.disconnect(); ciudad(c2, false); } }, { rootMargin: '300px' }); io2.observe(c2); }
    else ciudad(c2, false);
  }
})();

/* Lista de espera: manda la hoja a la base (función lista_espera_unirse, 0097). La clave es la pública de la app. */
(function(){
  var f = document.getElementById('espera'); if (!f) return;
  var URL = 'https://kntylzdronpglqqgroqv.supabase.co/rest/v1/rpc/lista_espera_unirse';
  var KEY = 'sb_publishable_81akQST1pxlBbECLsn1vSg_ipsZgl0c';
  var msg = document.getElementById('espMsg'), btn = document.getElementById('espBtn'), ok = document.getElementById('espOk');
  function origen(){
    var p = new URLSearchParams(location.search), u = (p.get('utm_source') || p.get('origen') || '').toLowerCase();
    if (u) return u.slice(0, 40);
    var r = (document.referrer || '').toLowerCase();
    if (/instagram/.test(r)) return 'instagram';
    if (/facebook|fb\./.test(r)) return 'facebook';
    if (/whatsapp|wa\.me/.test(r)) return 'whatsapp';
    if (/google/.test(r)) return 'google';
    return r ? 'otro sitio' : 'web';
  }
  function malo(el, t){ el.setAttribute('aria-invalid', 'true'); el.focus(); msg.textContent = t; return false; }
  f.addEventListener('submit', function(e){
    e.preventDefault();
    var d = {}; Array.prototype.forEach.call(f.elements, function(el){ if (el.name){ el.removeAttribute('aria-invalid'); d[el.name] = (el.value || '').trim(); } });
    msg.textContent = '';
    if (d.iglesia.length < 3) return malo(f.iglesia, 'Escribe el nombre de la iglesia.');
    if (d.ciudad.length < 2) return malo(f.ciudad, 'Escribe la ciudad.');
    if (d.pastor.length < 2) return malo(f.pastor, 'Escribe tu nombre.');
    if (d.whatsapp.replace(/\D/g, '').length < 8) return malo(f.whatsapp, 'Escribe tu WhatsApp completo, con el código de área.');
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(d.email)) return malo(f.email, 'Revisa tu correo.');
    btn.disabled = true; btn.textContent = 'Anotando…';
    fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY },
      body: JSON.stringify({ p_iglesia: d.iglesia, p_ciudad: d.ciudad, p_provincia: d.provincia, p_pais: d.pais === 'XX' ? 'AR' : d.pais,
        p_pastor: d.pastor, p_whatsapp: d.whatsapp, p_email: d.email, p_tamano: d.tamano || null, p_origen: origen(), p_mensaje: null }) })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(x){
        if (!x.ok) throw new Error((x.j && x.j.message) || 'No se pudo anotar. Prueba de nuevo.');
        f.hidden = true; ok.hidden = false; ok.scrollIntoView({ behavior: 'smooth', block: 'center' });
      })
      .catch(function(err){ msg.textContent = (err && err.message) || 'No se pudo anotar. Revisa tu conexión y prueba de nuevo.'; })
      .then(function(){ btn.disabled = false; btn.textContent = 'Anotarme en la lista de espera'; });
  });

  /* ---------- video de presentación (se baja solo al tocar reproducir) ---------- */
  (function(){
    var v = document.getElementById('vPres'), b = document.getElementById('vPresB'); if (!v || !b) return;
    var caja = v.parentNode;
    var listo = function(){ if (!v.getAttribute('src')) v.src = v.getAttribute('data-src'); v.controls = true; };
    b.addEventListener('click', function(){ listo(); caja.classList.add('on'); var pr = v.play(); if (pr && pr.catch) pr.catch(function(){}); });
    v.addEventListener('play', function(){ caja.classList.add('on'); });
    [].slice.call(document.querySelectorAll('a[href="#video"]')).forEach(function(a){ a.addEventListener('click', function(){ listo(); }); });
  })();
})();
