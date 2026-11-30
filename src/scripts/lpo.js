/*
 * Glocal LPO skin: behaviour (glitch reveals, crosshair cursor, target-lock clicks, HUD card corners).
 *
 * Purely presentational. It never moves, removes or rewrites content; it only
 *   - tags existing elements (gp-card, gp-btn, gp-pill, gp-img, gp-band, gp-prose-link, gp-grad)
 *     so styles/lpo.css can restyle the site's many hand-built blocks,
 *   - plays one-off cinematic reveals (clip-path wipes) as tagged elements scroll into view,
 *   - tilts hoverable cards in 3D toward the pointer, with a glare that follows it,
 *   - adds an aria-hidden, pointer-events:none "sky" of slowly drifting lpo blobs,
 *   - lifts dark logos / line-art on transparent backgrounds so they read on navy.
 * No dependencies. Respects prefers-reduced-motion; tilt only runs for fine pointers.
 */
(function () {
  'use strict';
  if (window.__gpSkin) return;
  window.__gpSkin = true;

  var doc = document, root = doc.documentElement, body = doc.body;
  if (!body) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  var seen = new WeakSet();
  var bands = [];
  var cardRects = new Map();
  // blocks that already animate themselves keep their own entrance
  var OWN_REVEAL = '[class*="reveal"],[data-aos],[class*="animat"],.elementor-invisible,[class*="fade"]';
  var SKIP_MOTION = '[class*="marquee"],[class*="swiper"],[class*="slick"],[class*="carousel"],[class*="ticker"],[class*="slider"]';

  // Some pages scroll inside <body> (html{overflow:hidden}) instead of the window.
  var bodyScroller = false;
  function detectScroller() {
    var ho = getComputedStyle(root).overflowY, bo = getComputedStyle(body).overflowY;
    bodyScroller = (ho === 'hidden' || ho === 'clip') && (bo === 'auto' || bo === 'scroll') && body.scrollHeight > body.clientHeight + 40;
  }
  function scrollTop() { return bodyScroller ? body.scrollTop : window.scrollY; }

  // ---- helpers ---------------------------------------------------------------
  function rgba(str) {
    var m = /rgba?\(([^)]+)\)/.exec(str || '');
    if (!m) return [0, 0, 0, 0];
    var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
    return [p[0] || 0, p[1] || 0, p[2] || 0, p.length > 3 ? p[3] : 1];
  }
  function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lum(c) { return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); }
  // chroma (0..1): how far a colour is from grey, independent of lightness
  function chroma(c) { return (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255; }
  function px(v) { return parseFloat(v) || 0; }
  function fourBorders(cs) {
    return px(cs.borderTopWidth) >= 1 && px(cs.borderRightWidth) >= 1 && px(cs.borderBottomWidth) >= 1 && px(cs.borderLeftWidth) >= 1 &&
      cs.borderTopStyle !== 'none' && cs.borderLeftStyle !== 'none' && rgba(cs.borderTopColor)[3] >= 0.1;
  }
  function ownText(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }
  function hasOwnText(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return true;
    return false;
  }

  var CARD_TAGS = { DIV: 1, ARTICLE: 1, LI: 1, A: 1, SECTION: 1, ASIDE: 1, FIGURE: 1, FORM: 1, BLOCKQUOTE: 1, DETAILS: 1 };
  var BAND_TAGS = { DIV: 1, SECTION: 1, FOOTER: 1, HEADER: 1, MAIN: 1, ARTICLE: 1 };
  var PILL_TAGS = { SPAN: 1, DIV: 1, A: 1, LI: 1, BUTTON: 1, P: 1 };

  // ---- tagging ---------------------------------------------------------------
  function scan() {
    var vw = root.clientWidth, vh = window.innerHeight, sy = window.scrollY;
    var els = body.querySelectorAll('div,section,article,li,a,button,aside,figure,form,blockquote,details,span,p,img,footer,header,main');
    var todo = [];

    // read phase
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (seen.has(el) || el.__gpTagged) continue;
      if (el.closest('.gp-sky') || el.closest('svg')) { seen.add(el); continue; }
      var r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 14) continue;          // hidden for now: look again later
      seen.add(el);
      var cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      var tag = el.tagName, w = r.width, h = r.height;
      var inNav = !!el.closest('#hwnav');
      var item = { el: el, r: r, top: r.top + sy, cls: [] };

      if (tag === 'IMG') {
        var src = el.currentSrc || el.src || '';
        if (w >= 260 && h >= 150 && /\.(jpe?g|webp)(\?|$)/i.test(src) && !el.closest(SKIP_MOTION) && !inNav) {
          var pc = el.closest('.gp-card');
          var pr = pc && cardRects.get(pc);
          if (!(pr && w >= pr.width - 6)) { item.cls.push('gp-img'); item.fx = 'gp-fx-iris'; }
        }
        if (item.cls.length) todo.push(item);
        continue;
      }

      var bg = rgba(cs.backgroundColor);
      var radius = px(cs.borderTopLeftRadius);
      var bordered = fourBorders(cs);
      var fixed = cs.position === 'fixed' || cs.position === 'sticky';
      var roundish = radius >= Math.min(w, h) / 2 - 2;
      var txt = null;

      // buttons
      if ((tag === 'A' || tag === 'BUTTON' || el.getAttribute('role') === 'button') && h >= 26 && h <= 86 && w >= 64 && w <= 480 &&
          (bg[3] >= 0.6 || bordered) && cs.display !== 'inline') {
        txt = ownText(el);
        if (txt.length >= 2 && txt.length <= 48 && !el.querySelector('img,picture,video')) item.cls.push('gp-btn');
      }

      // pills / tags
      if (!item.cls.length && PILL_TAGS[tag] && h >= 18 && h <= 42 && w >= 34 && w <= 280 && radius >= 8 &&
          (bg[3] >= 0.5 || bordered) && el.children.length <= 3 && !inNav) {
        txt = txt === null ? ownText(el) : txt;
        if (txt.length >= 2 && txt.length <= 34) item.cls.push('gp-pill');
      }

      // cards
      if (!item.cls.length && CARD_TAGS[tag] && !inNav && !fixed && !roundish && w >= 150 && h >= 80 && w <= vw * 0.94) {
        var isCard = bordered ||
          (radius >= 6 && bg[3] >= 0.5) ||
          (cs.boxShadow !== 'none' && radius >= 4 && bg[3] >= 0.5);
        if (isCard) {
          // skip wrappers that merely repeat an enclosing card
          var p = el.parentElement, dup = false, depth = 0;
          while (p && depth < 4) {
            var prc = cardRects.get(p);
            if (prc && Math.abs(prc.width - w) < 14 && Math.abs(prc.height - h) < 14) { dup = true; break; }
            p = p.parentElement; depth++;
          }
          if (!dup) {
            cardRects.set(el, r);
            item.cls.push('gp-card');
            item.fx = 'gp-fx-lift';
            if (h < 640 && (tag === 'A' || cs.cursor === 'pointer' || el.querySelector('a[href]'))) {
              item.cls.push('gp-hot');
              // tilt only where nothing else owns the transform, and never inside moving strips
              if (cs.transform === 'none' && !el.style.transform && !el.closest(SKIP_MOTION) && !el.parentElement.closest('.gp-card')) {
                item.tilt = true;
                if (cs.backgroundImage === 'none') item.cls.push('gp-glare');
              }
            }
          }
        }
      }

      // full-width bands
      if (!item.cls.length && BAND_TAGS[tag] && !inNav && !fixed && w >= vw * 0.98 && h >= 180 && !el.closest('.hw-ann')) {
        var hasImg = /url\(/.test(cs.backgroundImage);
        if (bg[3] >= 0.9 || cs.backgroundImage !== 'none') {
          var par = el.parentElement, same = false;
          for (var d = 0; par && d < 3; d++, par = par.parentElement) {
            if (par.__gpBand && Math.abs(par.__gpBand - h) < 6) { same = true; break; }
          }
          if (!same) {
            el.__gpBand = h;
            el.__gpImg = hasImg;
            item.cls.push('gp-band');
            item.band = true;
            if (hasImg) checkLightImage(el, cs.backgroundImage);
          }
        }
      }

      // inline links in running text
      if (!item.cls.length && tag === 'A' && cs.display === 'inline' && el.getAttribute('href') && !inNav &&
          el.closest('p,li') && !el.closest('footer,nav,.hwf-shell,[class*="menu"],[class*="breadcrumb"]') && !el.querySelector('img,svg')) {
        item.cls.push('gp-prose-link');
      }

      if (!item.cls.length) continue;
      todo.push(item);
    }

    // display headings: gradient fill + curtain reveal
    var heads = body.querySelectorAll('h1,h2,h3,.elementor-heading-title');
    for (var k = 0; k < heads.length; k++) {
      var hd = heads[k];
      if (seen.has(hd) || hd.__gpTagged) continue;
      var hr = hd.getBoundingClientRect();
      if (hr.width < 24 || hr.height < 10) continue;
      seen.add(hd);
      if (hd.closest('#hwnav') || hd.closest('.gp-btn')) continue;
      var hcs = getComputedStyle(hd), fs = parseFloat(hcs.fontSize);
      if (fs < 26) continue;                                    // small label headings stay put
      var it2 = { el: hd, r: hr, top: hr.top + sy, cls: [], grad: gradTargets(hd) };
      if (hd.tagName !== 'H3' && !hd.closest(SKIP_MOTION) && !hd.closest('footer,[class*="hwf-"]')) it2.fx = 'gp-fx-wipe';
      todo.push(it2);
    }

    // write phase
    var siblingIndex = new Map();
    for (var j = 0; j < todo.length; j++) {
      var it = todo[j], e = it.el;
      e.__gpTagged = true;
      for (var c = 0; c < it.cls.length; c++) e.classList.add(it.cls[c]);
      if (it.band) bands.push(e);
      if (it.tilt) e.__gpTilt = true;
      if (it.grad) for (var g = 0; g < it.grad.length; g++) {
        sizeGrad(it.grad[g]);
        it.grad[g].classList.add('gp-grad');
        if (gradIO) gradIO.observe(it.grad[g]);
      }

      // the first headline in view gets a one-off curtain on load
      if (!heroDone && !reduce && e.tagName === 'H1' && it.r.top < vh * 0.8 && it.r.bottom > 0 && !e.matches(OWN_REVEAL)) {
        heroDone = true;
        var hcs2 = getComputedStyle(e);
        if (parseFloat(hcs2.opacity) >= 0.99 && hcs2.animationName === 'none') {
          e.classList.add('gp-hero-sweep');
          e.addEventListener('animationend', function done(ev) {
            if (ev.target !== this) return;
            this.classList.remove('gp-hero-sweep');
            this.removeEventListener('animationend', done);
          });
        }
        continue;
      }

      if (it.fx && !reduce && io && it.r.top > vh * 0.92 && !e.closest('.gp-wait') && !e.closest(SKIP_MOTION) && !e.matches(OWN_REVEAL)) {
        var ecs = getComputedStyle(e);
        if (parseFloat(ecs.opacity) >= 0.99 && ecs.animationName === 'none') {
          var parent = e.parentElement;
          var n = siblingIndex.get(parent) || 0;
          siblingIndex.set(parent, n + 1);
          e.style.setProperty('--gp-d', Math.min(n, 5) * 90 + 'ms');
          e.__gpFx = it.fx;
          e.classList.add('gp-wait');
          io.observe(e);
        }
      }
    }
    if (todo.length) { placeSkySoon(); liftImagesSoon(); }
  }
  var heroDone = false;

  // Light, low-saturation text in a heading (the heading itself and any light inline runs inside
  // it) takes the gradient; coloured accent words keep their own colour.
  function lightInk(el) {
    var c = rgba(getComputedStyle(el).color);
    return c[3] >= 0.9 && lum(c) > 0.55 && chroma(c) < 0.25;
  }
  function gradTargets(hd) {
    return [];   // no gradient headings in this variant: glitch headings instead
    var out = [];
    if (hd.closest('.gp-lightzone')) return out;
    if (hasOwnText(hd) && lightInk(hd)) out.push(hd);
    var kids = hd.querySelectorAll('span,strong,em,b,i,mark');
    for (var i = 0; i < kids.length && i < 16; i++) {
      var k = kids[i];
      if (!hasOwnText(k) || k.closest('a,svg')) continue;
      if (out.indexOf(hd) >= 0 && getComputedStyle(k).color === getComputedStyle(hd).color) continue;  // inherits the gradient already
      if (lightInk(k)) out.push(k);
    }
    for (var j = 0; j < out.length; j++) out[j].__gpHead = hd;
    return out;
  }
  // Every piece of one heading shares a single gradient laid across the whole heading, so the
  // colours run continuously from word to word and the shimmer sweeps them together.
  function sizeGrad(el) {
    var hd = el.__gpHead || el, hr = hd.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (!hr.width) return;
    el.style.setProperty('--gp-gw', Math.round(hr.width * 2) + 'px');
    el.style.setProperty('--gp-gx', Math.round(hr.left - r.left) + 'px');
    el.style.setProperty('--gp-gt', Math.round(hr.width) + 'px');
  }
  function sizeAllGrads() { doc.querySelectorAll('.gp-grad').forEach(sizeGrad); }
  // the shimmer only runs while a heading is on screen
  var gradIO = 'IntersectionObserver' in window && !reduce ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { en.target.classList.toggle('gp-live', en.isIntersecting); });
  }, { rootMargin: '60px' }) : null;

  // ---- reveal on scroll ---------------------------------------------------------
  function reveal(el) {
    if (!el.classList.contains('gp-wait')) return;
    el.classList.remove('gp-wait');
    el.classList.add('gp-in', el.__gpFx || 'gp-fx-lift');
    var done = function () {
      el.classList.remove('gp-in', 'gp-fx-wipe', 'gp-fx-lift', 'gp-fx-iris');
      el.style.removeProperty('--gp-d');
      el.removeEventListener('animationend', onEnd);
    };
    var onEnd = function (ev) { if (ev.target === el) done(); };
    el.addEventListener('animationend', onEnd);
    setTimeout(done, 2200);
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { io.unobserve(en.target); reveal(en.target); }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }) : null;

  // never leave anything hidden: reveal whatever is above the fold line or was skipped past
  function sweep() {
    var waiting = doc.querySelectorAll('.gp-wait');
    var limit = window.innerHeight;
    for (var i = 0; i < waiting.length; i++) {
      var r = waiting[i].getBoundingClientRect();
      if (r.top < limit || r.width === 0) { if (io) io.unobserve(waiting[i]); reveal(waiting[i]); }
    }
  }
  window.addEventListener('beforeprint', function () {
    doc.querySelectorAll('.gp-wait').forEach(function (el) { el.classList.remove('gp-wait'); });
  });

  // ---- 3D tilt cards ---------------------------------------------------------------
  var tiltCard = null, tiltRect = null, tiltX = 0, tiltY = 0, tiltFrame = 0;
  function endTilt() {
    if (!tiltCard) return;
    var c = tiltCard;
    tiltCard = null; tiltRect = null;
    c.classList.remove('gp-tilting');
    c.style.removeProperty('transform');
  }
  function paintTilt() {
    tiltFrame = 0;
    if (!tiltCard || !tiltRect) return;
    var r = tiltRect;
    var px2 = Math.min(1, Math.max(0, (tiltX - r.left) / r.width));
    var py2 = Math.min(1, Math.max(0, (tiltY - r.top) / r.height));
    var maxDeg = Math.max(3, Math.min(8, 11 - r.width / 110));     // big cards tilt less
    var rx = (0.5 - py2) * maxDeg * 1.6, ry = (px2 - 0.5) * maxDeg * 2;
    tiltCard.style.transform = 'perspective(1100px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) translateZ(0)';
    tiltCard.style.setProperty('--gp-mx', (px2 * 100).toFixed(1) + '%');
    tiltCard.style.setProperty('--gp-my', (py2 * 100).toFixed(1) + '%');
  }
  if (finePointer && !reduce) {   // 3D tilt toward the cursor, with a glare that follows it
    doc.addEventListener('pointermove', function (ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      // the nearest tiltable card (cards nested in a card ride along with their parent)
      var t = ev.target && ev.target.closest ? ev.target.closest('.gp-card.gp-hot') : null;
      while (t && !t.__gpTilt) t = t.parentElement ? t.parentElement.closest('.gp-card.gp-hot') : null;
      if (t !== tiltCard) {
        endTilt();
        if (t && !t.classList.contains('gp-wait') && !t.classList.contains('gp-in')) {
          tiltCard = t;
          tiltRect = t.getBoundingClientRect();         // measured flat, before any rotation
          t.classList.add('gp-tilting');
        }
      }
      if (!tiltCard) return;
      tiltX = ev.clientX; tiltY = ev.clientY;
      if (!tiltFrame) tiltFrame = requestAnimationFrame(paintTilt);
    }, { passive: true });
    doc.addEventListener('pointerleave', endTilt);
    window.addEventListener('blur', endTilt);
  }

  // ---- lpo sky ------------------------------------------------------------------------
  var VIOLET = 'rgba(142, 105, 84,.34)', AQUA = 'rgba(222, 196, 165,.22)', LILAC = 'rgba(201, 162, 126,.26)', DEEP = 'rgba(201, 185, 176,.30)';
  // per-band recipes: [colour, left %, top %, width vw, drift x vw, drift y vw, period s]
  var RECIPES = [
    [[VIOLET, -12, -30, 62, 9, 4, 24], [AQUA, 58, 10, 54, -8, -5, 28], [LILAC, 24, 55, 46, 6, -6, 21]],
    [[AQUA, -18, 20, 52, 8, -4, 26], [VIOLET, 62, -20, 58, -7, 5, 23]],
    [[DEEP, 40, -35, 64, -9, 5, 27], [AQUA, -10, 45, 44, 7, -5, 22]],
    [[LILAC, 64, 30, 50, -6, -4, 25], [VIOLET, -15, -10, 56, 8, 6, 29]],
  ];
  var sky = null, skyBands = [], skyIO = null, skyTimer = 0;

  function ensureSky(fixedMode) {
    if (!sky) {
      sky = doc.createElement('div');
      sky.className = 'gp-sky';
      sky.setAttribute('aria-hidden', 'true');
      body.appendChild(sky);
      if ('IntersectionObserver' in window) {
        skyIO = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) { en.target.classList.toggle('gp-off', !en.isIntersecting); });
        }, { rootMargin: '120px' });
      }
    }
    sky.classList.toggle('gp-sky-fixed', !!fixedMode);
  }
  function blobsInto(box, recipe, strength) {
    box.innerHTML = '';
    for (var i = 0; i < recipe.length; i++) {
      var b = recipe[i], s = doc.createElement('span');
      s.className = 'gp-blob';
      s.style.cssText = '--c:' + b[0] + ';left:' + b[1] + '%;top:' + b[2] + '%;--w:' + b[3] + 'vw;--dx:' + b[4] + 'vw;--dy:' + b[5] +
        'vw;--t:' + b[6] + 's;--dl:' + (-i * 5) + 's;--o:' + strength;
      box.appendChild(s);
    }
  }
  function placeSkySoon() { clearTimeout(skyTimer); skyTimer = setTimeout(placeSky, 240); }

  function placeSky() {
    return;   // no aurora sky in this variant: laser scan + grid instead
    detectScroller();
    if (bodyScroller) {                      // the sky cannot follow an inner scroller: pin one to the viewport
      ensureSky(true);
      if (!sky.__fixedDone) {
        sky.innerHTML = ''; skyBands = [];
        var box = doc.createElement('div');
        box.className = 'gp-sky-band';
        box.style.cssText = 'top:0;height:100%';
        blobsInto(box, RECIPES[0], 0.7);
        sky.appendChild(box);
        sky.__fixedDone = true;
      }
      return;
    }
    ensureSky(false);
    var sy = window.scrollY, picks = [], lastBottom = -1e9;
    for (var i = 0; i < bands.length; i++) {
      var b = bands[i];
      if (!b.isConnected) continue;
      var r = b.getBoundingClientRect();
      if (r.width === 0 || r.height < 200) continue;
      var top = Math.round(r.top + sy), isHero = top < 400;
      if (b.__gpImg && !isHero) continue;             // photographic bands keep their image as is
      if (b.querySelector('video,canvas')) continue;   // bands with their own lit artwork need no extra glow
      if (top < lastBottom + 260 && !isHero) continue;  // leave breathing room between lpos
      picks.push({ top: top, h: Math.round(Math.min(r.height, 1600)), hero: isHero });
      lastBottom = top + Math.min(r.height, 1600);
      if (picks.length >= 9) break;
    }
    for (var n = 0; n < picks.length; n++) {
      var pk = picks[n], box2 = skyBands[n];
      if (!box2) {
        box2 = doc.createElement('div');
        box2.className = 'gp-sky-band gp-off';
        sky.appendChild(box2);
        skyBands.push(box2);
        if (skyIO) skyIO.observe(box2); else box2.classList.remove('gp-off');
      }
      var key = (pk.hero ? 'h' : 'b') + (n % RECIPES.length);
      // heroes often carry their own lit artwork, so their lpo is the gentlest
      if (box2.__key !== key) { blobsInto(box2, pk.hero ? RECIPES[0] : RECIPES[(n % (RECIPES.length - 1)) + 1], pk.hero ? 0.42 : 0.8); box2.__key = key; }
      box2.style.top = pk.top + 'px';
      box2.style.height = pk.h + 'px';
      box2.style.display = '';
    }
    for (var x = picks.length; x < skyBands.length; x++) skyBands[x].style.display = 'none';
  }

  // ---- light photography -----------------------------------------------------------------
  // A band painted with a light photo / illustration keeps dark ink on top of it: its zone
  // (the band, or the section it is the backdrop layer of) resets the surface variables.
  function checkLightImage(band, bgi) {
    var m = /url\(["']?([^"')]+)["']?\)/.exec(bgi || '');
    if (!m || !pctx) return;
    var im = new Image();
    im.onload = function () {
      try {
        pctx.clearRect(0, 0, 40, 40);
        pctx.drawImage(im, 0, 0, 40, 40);
        var d = pctx.getImageData(0, 0, 40, 40).data, l = 0, n = 0;
        for (var i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; l += lum([d[i], d[i + 1], d[i + 2]]); n++; }
        if (!n || l / n < 0.6) return;
      } catch (e) { return; }
      var bcs = getComputedStyle(band);
      var zone = (bcs.position === 'absolute' || bcs.position === 'fixed') && !ownText(band) ? band.parentElement : band;
      if (!zone || zone.classList.contains('gp-lightzone')) return;
      zone.classList.add('gp-lightzone');
      zone.querySelectorAll('.gp-grad').forEach(function (g) { g.classList.remove('gp-grad', 'gp-live'); g.__gpHead = null; });
      zone.querySelectorAll('.gp-inv').forEach(function (g) { g.classList.remove('gp-inv'); });
    };
    im.src = m[1];
  }

  // ---- dark logos on transparent backgrounds ---------------------------------------------
  var lifted = new WeakSet(), liftTimer = 0;
  var probe = doc.createElement('canvas');
  probe.width = probe.height = 40;
  var pctx = null;
  try { pctx = probe.getContext('2d', { willReadFrequently: true }); } catch (e) { pctx = null; }

  function liftImagesSoon() { clearTimeout(liftTimer); liftTimer = setTimeout(liftImages, 300); }
  function liftImages() {
    var imgs = body.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      if (lifted.has(im)) continue;
      if (!im.complete || !im.naturalWidth) {
        if (!im.__gpWait) { im.__gpWait = true; im.addEventListener('load', liftImagesSoon, { once: true }); }
        continue;
      }
      var src = im.currentSrc || im.src || '';
      if (!/\.(png|svg|gif|webp)(\?|#|$)/i.test(src)) { lifted.add(im); continue; }
      var r = im.getBoundingClientRect();
      if (r.width < 14 || r.height < 10) continue;        // not laid out yet: look again later
      lifted.add(im);
      var f = getComputedStyle(im).filter;
      if (f && f !== 'none') {
        if (/brightness\(0\)/.test(f) && !/invert/.test(f)) im.classList.add('gp-inv-force');   // forced-black logos
        continue;
      }
      if (pctx && !im.closest('.gp-lightzone') && isDarkInk(im)) im.classList.add('gp-inv');
    }
  }
  function isDarkInk(im) {
    try {
      pctx.clearRect(0, 0, 40, 40);
      pctx.drawImage(im, 0, 0, 40, 40);
      var d = pctx.getImageData(0, 0, 40, 40).data, clear = 0, ink = 0, l = 0;
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 24) { clear++; continue; }
        if (d[i + 3] < 160) continue;
        ink++;
        l += lum([d[i], d[i + 1], d[i + 2]]);
      }
      var total = d.length / 4;
      return clear / total > 0.18 && ink > 12 && l / ink < 0.12;
    } catch (e) { return false; }   // cross-origin or undecodable: leave as is
  }

  // ---- scroll: progress line ------------------------------------------------------------
  var bar = doc.createElement('div');
  bar.className = 'gp-progress';
  bar.setAttribute('aria-hidden', 'true');
  body.appendChild(bar);

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var sy = scrollTop(), vh = window.innerHeight;
      var max = bodyScroller ? body.scrollHeight - body.clientHeight : root.scrollHeight - vh;
      bar.style.setProperty('--gp-progress', max > 0 ? Math.min(1, sy / max).toFixed(4) : 0);
    });
  }
  // anything scrolled past before its observer fired (fast jumps, anchor links) is shown at once
  var sweepAt = 0;
  doc.addEventListener('scroll', function () {
    onScroll();
    if (tiltCard) endTilt();
    var now = Date.now();
    if (now - sweepAt > 140) { sweepAt = now; sweep(); }
  }, { passive: true, capture: true });
  doc.addEventListener('scrollend', sweep, { passive: true, capture: true });

  // ---- lifecycle ------------------------------------------------------------------------
  var scanTimer = 0;
  function scanSoon(ms) { clearTimeout(scanTimer); scanTimer = setTimeout(function () { scan(); sweep(); }, typeof ms === 'number' ? ms : 160); }

  detectScroller();
  scan();
  onScroll();
  // Page scripts may inject their own styles after this first pass (DOMContentLoaded / load),
  // so untagged elements are looked at again once the page has settled.
  function rescan() { seen = new WeakSet(); scanSoon(60); }
  doc.addEventListener('DOMContentLoaded', rescan);
  window.addEventListener('load', function () { rescan(); liftImagesSoon(); setTimeout(sweep, 2500); });
  setTimeout(rescan, 1600);

  // content revealed by interaction (menus, tabs, accordions, filters) gets tagged too
  ['click', 'keyup', 'change'].forEach(function (t) {
    doc.addEventListener(t, function () { scanSoon(140); setTimeout(scanSoon, 650); }, { passive: true });
  });
  var nav = doc.getElementById('hwnav');
  if (nav) nav.addEventListener('pointerenter', function () { scanSoon(200); liftImagesSoon(); }, true);

  if ('MutationObserver' in window) {
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.target === sky || (m.target.closest && m.target.closest('.gp-sky'))) continue;
        if (m.addedNodes && m.addedNodes.length) { scanSoon(300); liftImagesSoon(); return; }
      }
    }).observe(body, { childList: true, subtree: true });
  }

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { endTilt(); scan(); sweep(); placeSky(); sizeAllGrads(); }, 250);
  });
  if ('ResizeObserver' in window) {
    var lastH = 0;
    new ResizeObserver(function () {
      var h = root.scrollHeight;
      if (Math.abs(h - lastH) > 40) { lastH = h; placeSkySoon(); }
    }).observe(body);
  }



  // ---- Luxe layer: cursor spotlight, trailing champagne ring, sparkle stars on click, card sheen ----
  var lux = doc.createElement('div');
  lux.className = 'gp-lux';
  lux.setAttribute('aria-hidden', 'true');
  body.appendChild(lux);

  doc.addEventListener('pointerover', function (ev) {
    var c = ev.target && ev.target.closest ? ev.target.closest('.gp-card.gp-hot') : null;
    if (!c || c.__gpSheen) return;
    c.__gpSheen = true;
    if (getComputedStyle(c).backgroundImage === 'none') c.classList.add('gp-sheen');   // only cards without their own artwork
  }, { passive: true });

  if (finePointer && !reduce) {
    var spot = doc.createElement('div'); spot.className = 'gp-spot';
    var ring = doc.createElement('div'); ring.className = 'gp-ring';
    lux.appendChild(spot); lux.appendChild(ring);
    var tx = innerWidth / 2, ty = innerHeight / 2, rx = tx, ry = ty, sx = tx, sy = ty, raf = 0;
    var follow = function () {
      rx += (tx - rx) * 0.22; ry += (ty - ry) * 0.22;
      sx += (tx - sx) * 0.08; sy += (ty - sy) * 0.08;
      ring.style.translate = rx.toFixed(1) + 'px ' + ry.toFixed(1) + 'px';
      spot.style.translate = sx.toFixed(1) + 'px ' + sy.toFixed(1) + 'px';
      raf = Math.abs(tx - sx) + Math.abs(ty - sy) > 0.5 ? requestAnimationFrame(follow) : 0;
    };
    doc.addEventListener('pointermove', function (ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      tx = ev.clientX; ty = ev.clientY;
      spot.classList.add('gp-on'); ring.classList.add('gp-on');
      ring.classList.toggle('gp-over', !!(ev.target && ev.target.closest && ev.target.closest('a,button,[role="button"],input,select,textarea,label,summary')));
      if (!raf) raf = requestAnimationFrame(follow);
    }, { passive: true });
    doc.addEventListener('pointerleave', function () { spot.classList.remove('gp-on'); ring.classList.remove('gp-on'); });
  }
  if (!reduce) doc.addEventListener('pointerdown', function (ev) {
    for (var k = 0; k < 7; k++) {
      var s = doc.createElement('i');
      var a = (k / 7) * Math.PI * 2 + Math.random() * 0.4, r = 26 + Math.random() * 34;
      s.className = 'gp-star';
      s.style.left = ev.clientX + 'px';
      s.style.top = ev.clientY + 'px';
      s.style.setProperty('--dx', (Math.cos(a) * r).toFixed(0) + 'px');
      s.style.setProperty('--dy', (Math.sin(a) * r).toFixed(0) + 'px');
      s.style.width = s.style.height = (8 + Math.random() * 8).toFixed(0) + 'px';
      s.addEventListener('animationend', function () { this.remove(); }, { once: true });
      lux.appendChild(s);
    }
  }, { passive: true });
  // ---- Night / day mode: a fixed toggle button. Day mode flips the whole dark skin with one
  // root filter (styles/lpo.css, html.gp-day); photos and videos are flipped back so they keep
  // their real colours. The choice is remembered in localStorage. -----------------------------
  (function themeToggle() {
    var KEY = 'gp-theme';
    var SUN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/></svg>';
    var MOON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>';
    var btns = [];
    function make(cls) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'gp-theme-toggle ' + cls;
      b.__gpTagged = true;                       // the skin's own control: never restyled by scan()
      b.addEventListener('click', flip);
      btns.push(b);
      return b;
    }
    function flip() {
      var day = !root.classList.contains('gp-day');
      apply(day);
      try { localStorage.setItem(KEY, day ? 'day' : 'night'); } catch (e) { /* private mode: not remembered */ }
    }

    // photos painted as CSS backgrounds are flipped back too (found lazily, only in day mode)
    var keepTimer = 0;
    function keepPhotos() {
      if (!root.classList.contains('gp-day')) return;
      var els = body.querySelectorAll('div,section,article,a,li,figure,header,span');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.__gpKeepSeen) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 80 || r.height < 60) continue;        // not laid out yet: look again later
        el.__gpKeepSeen = true;
        if (el.closest('.hwh-hero-mesh')) continue;          // abstract hero artwork follows the theme
        if (/url\(["']?[^"')]+\.(jpe?g|png|webp|avif)/i.test(getComputedStyle(el).backgroundImage)) el.classList.add('gp-keep');
      }
    }
    function keepSoon() { clearTimeout(keepTimer); keepTimer = setTimeout(keepPhotos, 200); }

    function apply(day) {
      root.classList.toggle('gp-day', day);
      btns.forEach(function (btn) {
        btn.innerHTML = day ? MOON : SUN;
        btn.setAttribute('aria-label', day ? 'Switch to night mode' : 'Switch to day mode');
        btn.title = day ? 'Night mode' : 'Day mode';
        btn.setAttribute('aria-pressed', day ? 'true' : 'false');
      });
      if (day) keepSoon();
    }
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) { saved = null; }
    body.appendChild(make('gp-theme-float'));
    // the same control in the header: beside "Careers" on desktop, beside the menu button on mobile
    var hdr = doc.getElementById('hwnav') || doc;
    var ghost = hdr.querySelector('a.hw-btn--ghost'), burger = hdr.querySelector('.hw-burger');
    var navBtn = null, mobBtn = null;
    if (ghost && ghost.parentNode) { navBtn = make('gp-theme-nav'); ghost.parentNode.insertBefore(navBtn, ghost); }
    if (burger && burger.parentNode) { mobBtn = make('gp-theme-nav gp-theme-mob'); burger.parentNode.insertBefore(mobBtn, burger); }
    function fitNav() {
      if (mobBtn) mobBtn.style.display = getComputedStyle(burger).display === 'none' ? 'none' : '';
    }
    fitNav();
    window.addEventListener('resize', fitNav);
    apply(saved === 'day');
    window.addEventListener('load', keepSoon);
    doc.addEventListener('scroll', keepSoon, { passive: true, capture: true });
  })();

  // ---- Hero: a flowing particle infinity loop (canvas inside the hero's absolutely positioned
  // background layer, aria-hidden, non-interactive; no box changes size or place) ------------
  (function infinity() {
    var mesh = doc.querySelector('.hwh-hero-mesh');
    if (!mesh) return;
    var hero = mesh.closest('.hwh-hero') || mesh.parentElement;
    var cv = doc.createElement('canvas');
    cv.className = 'gp-infinity';
    cv.setAttribute('aria-hidden', 'true');
    // a sibling of the background layer (z 0), under the hero text (z 2): the site's own script
    // inserts the hero video into the background layer, so the canvas stays out of it
    mesh.parentNode.insertBefore(cv, mesh.nextSibling);
    var ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;

    var small = innerWidth < 768;
    var N = small ? 1100 : 2800;
    var COLORS = ['#2f7bff', '#3d9bff', '#5fd4ff', '#9fe8ff', '#4f6dff', '#7d5cff', '#b9f3ff'];
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var W = 0, H = 0, A = 0, CX = 0, CY = 0;
    var mx = -9999, my = -9999, tilt = 0, tiltT = 0;
    var P = [];

    var size = function () {
      var r = mesh.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      A = Math.min(W * (small ? 0.46 : 0.36), H * 0.62);   // half-width of the loop
      CX = W / 2; CY = H * (small ? 0.46 : 0.5);
    };

    for (var i = 0; i < N; i++) {
      P.push({
        t: Math.random() * Math.PI * 2,
        v: 0.0016 + Math.random() * 0.0026,
        off: (Math.random() + Math.random() + Math.random() - 1.5) / 1.5,   // -1..1, centre-weighted
        dust: Math.random(),
        ang: Math.random() * Math.PI * 2,
        r: Math.random() < 0.08 ? 1.6 + Math.random() * 1.4 : 0.5 + Math.random() * 0.9,
        ci: (Math.random() * COLORS.length) | 0,
        px: null, py: null
      });
    }
    // Drawing is batched: particles are grouped by colour x alpha step x line width, and each
    // group is one path, so a frame is ~100 draw calls instead of one (plus a style change) per
    // particle.
    var AB = 5;                                           // alpha steps
    var KEYS = COLORS.length * AB;
    var strandsThin = new Array(KEYS), strandsWide = new Array(KEYS), dust = new Array(KEYS);
    var ALPHAS = []; for (var ab = 0; ab < AB; ab++) ALPHAS.push(0.45 + (ab / (AB - 1)) * 0.55);

    // lemniscate of Bernoulli: right loop for cos t > 0, left loop for cos t < 0
    var at = function (t) {
      var s = Math.sin(t), c = Math.cos(t), d = 1 + s * s;
      return [c / d, (s * c) / d];
    };

    var frame = function (now) {
      tilt += (tiltT - tilt) * 0.05;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (var k = 0; k < KEYS; k++) { strandsThin[k] = strandsWide[k] = dust[k] = null; }
      var dr = now * 0.0002;
      for (var i = 0; i < P.length; i++) {
        var p = P[i];
        p.t += p.v;
        var q = at(p.t), q2 = at(p.t + 0.01);
        var nx = -(q2[1] - q[1]), ny = q2[0] - q[0], nl = Math.hypot(nx, ny) || 1;
        nx /= nl; ny /= nl;
        // the left loop dissolves into dust, the right loop stays as tight glowing strands
        var left = (1 - Math.cos(p.t)) / 2;                   // 0 at the right tip, 1 at the left tip
        // strands: on the right loop each particle rides one of several parallel bands
        var band = Math.round(p.off * 4) / 4;
        var o = band * (1 - left) + p.off * left;
        var spread = 0.03 + Math.pow(left, 2.2) * 0.15;
        var drift = Math.pow(left, 3) * p.dust * 0.34;
        var x = q[0] + nx * o * spread, y = q[1] + ny * o * spread;
        if (drift > 0.0005) { x += Math.cos(p.ang + dr) * drift; y += Math.sin(p.ang + dr) * drift * 0.8; }
        x = CX + x * A * (1 + tilt * 0.06);
        y = CY + y * A * 1.25 + (x - CX) * tilt * 0.02;
        // the pointer pushes particles away
        var dx = x - mx, dy = y - my, dd = dx * dx + dy * dy;
        if (dd < 16000) { var f = (16000 - dd) / 16000 * 26 / Math.sqrt(dd + 1); x += dx * f; y += dy * f; }
        var key = p.ci * AB + Math.round((1 - left) * (AB - 1));
        if (p.px !== null && left < 0.55 && Math.abs(x - p.px) < 40) {                 // strands
          var set = p.r > 1.5 ? strandsWide : strandsThin;
          var sp = set[key] || (set[key] = new Path2D());
          sp.moveTo(p.px, p.py); sp.lineTo(x, y);
        } else {                                                                     // dust
          var dp = dust[key] || (dust[key] = new Path2D());
          dp.moveTo(x + p.r, y); dp.arc(x, y, p.r, 0, 6.2832);
        }
        p.px = x; p.py = y;
      }
      for (k = 0; k < KEYS; k++) {
        if (!strandsThin[k] && !strandsWide[k] && !dust[k]) continue;
        ctx.globalAlpha = ALPHAS[k % AB];
        ctx.strokeStyle = ctx.fillStyle = COLORS[(k / AB) | 0];
        if (strandsThin[k]) { ctx.lineWidth = 1.2; ctx.stroke(strandsThin[k]); }
        if (strandsWide[k]) { ctx.lineWidth = 2.6; ctx.stroke(strandsWide[k]); }
        if (dust[k]) ctx.fill(dust[k]);
      }
      // a soft glow where the loops cross
      ctx.globalAlpha = 0.5 + Math.sin(now * 0.002) * 0.15;
      var g = ctx.createRadialGradient(CX, CY, 0, CX, CY, A * 0.22);
      g.addColorStop(0, 'rgba(200, 246, 255, .8)'); g.addColorStop(1, 'rgba(47, 123, 255, 0)');
      ctx.fillStyle = g; ctx.fillRect(CX - A * 0.22, CY - A * 0.22, A * 0.44, A * 0.44);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };

    var running = false, raf = 0, visible = true;
    var loop = function (now) { frame(now); raf = requestAnimationFrame(loop); };
    // held while the intro preloader covers the page (base.html), so the video gets the frames
    var held = root.classList.contains('gp-pl-on');
    var start = function () { if (!running && !held && visible && !doc.hidden) { running = true; raf = requestAnimationFrame(loop); } };
    window.addEventListener('gp-intro-reveal', function () { held = false; start(); });
    var stop = function () { running = false; cancelAnimationFrame(raf); };

    size();
    if (reduce) { for (var k = 0; k < 3; k++) frame(0); return; }   // a still frame for reduced motion
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); else stop(); }).observe(mesh);
    }
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) stop(); else start(); });
    window.addEventListener('resize', function () { size(); for (var i = 0; i < P.length; i++) P[i].px = null; });
    var cvRect = null;   // cached: no forced layout on every pointer move
    var dropRect = function () { cvRect = null; };
    window.addEventListener('scroll', dropRect, { passive: true, capture: true });
    window.addEventListener('resize', dropRect);
    hero.addEventListener('pointermove', function (ev) {
      var r = cvRect || (cvRect = cv.getBoundingClientRect());
      mx = ev.clientX - r.left; my = ev.clientY - r.top;
      tiltT = (ev.clientX / innerWidth - 0.5) * 2;
    }, { passive: true });
    hero.addEventListener('pointerleave', function () { mx = my = -9999; tiltT = 0; });
    start();
  })();
  // ---- Site-wide hover motion: magnetic buttons, image zoom inside cropped frames ----------
  if (finePointer && !reduce) {
    var MAG = '.gp-btn, #hwnav .hw-btn, .elementor-button, .hs-button, input[type="submit"], button[type="submit"]';
    var magEl = null;
    var magOff = function () { if (magEl) { magEl.style.translate = ''; magEl.classList.remove('gp-mag'); magEl = null; } };
    doc.addEventListener('pointermove', function (ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      var b = ev.target && ev.target.closest ? ev.target.closest(MAG) : null;
      if (b !== magEl) { magOff(); if (b) { magEl = b; b.classList.add('gp-mag'); } }
      if (!magEl) return;
      var r = magEl.getBoundingClientRect();
      var dx = (ev.clientX - (r.left + r.width / 2)) / (r.width / 2);
      var dy = (ev.clientY - (r.top + r.height / 2)) / (r.height / 2);
      magEl.style.translate = (dx * 6).toFixed(1) + 'px ' + (dy * 4 - 2).toFixed(1) + 'px';   // pulled toward the cursor
    }, { passive: true });
    doc.addEventListener('pointerleave', magOff);
    window.addEventListener('blur', magOff);
    window.addEventListener('scroll', magOff, { passive: true });

    // photos in a cropping frame zoom gently on hover (the frame clips them, so nothing moves)
    doc.addEventListener('pointerover', function (ev) {
      var img = ev.target && ev.target.tagName === 'IMG' ? ev.target : null;
      if (!img || img.__gpZoom !== undefined) return;
      var f = img.parentElement, ok = false;
      for (var k = 0; f && k < 3; k++, f = f.parentElement) {
        var cs = getComputedStyle(f);
        if (cs.overflow === 'hidden' || cs.overflow === 'clip' || cs.overflowX === 'hidden') {
          var fr = f.getBoundingClientRect(), ir = img.getBoundingClientRect();
          ok = ir.width >= fr.width - 2 && ir.height >= fr.height - 2 && ir.width > 120;   // image fills its frame
          break;
        }
      }
      img.__gpZoom = ok;
      if (ok) img.classList.add('gp-zoom');
    }, { passive: true });
  }
  // ---- "Why" section: the infinity artwork becomes a looping video. The original image stays in
  // place (transparent) and keeps the box exactly as it was; the video covers it. ---------------
  (function whyVideo() {
    var media = doc.querySelector('#hwh-sec-why .hwh-pos-media');
    var img = media && media.querySelector('img');
    if (!img) return;
    var v = doc.createElement('video');
    v.className = 'gp-why-vid';
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.tabIndex = -1; v.disablePictureInPicture = true; v.preload = 'metadata';
    v.src = '/assets/glocal/why-infinity.mp4';
    // black backdrop -> transparency: alpha follows the pixel's brightness, colour is kept
    var fx = doc.createElement('div');
    fx.className = 'gp-why-fx';
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" focusable="false"><filter id="gp-why-key" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="1.1 0 0 0 0  0 1.1 0 0 0  0 0 1.1 0 0  1.5 1.5 1.5 0 -0.14"/></filter></svg>';
    media.appendChild(fx);
    var ready = function () { media.classList.add('gp-has-vid'); };
    v.addEventListener('loadeddata', ready, { once: true });
    v.addEventListener('error', function () { media.classList.remove('gp-has-vid'); if (v.parentNode) v.parentNode.removeChild(v); }, { once: true });
    media.appendChild(v);
    if (reduce) { v.preload = 'auto'; return; }                 // a still first frame for reduced motion
    var play = function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { v.preload = 'auto'; play(); } else v.pause();
      }, { rootMargin: '200px' }).observe(media);
    } else { v.preload = 'auto'; play(); }
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) v.pause(); });
  })();
})();
