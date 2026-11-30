(function(){
  if(window.__hwhHomeBooted) return;
  function boot(){
    if(window.__hwhHomeBooted) return;
    var root = document.getElementById('hwh');
    if(!root) return;
    window.__hwhHomeBooted = true;
    try {
      var root = document.getElementById('hwh');
      if(!root || root.dataset.hwhInit) return;
      root.dataset.hwhInit = '1';

      var props = window.HWH_CONFIG || {};
      var useSpot = props.spotlight !== false;
      var useNet = props.heroNetwork !== false;
      var subtle = props.motionLevel === 'subtle';
      var mqReduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
      var reduced = (mqReduce && mqReduce.matches) || subtle;
      var canHover = !window.matchMedia || window.matchMedia('(hover:hover) and (pointer:fine)').matches;
      var narrow = Math.min(window.innerWidth, window.screen ? window.screen.width : 9999) <= 760;
      var conn = navigator.connection || {};
      var thrifty = conn.saveData === true || /^(slow-2g|2g|3g)$/.test(conn.effectiveType || '');
      var raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : function(f){ return setTimeout(f, 16); };

      /* ---------- hero background video ----------
         Skipped on phones, metered connections and reduced-motion: the mesh
         gradient underneath is a complete background on its own. */
      var mesh = root.querySelector('.hwh-hero-mesh');
      if(mesh && !reduced && !narrow && !thrifty){
        var vid = document.createElement('video');
        vid.className = 'hwh-hero-vid';
        vid.autoplay = true; vid.muted = true; vid.defaultMuted = true; vid.loop = true;
        vid.playsInline = true; vid.preload = 'auto'; vid.tabIndex = -1;
        vid.setAttribute('muted',''); vid.setAttribute('playsinline',''); vid.setAttribute('aria-hidden','true');
        vid.disablePictureInPicture = true;
        ['/assets/wp-content/uploads/2026/02/0209.webm'].forEach(function(u){
          var src = document.createElement('source'); src.src = u; src.type = 'video/webm'; vid.appendChild(src);
        });
        var play = function(){ var p = vid.play(); if(p && p.catch) p.catch(function(){}); };
        var drop = function(){ if(vid.parentNode) vid.parentNode.removeChild(vid); mesh.classList.remove('has-video'); };
        vid.addEventListener('error', drop, {once:true});
        vid.addEventListener('loadeddata', function(){ mesh.classList.add('has-video'); play(); }, {once:true});
        vid.addEventListener('stalled', function(){ setTimeout(function(){ if(vid.readyState < 2) drop(); }, 6000); }, {once:true});
        document.addEventListener('visibilitychange', function(){ if(!document.hidden && vid.paused) play(); });
        mesh.insertBefore(vid, mesh.querySelector('.hwh-hero-veil'));
      }

      /* partner logo that fails to load falls back to its typeset wordmark */
      root.querySelectorAll('.hwh-pl img').forEach(function(img){
        var swap = function(){
          var t = document.createElement('span');
          t.className = 'hwh-pl-text';
          t.textContent = img.getAttribute('alt') || '';
          if(img.parentNode) img.parentNode.replaceChild(t, img);
        };
        if(img.complete && img.naturalWidth === 0) swap();
        else img.addEventListener('error', swap, {once:true});
      });

      /* ---------- seamless logo marquee ----------
         The duplicate half is decorative: hidden from assistive tech and removed
         from the tab order so the same 25 logos are not announced twice. */
      var track = root.querySelector('#hwh-trust-track');
      if(track && !track.dataset.hwhCloned){
        track.dataset.hwhCloned = '1';
        var originals = Array.prototype.slice.call(track.children);
        var ghost = document.createDocumentFragment();
        originals.forEach(function(n){
          var c = n.cloneNode(true);
          c.setAttribute('aria-hidden','true');
          if(c.tagName === 'A') c.setAttribute('tabindex','-1');
          c.querySelectorAll('a,[tabindex]').forEach(function(k){ k.setAttribute('tabindex','-1'); });
          c.removeAttribute('data-tip');
          ghost.appendChild(c);
        });
        track.appendChild(ghost);

        /* Two drive modes for one strip.

           Pointer devices keep the CSS transform: cheap, compositor-only, and
           hover pauses it. Touch devices — and anyone with reduced motion — get
           a scroll-driven strip instead, because a transform cannot be grabbed:
           with the animation off, a phone would show two logos and hide the
           other twenty-three with no way to reach them. */
        var marquee = track.parentNode;
        var swipe = reduced || !window.matchMedia('(hover:hover)').matches;

        if(swipe){
          marquee.classList.add('is-swipe');
          track.classList.add('is-swipe');

          var half = 0, auto = null, held = false, idle = null;
          var measure = function(){
            half = track.scrollWidth / 2;
            /* park one pixel in, so the backward wrap below can tell "the user
               dragged past the start" from "the strip just loaded" */
            if(half > 2 && marquee.scrollLeft < 1) marquee.scrollLeft = 1;
          };
          measure();
          if(window.ResizeObserver) new ResizeObserver(measure).observe(track);

          /* keep the loop seamless: the second half is a copy, so crossing it
             rewinds by exactly one copy and nothing visibly jumps */
          var wrap = function(){
            if(half < 2) return;
            if(marquee.scrollLeft >= half) marquee.scrollLeft -= half;
            else if(marquee.scrollLeft <= 0) marquee.scrollLeft += half;
          };
          marquee.addEventListener('scroll', wrap, {passive:true});

          if(!reduced){
            var last = 0;
            var step = function(now){
              auto = requestAnimationFrame(step);
              if(held) { last = now; return; }
              if(!last) last = now;
              var dt = Math.min(now - last, 64);
              last = now;
              marquee.scrollLeft += dt * 0.055;   /* ~55px/s, matched to the CSS rate */
              wrap();
            };
            var run = function(){ if(!auto){ last = 0; auto = requestAnimationFrame(step); } };
            var halt = function(){ if(auto){ cancelAnimationFrame(auto); auto = null; } };

            /* a finger on the strip takes over; the drift resumes once it settles */
            var hold = function(){ held = true; clearTimeout(idle); };
            var release = function(){ if(!held) return; clearTimeout(idle); idle = setTimeout(function(){ held = false; }, 1400); };
            marquee.addEventListener('touchstart', hold, {passive:true});
            marquee.addEventListener('pointerdown', hold, {passive:true});
            marquee.addEventListener('touchend', release, {passive:true});
            marquee.addEventListener('touchcancel', release, {passive:true});
            marquee.addEventListener('pointerup', release, {passive:true});
            marquee.addEventListener('scroll', release, {passive:true});

            if('IntersectionObserver' in window){
              var live = false, onScreen = false;
              new IntersectionObserver(function(en){
                en.forEach(function(x){
                  onScreen = x.isIntersecting;
                  if(onScreen){ live = true; run(); } else if(live){ halt(); }
                });
              }, {threshold:0}).observe(marquee);
              document.addEventListener('visibilitychange', function(){
                if(document.hidden) halt(); else if(onScreen) run();
              });
            } else {
              run();
              document.addEventListener('visibilitychange', function(){ document.hidden ? halt() : run(); });
            }
          }
        } else {
          /* one rate on every screen: the strip is far wider at 2560px than at
             1024px, so a fixed duration would crawl on one and race on the other */
          var pace = function(){
            var w = track.scrollWidth / 2;
            if(w > 10) track.style.animationDuration = Math.round(w / 100) + 's';
          };
          pace();
          if(window.ResizeObserver) new ResizeObserver(pace).observe(track);

          /* a marquee scrolled past is still compositing — pause it off-screen.
             Only ever pause after the observer has proven it reports intersections,
             for the same reason the reveals wait: a frame that never reports would
             otherwise leave the strip frozen. */
          if('IntersectionObserver' in window){
            var seen = false;
            new IntersectionObserver(function(en){
              en.forEach(function(x){
                if(x.isIntersecting){ seen = true; track.style.animationPlayState = ''; }
                else if(seen){ track.style.animationPlayState = 'paused'; }
              });
            }, {threshold:0}).observe(track);
          }
        }
      }

      /* ---------- scroll reveal ----------
         The hidden state is set by JS, and only after the observer has proven it
         runs. No JS, a stalled observer or a re-render can never blank a section. */
      var reveals = Array.prototype.slice.call(root.querySelectorAll('.reveal'));
      function show(el){ el.style.opacity = ''; el.style.transform = ''; el.classList.add('hwh-in'); }
      if('IntersectionObserver' in window && !reduced){
        var armed = false;
        var io = new IntersectionObserver(function(entries){
          var sees = false, k;
          for(k=0;k<entries.length;k++){ if(entries[k].isIntersecting){ sees = true; break; } }
          /* Arm only once the observer has reported a real intersection. In a
             backgrounded or zero-size frame it reports nothing, and hiding on
             that signal is what blanks a page. Seeing something proves it works. */
          if(!armed && sees){
            armed = true;
            var vh = window.innerHeight || document.documentElement.clientHeight;
            reveals.forEach(function(el){
              if(el.classList.contains('hwh-in')) return;
              if(el.getBoundingClientRect().top > vh * 0.92){ el.style.opacity = '0'; el.style.transform = 'translateY(26px)'; }
            });
          }
          entries.forEach(function(e){ if(e.isIntersecting){ show(e.target); io.unobserve(e.target); } });
        }, {threshold:0.12, rootMargin:'0px 0px -8% 0px'});
        reveals.forEach(function(el){ io.observe(el); });
      } else { reveals.forEach(show); }

      /* cursor spotlight on cards */
      if(useSpot && canHover){
        var spotEl = null, spotX = 0, spotY = 0, spotQueued = false;
        root.addEventListener('pointermove', function(e){
          if(e.pointerType && e.pointerType !== 'mouse') return;
          var el = e.target && e.target.closest ? e.target.closest('.hwh-spot') : null;
          if(!el) return;
          spotEl = el; spotX = e.clientX; spotY = e.clientY;
          if(spotQueued) return;
          spotQueued = true;
          raf(function(){
            spotQueued = false;
            if(!spotEl) return;
            var r = spotEl.getBoundingClientRect();
            if(!r.width || !r.height) return;
            spotEl.style.setProperty('--mx', ((spotX - r.left) / r.width * 100).toFixed(1) + '%');
            spotEl.style.setProperty('--my', ((spotY - r.top) / r.height * 100).toFixed(1) + '%');
          });
        }, {passive:true});
      }

      /* magnetic primary CTAs */
      if(!reduced && canHover){
        root.querySelectorAll('.hwh-magnet').forEach(function(btn){
          var queued = false, mx = 0, my = 0;
          btn.addEventListener('pointermove', function(e){
            mx = e.clientX; my = e.clientY;
            if(queued) return;
            queued = true;
            raf(function(){
              queued = false;
              var r = btn.getBoundingClientRect();
              if(!r.width) return;
              var dx = (mx - (r.left + r.width/2)) / r.width;
              var dy = (my - (r.top + r.height/2)) / r.height;
              btn.style.transform = 'translate(' + (dx*9).toFixed(1) + 'px,' + (dy*7 - 2).toFixed(1) + 'px)';
            });
          }, {passive:true});
          var reset = function(){ btn.style.transform = ''; };
          btn.addEventListener('pointerleave', reset);
          btn.addEventListener('blur', reset);
        });
      }

      if(!reduced){
        var bar = document.createElement('div');
        bar.className = 'hwh-progress';
        bar.setAttribute('aria-hidden','true');
        root.appendChild(bar);

        var hero = root.querySelector('.hwh-hero');
        var ticking = false;
        var pending = reveals.slice();

        function onScroll(){
          if(ticking) return;
          ticking = true;
          raf(function(){
            ticking = false;
            var vh = window.innerHeight || document.documentElement.clientHeight;

            if(pending.length){
              var keep = [];
              for(var i=0;i<pending.length;i++){
                var el = pending[i];
                if(el.classList.contains('hwh-in')) continue;
                var bb = el.getBoundingClientRect();
                if(bb.bottom < 0 || bb.top < vh * 0.92) show(el); else keep.push(el);
              }
              pending = keep;
            }

            var r = root.getBoundingClientRect();
            var total = r.height - vh;
            var scrolled = Math.min(Math.max(-r.top, 0), Math.max(total, 1));
            bar.style.transform = 'scaleX(' + (total > 0 ? (scrolled / total).toFixed(4) : 0) + ')';
            if(hero) hero.classList.toggle('is-scrolled', (window.scrollY || window.pageYOffset) > 80);
          });
        }
        window.addEventListener('scroll', onScroll, {passive:true});
        window.addEventListener('resize', onScroll, {passive:true});
        window.addEventListener('orientationchange', onScroll, {passive:true});
        /* a frame requested while the tab is hidden never resolves — unstick on return */
        document.addEventListener('visibilitychange', function(){ if(!document.hidden){ ticking = false; onScroll(); } });
        onScroll();

        /* count-up on stats */
        function easeOut(t){ return 1 - Math.pow(1 - t, 3); }
        function animateCount(node){
          var raw = node.getAttribute('data-count') || node.textContent;
          var m = raw.match(/^([^\d]*)(\d[\d,\.]*)(.*)$/);
          if(!m){ node.textContent = raw; return; }
          var prefix = m[1], numStr = m[2], suffix = m[3];
          var target = parseFloat(numStr.replace(/,/g,''));
          var decimals = (numStr.split('.')[1] || '').length;
          var dur = 1100, t0 = null;
          node.setAttribute('aria-label', raw);
          function frame(ts){
            if(t0 === null) t0 = ts;
            var p = Math.min((ts - t0)/dur, 1);
            node.textContent = prefix + (target * easeOut(p)).toFixed(decimals) + suffix;
            if(p < 1) raf(frame); else node.textContent = raw;
          }
          raf(frame);
        }
        if('IntersectionObserver' in window){
          var cio = new IntersectionObserver(function(es){
            es.forEach(function(e){ if(e.isIntersecting){ animateCount(e.target); cio.unobserve(e.target); } });
          }, {threshold:0.6});
          root.querySelectorAll('[data-count]').forEach(function(n){ cio.observe(n); });
        }
      }

      /* ---------- hover card on client logos ----------
         Pointer-only affordance. Every logo that has one is already a real link,
         so keyboard and touch users reach the same case study without it. */
      if(canHover){
        var tip = document.createElement('div');
        tip.className = 'hwh-tip';
        tip.setAttribute('role','presentation');
        tip.setAttribute('aria-hidden','true');
        root.appendChild(tip);

        var hideTimer = null, overTip = false, overEl = false;
        function scheduleHide(){
          clearTimeout(hideTimer);
          hideTimer = setTimeout(function(){
            if(!overTip && !overEl) tip.classList.remove('is-on','is-card');
          }, 180);
        }
        function place(x, y){
          var w = tip.offsetWidth || 260;
          var pad = 12;
          var min = w/2 + pad, max = (document.documentElement.clientWidth || window.innerWidth) - w/2 - pad;
          tip.style.left = Math.max(min, Math.min(x, max)) + 'px';
          tip.style.top = Math.max(y, tip.offsetHeight + pad) + 'px';
        }
        tip.addEventListener('mouseenter', function(){ overTip = true; clearTimeout(hideTimer); });
        tip.addEventListener('mouseleave', function(){ overTip = false; scheduleHide(); });

        /* GenDD mark inside the award card: its own click target */
        root.querySelectorAll('.hwh-gendd-mark').forEach(function(el){
          var go = function(ev){ ev.preventDefault(); ev.stopPropagation(); window.location.href = el.getAttribute('data-href'); };
          el.addEventListener('click', go);
          el.addEventListener('keydown', function(ev){ if(ev.key === 'Enter' || ev.key === ' ') go(ev); });
        });

        root.querySelectorAll('[data-tip]').forEach(function(el){
          var url = el.getAttribute('href');
          var isCase = el.classList.contains('hwh-tlogo--cs') && url;
          el.addEventListener('mouseenter', function(e){
            overEl = true;
            clearTimeout(hideTimer);
            if(isCase){
              var img = el.getAttribute('data-cs-img');
              var html = '';
              if(img){
                html += '<span class="hwh-tip-media"><img src="' + img + '" alt="" loading="lazy" decoding="async">' +
                        '<span class="hwh-tip-play"><i class="ti ti-arrow-up-right"></i></span></span>';
              }
              html += '<span class="hwh-tip-cta"><span>View case study</span><i class="ti ti-arrow-right"></i></span>';
              tip.innerHTML = html;
              tip.classList.add('is-card');
              var r = el.getBoundingClientRect();
              place(r.left + r.width/2, r.top);
            } else {
              tip.classList.remove('is-card');
              tip.textContent = el.getAttribute('data-tip') || '';
              place(e.clientX, e.clientY);
            }
            tip.classList.add('is-on');
          });
          el.addEventListener('mousemove', function(e){ if(!isCase) place(e.clientX, e.clientY); }, {passive:true});
          el.addEventListener('mouseleave', function(){ overEl = false; scheduleHide(); });
        });
        window.addEventListener('scroll', function(){
          if(tip.classList.contains('is-on')){ overEl = false; overTip = false; tip.classList.remove('is-on','is-card'); }
        }, {passive:true});
      }

      /* ---------- interactive network texture in the hero ---------- */
      var canvas = root.querySelector('#hwh-hero-net');
      var heroEl = root.querySelector('.hwh-hero');
      if(useNet && canvas && heroEl && canvas.getContext && !reduced && !thrifty){
        var ctx = canvas.getContext('2d', {alpha:true});
        var W = 0, H = 0, nodes = [], loop = null, visible = false;
        var mouse = {x:-9999, y:-9999, active:false};
        var TEAL = '58,189,188';

        function dpr(){ return Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2); }
        function resize(){
          var r = heroEl.getBoundingClientRect();
          if(r.width < 2 || r.height < 2) return;
          var pw = W, ph = H;
          W = r.width; H = r.height;
          var d = dpr();
          canvas.width = Math.floor(W * d); canvas.height = Math.floor(H * d);
          canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
          ctx.setTransform(d, 0, 0, d, 0, 0);
          /* a phone hiding its URL bar changes height only — rescale, don't reshuffle */
          if(nodes.length && pw && Math.abs(W - pw) < 2){
            var sy = ph ? H / ph : 1;
            for(var i=0;i<nodes.length;i++){ nodes[i].y *= sy; }
            return;
          }
          seed();
        }
        function seed(){
          var target = Math.round((W * H) / (narrow ? 34000 : 20000));
          var count = Math.max(24, Math.min(narrow ? 40 : 76, target));
          nodes = [];
          for(var i=0;i<count;i++){
            nodes.push({x:Math.random()*W, y:Math.random()*H, vx:(Math.random()-0.5)*0.26, vy:(Math.random()-0.5)*0.26, r:Math.random()*1.6+1});
          }
        }
        function step(){
          ranAFrame = true;
          if(!W || !H){ loop = sched(step); return; }
          ctx.clearRect(0, 0, W, H);
          var LINK = narrow ? 110 : 140, PULL = 180, LINK2 = LINK*LINK, PULL2 = PULL*PULL, i, j;
          for(i=0;i<nodes.length;i++){
            var n = nodes[i];
            n.x += n.vx; n.y += n.vy;
            if(n.x < 0 || n.x > W) n.vx *= -1;
            if(n.y < 0 || n.y > H) n.vy *= -1;
            if(mouse.active){
              var ax = mouse.x - n.x, ay = mouse.y - n.y, am = Math.sqrt(ax*ax + ay*ay);
              if(am < PULL && am > 0.1){ var f = (1 - am/PULL) * 0.5; n.x += (ax/am)*f; n.y += (ay/am)*f; }
            }
            ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI*2);
            ctx.fillStyle = 'rgba(' + TEAL + ',0.5)'; ctx.fill();
          }
          for(i=0;i<nodes.length;i++){
            for(j=i+1;j<nodes.length;j++){
              var dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y, q = dx*dx + dy*dy;
              if(q < LINK2){
                var d = Math.sqrt(q);
                ctx.strokeStyle = 'rgba(' + TEAL + ',' + ((1 - d/LINK) * 0.3).toFixed(3) + ')';
                ctx.lineWidth = 0.7;
                ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke();
              }
            }
            if(mouse.active){
              var mx = nodes[i].x - mouse.x, my = nodes[i].y - mouse.y, mq = mx*mx + my*my;
              if(mq < PULL2){
                var md = Math.sqrt(mq);
                ctx.strokeStyle = 'rgba(' + TEAL + ',' + ((1 - md/PULL) * 0.5).toFixed(3) + ')';
                ctx.lineWidth = 0.9;
                ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
              }
            }
          }
          loop = sched(step);
        }
        /* Same guard as the reveals and the marquee: a document that boots hidden
           and never fires a visibility transition would otherwise never schedule
           a frame, leaving the hero mesh with no network over it. So the first
           run is unconditional; only once a visibilitychange has actually been
           observed does document.hidden get a say in pausing.

           A hidden document also suspends requestAnimationFrame outright, so a
           scheduled frame can simply never arrive. The watchdog below notices
           that and switches the loop to a timer, which keeps running. */
        var vizSeen = false, ranAFrame = false, timed = false;
        function sched(fn){ return timed ? setTimeout(fn, 32) : raf(fn); }
        function start(){
          if(loop || !visible || (vizSeen && document.hidden)) return;
          loop = sched(step);
          if(!ranAFrame && !timed){
            setTimeout(function(){
              if(ranAFrame || !loop || !visible) return;
              timed = true;
              (window.cancelAnimationFrame || clearTimeout)(loop);
              loop = setTimeout(step, 0);
            }, 500);
          }
        }
        function stop(){ if(loop){ (timed ? clearTimeout : (window.cancelAnimationFrame || clearTimeout))(loop); loop = null; } }

        if(canHover){
          heroEl.addEventListener('pointermove', function(e){
            if(e.pointerType && e.pointerType !== 'mouse') return;
            var r = heroEl.getBoundingClientRect();
            mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.active = true;
          }, {passive:true});
          heroEl.addEventListener('pointerleave', function(){ mouse.active = false; mouse.x = mouse.y = -9999; });
        }

        var rt = null;
        var onResize = function(){ clearTimeout(rt); rt = setTimeout(resize, 160); };
        if('ResizeObserver' in window){ new ResizeObserver(onResize).observe(heroEl); }
        else { window.addEventListener('resize', onResize, {passive:true}); }
        window.addEventListener('orientationchange', onResize, {passive:true});
        document.addEventListener('visibilitychange', function(){ vizSeen = true; if(document.hidden) stop(); else start(); });

        if('IntersectionObserver' in window){
          new IntersectionObserver(function(en){
            en.forEach(function(x){ visible = x.isIntersecting; if(visible) start(); else stop(); });
          }, {threshold:0}).observe(heroEl);
        } else { visible = true; }

        resize();
        visible = true;
        start();
      }


      /* motion preference can change mid-session */
      if(mqReduce && mqReduce.addEventListener){
        mqReduce.addEventListener('change', function(e){
          if(e.matches) reveals.forEach(show);
        });
      }
    } catch(err){
      if(window.console && console.warn) console.warn('[hwh] enhancement skipped:', err);
    }
  }
  if(document.readyState === 'loading'){ document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
  window.addEventListener('load', boot);
  if(window.jQuery){ jQuery(window).on('elementor/frontend/init', boot); }
})();

/* ---------- pinned sections: shared helper ----------
   An ancestor with overflow:hidden is a scroll container and stops position:sticky. While any
   pinned section is active, such ancestors are switched to overflow:clip (same clipping, not a
   scroll container), and put back once the last section using them lets go. */
window.hwhPinFree = window.hwhPinFree || (function(){
  var held = [];   // { el, prev, users }
  return function(sec, on){
    var html = document.documentElement, body = document.body;
    for(var e = sec.parentElement; e && e !== body && e !== html; e = e.parentElement){
      var h = null;
      for(var k = 0; k < held.length; k++) if(held[k].el === e) h = held[k];
      if(on){
        if(h){ if(h.users.indexOf(sec) < 0) h.users.push(sec); continue; }
        var s = getComputedStyle(e);
        if(/hidden|auto|scroll/.test(s.overflowX + s.overflowY)){
          held.push({ el: e, prev: e.style.overflow, users: [sec] });
          e.style.overflow = 'clip';
        }
      } else if(h){
        h.users = h.users.filter(function(u){ return u !== sec; });
        if(!h.users.length){ e.style.overflow = h.prev; held.splice(held.indexOf(h), 1); }
      }
    }
  };
})();

/* ---------- Awards: scroll-driven card deck (styles: "Awards: scroll-driven card deck") ----------
   While the section is pinned, scrolling moves a virtual index 0..N-1; each card sits at
   d = index - position: d = 0 is centred and upright, d > 0 waits to the right tilted clockwise,
   d < 0 leaves to the left tilted the other way. Each step dwells a little on its card. */
(function(){
  var sec = document.querySelector('.hwh-leader');
  var deck = sec && sec.querySelector('.hwh-awards');
  if(!deck || !window.requestAnimationFrame) return;
  var cards = Array.prototype.slice.call(deck.querySelectorAll('.hwh-award'));
  var N = cards.length;
  if(N < 2) return;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var html = document.documentElement, body = document.body;
  var on = false, cur = 0, target = 0, raf = 0, active = -1, vw = 0, vh = 0, cardW = 0, dots = null;

  function scroller(){
    var ho = getComputedStyle(html).overflowY, bo = getComputedStyle(body).overflowY;
    return (ho === 'hidden' || ho === 'clip') && (bo === 'auto' || bo === 'scroll') ? body : null;
  }
  function wanted(){ return !(mq && mq.matches) && window.innerHeight >= 600 && window.innerWidth >= 340; }
  function smooth(f){ f = Math.min(1, Math.max(0, (f - 0.18) / 0.64)); return f * f * (3 - 2 * f); }

  function measure(){
    vw = html.clientWidth; vh = window.innerHeight;
    cardW = Math.round(Math.min(420, vw * 0.82));
    sec.style.setProperty('--deck-card-w', cardW + 'px');
    sec.style.setProperty('--deck-card-h', 'auto');
    var h = 0;
    cards.forEach(function(c){ c.style.minHeight = '0'; h = Math.max(h, c.offsetHeight); c.style.minHeight = ''; });
    sec.style.setProperty('--deck-card-h', h + 'px');
    // track: one screen to pin, plus ~70% of a screen of scrolling per card change
    sec.style.setProperty('--deck-h', Math.round(vh + (N - 1) * vh * 0.7 + vh * 0.35) + 'px');
  }

  function readTarget(){
    var r = sec.getBoundingClientRect(), span = r.height - vh;
    var raw = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) * (N - 1) : 0;
    var seg = Math.min(N - 2, Math.floor(raw));
    target = seg + smooth(raw - seg);
  }

  function paint(){
    var step = Math.max(cardW * 1.04, vw * 0.44);
    var drop = Math.min(70, vh * 0.07);
    for(var i = 0; i < N; i++){
      var d = i - cur, a = Math.abs(d), c = cards[i].style;
      var x = d * step + (a > 1 ? (d > 0 ? 1 : -1) * (a - 1) * vw * 0.25 : 0);
      c.setProperty('--dx', x.toFixed(1) + 'px');
      c.setProperty('--dy', (Math.min(a, 2) * drop).toFixed(1) + 'px');
      c.setProperty('--dr', (Math.max(-40, Math.min(40, d * 22))).toFixed(2) + 'deg');
      c.setProperty('--ds', (1 - Math.min(a, 2) * 0.08).toFixed(3));
      c.setProperty('--do', (a <= 1 ? 1 - a * 0.3 : Math.max(0, 0.7 - (a - 1) * 0.9)).toFixed(3));
      c.zIndex = String(100 - Math.round(a * 10));
      cards[i].classList.toggle('hwh-deck-far', a > 1.85);
    }
    var now = Math.round(cur);
    if(now !== active){
      active = now;
      cards.forEach(function(c, i){
        c.classList.toggle('hwh-deck-cur', i === now);
        if(dots) dots.children[i].setAttribute('aria-current', i === now ? 'true' : 'false');
      });
    }
  }

  function tick(){
    raf = 0;
    cur += (target - cur) * 0.14;
    if(Math.abs(target - cur) < 0.0008) cur = target;
    paint();
    if(cur !== target) raf = requestAnimationFrame(tick);
  }
  function onScroll(){ if(!on) return; readTarget(); if(!raf) raf = requestAnimationFrame(tick); }

  // scroll the page so card i is the centred one
  function goTo(i){
    var r = sec.getBoundingClientRect(), span = r.height - vh;
    var y = -r.top, want = (i + (i < N - 1 ? 0.5 : 0)) / (N - 1) * span;   // middle of that card's dwell
    if(i === 0) want = 0;
    var el = scroller(), by = want - y;
    if(Math.abs(by) < 2) return;
    (el ? el : window).scrollBy({ top: by, behavior: mq && mq.matches ? 'auto' : 'smooth' });
  }

  function enable(){
    on = true;
    window.hwhPinFree(sec, true);
    sec.classList.add('hwh-deck-on');
    if(!dots){
      dots = document.createElement('div');
      dots.className = 'hwh-deck-dots';
      cards.forEach(function(c, i){
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', 'Show award ' + (i + 1) + ' of ' + N);
        b.addEventListener('click', function(){ goTo(i); });
        dots.appendChild(b);
      });
    }
    deck.parentNode.insertBefore(dots, deck.nextSibling);
    measure(); readTarget(); cur = target; active = -1; paint();
  }
  function disable(){
    on = false;
    sec.classList.remove('hwh-deck-on');
    window.hwhPinFree(sec, false);
    if(dots && dots.parentNode) dots.parentNode.removeChild(dots);
    ['--deck-h', '--deck-card-w', '--deck-card-h'].forEach(function(p){ sec.style.removeProperty(p); });
    cards.forEach(function(c){
      ['--dx', '--dy', '--dr', '--ds', '--do'].forEach(function(p){ c.style.removeProperty(p); });
      c.style.zIndex = '';
      c.classList.remove('hwh-deck-cur', 'hwh-deck-far');
    });
  }
  function sync(){
    var w = wanted();
    if(w && !on) enable(); else if(!w && on) disable();
    else if(on){ measure(); onScroll(); }
  }

  // keyboard users: tabbing onto a card brings it to the centre
  deck.addEventListener('focusin', function(e){
    if(!on) return;
    var i = cards.indexOf(e.target.closest ? e.target.closest('.hwh-award') : null);
    if(i >= 0 && i !== active) goTo(i);
  });

  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  var rt = 0;
  window.addEventListener('resize', function(){ clearTimeout(rt); rt = setTimeout(sync, 150); });
  if(mq && mq.addEventListener) mq.addEventListener('change', sync);
  // logos and web fonts change the card height once they arrive
  window.addEventListener('load', function(){ if(on){ measure(); onScroll(); } });
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if(on){ measure(); onScroll(); } });
  sync();
})();

/* ---------- Resources: stacked feature panels ----------
   Feeds each .hwh-feat-card two numbers that style.css turns into motion:
   --p  0..1  how far the panel has come in (rises, un-tilts, art wipes open)
   --c  0..n  how many later panels have landed on it (sinks back, darkens)
   Positions are computed from layout (offsetHeight + gap), never from the transformed box,
   so the motion cannot feed back into its own measurement. Reduced motion: nothing runs. */
(function(){
  var wrap = document.querySelector('.hwh-res .hwh-feat');
  if(!wrap) return;
  var cards = Array.prototype.slice.call(wrap.querySelectorAll('.hwh-feat-card'));
  if(!cards.length) return;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var on = false, queued = false, nat = [], tops = [], sticky = false, shown = [];

  function clamp(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t){ return 1 - Math.pow(1 - t, 3); }

  function measure(){
    var cs = getComputedStyle(wrap);
    var gap = parseFloat(cs.rowGap || cs.gap) || 0;
    var acc = 0;
    sticky = getComputedStyle(cards[0]).position === 'sticky';
    cards.forEach(function(c, i){
      nat[i] = acc;
      acc += c.offsetHeight + gap;
      tops[i] = sticky ? (parseFloat(getComputedStyle(c).top) || 0) : null;
    });
  }

  function update(){
    queued = false;
    if(!on) return;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var base = wrap.getBoundingClientRect().top;
    var ps = cards.map(function(c, i){
      var top = base + nat[i];
      var end = sticky ? tops[i] : vh * 0.58;
      var raw = (vh - top) / Math.max(1, vh - end);
      return ease(clamp(raw));
    });
    cards.forEach(function(c, i){
      var cover = 0;
      if(sticky) for(var j = i + 1; j < ps.length; j++) cover += ps[j];
      c.style.setProperty('--p', ps[i].toFixed(4));
      c.style.setProperty('--c', cover.toFixed(4));
      // hysteresis so the copy does not flicker at the threshold
      if(!shown[i] && ps[i] > 0.55){ shown[i] = true; c.classList.add('is-on'); }
      else if(shown[i] && ps[i] < 0.15){ shown[i] = false; c.classList.remove('is-on'); }
    });
  }
  function onScroll(){ if(on && !queued){ queued = true; requestAnimationFrame(update); } }

  function enable(){
    on = true;
    wrap.classList.add('hwh-feat-js');
    measure(); update();
  }
  function disable(){
    on = false;
    wrap.classList.remove('hwh-feat-js');
    cards.forEach(function(c, i){ c.style.removeProperty('--p'); c.style.removeProperty('--c'); c.classList.remove('is-on'); shown[i] = false; });
  }
  function sync(){
    var want = !(mq && mq.matches);
    if(want && !on) enable(); else if(!want && on) disable();
    else if(on){ measure(); update(); }
  }

  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  var rt = 0;
  window.addEventListener('resize', function(){ clearTimeout(rt); rt = setTimeout(sync, 120); });
  if(mq && mq.addEventListener) mq.addEventListener('change', sync);
  window.addEventListener('load', function(){ if(on){ measure(); update(); } });
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if(on){ measure(); update(); } });
  // animated art loops only while it is on screen
  var arts = wrap.querySelectorAll('.hwh-nl');
  if(arts.length && 'IntersectionObserver' in window){
    var aio = new IntersectionObserver(function(es){
      es.forEach(function(e){ e.target.classList.toggle('nl-idle', !e.isIntersecting); });
    }, { rootMargin: '80px' });
    Array.prototype.forEach.call(arts, function(a){ aio.observe(a); });
  }
  sync();
})();



/* ---------- Testimonials: tilted wall of drifting columns (styles: "Testimonials: tilted card wall") ----------
   The heading sits on the left; on the right the testimonial cards are dealt into columns on a
   tilted plane. The columns drift endlessly, neighbours in opposite directions; page scrolling
   pushes them faster, and hovering the wall eases them to a stop so a card can be read.
   Each column holds its own cards followed by aria-hidden, inert copies, which make the loop
   seamless. Without the class (reduced motion, no JS) the original masonry stays. */
(function(){
  var sec = document.querySelector('.hwh-testi');
  var mas = sec && sec.querySelector('.hwh-masonry');
  if(!mas || !window.requestAnimationFrame) return;
  var cards = Array.prototype.slice.call(mas.querySelectorAll(':scope > .hwh-mcard'));
  if(cards.length < 3) return;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var html = document.documentElement;
  var on = false, wall = null, cols = [], raf = 0, last = 0, visible = false, hover = 0, hoverT = 0;
  var lastY = null, boost = 0, nCols = 0;

  function wanted(){ return !(mq && mq.matches); }
  function colCount(){ var w = html.clientWidth; return w < 560 ? 2 : 3; }
  function scrollY(){ return window.scrollY || document.body.scrollTop || 0; }

  function cloneOf(card){
    var c = card.cloneNode(true);
    c.setAttribute('aria-hidden', 'true');
    c.setAttribute('inert', '');
    c.classList.add('hwh-wall-copy');
    c.removeAttribute('id');
    c.querySelectorAll('[id]').forEach(function(n){ n.removeAttribute('id'); });
    c.querySelectorAll('a,button,[tabindex]').forEach(function(n){ n.setAttribute('tabindex', '-1'); });
    // counters animate the original only: the copy shows the final value
    c.querySelectorAll('[data-count]').forEach(function(n){ n.textContent = n.getAttribute('data-count'); n.removeAttribute('data-count'); });
    c.querySelectorAll('.gp-wait').forEach(function(n){ n.classList.remove('gp-wait'); });
    return c;
  }

  function build(){
    nCols = colCount();
    wall = document.createElement('div');
    wall.className = 'hwh-wall';
    var plane = document.createElement('div');
    plane.className = 'hwh-wall-plane';
    wall.appendChild(plane);
    cols = [];
    for(var k = 0; k < nCols; k++){
      var col = document.createElement('div');
      col.className = 'hwh-wall-col';
      var track = document.createElement('div');
      track.className = 'hwh-wall-track';
      col.appendChild(track);
      plane.appendChild(col);
      // alternate directions; middle column a touch slower, like the reference
      cols.push({ track: track, own: [], copies: [], set: 0, y: 0, dir: k % 2 ? 1 : -1, speed: [26, 20, 30][k % 3] });
    }
    cards.forEach(function(c, i){ var col = cols[i % nCols]; col.own.push(c); col.track.appendChild(c); });
    mas.parentNode.insertBefore(wall, mas);
    mas.hidden = true;
  }

  // enough copies that a column never shows its end; returns false if not laid out yet
  function measure(){
    var wallH = wall.clientHeight * 1.5;   // the tilted plane is taller than the window onto it
    var ok = true;
    cols.forEach(function(col){
      col.copies.forEach(function(c){ c.remove(); });
      col.copies = [];
      var first = cloneOf(col.own[0]);
      col.track.appendChild(first);
      // one set = from the first own card to where its first copy begins (gaps included)
      var set = first.offsetTop - col.own[0].offsetTop;
      first.remove();
      if(!set){ ok = false; col.set = 0; return; }
      col.set = set;
      var reps = Math.max(1, Math.ceil(wallH / col.set) + 1);
      for(var r = 0; r < reps; r++) col.own.forEach(function(c){ var cp = cloneOf(c); col.copies.push(cp); col.track.appendChild(cp); });
      col.y = col.dir < 0 ? 0 : -col.set;   // downward columns start one set up, so they never run dry
    });
    return ok;
  }

  function frame(now){
    raf = 0;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    hover += (hoverT - hover) * 0.08;
    boost *= 0.9;
    var y = scrollY();
    if(lastY !== null) boost += Math.max(-1200, Math.min(1200, (y - lastY) * 0.9));
    lastY = y;
    cols.forEach(function(col){
      if(!col.set) return;
      var v = (col.speed * (1 - hover) + Math.abs(boost) * 0.12) * col.dir;
      col.y += v * dt;
      while(col.y <= -col.set * 2) col.y += col.set;
      while(col.y > 0) col.y -= col.set;
      col.track.style.translate = '0 ' + col.y.toFixed(2) + 'px';
    });
    if(on && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function start(){ if(!raf && on && visible && !document.hidden){ last = 0; lastY = null; raf = requestAnimationFrame(frame); } }

  function enable(){
    on = true;
    sec.classList.add('hwh-wall-on');
    build();
    if(!measure()) requestAnimationFrame(function(){ if(on) measure(); });
    start();
  }
  function disable(){
    on = false;
    if(raf){ cancelAnimationFrame(raf); raf = 0; }
    cards.forEach(function(c){ mas.appendChild(c); });   // original order
    if(wall) wall.remove();
    wall = null; cols = [];
    mas.hidden = false;
    sec.classList.remove('hwh-wall-on');
  }
  function sync(){
    var w = wanted();
    if(w && !on) enable();
    else if(!w && on) disable();
    else if(on && colCount() !== nCols){ disable(); enable(); }
    else if(on) measure();
  }

  sec.addEventListener('pointerover', function(e){ if(on && e.pointerType === 'mouse' && e.target.closest && e.target.closest('.hwh-wall')) hoverT = 1; });
  sec.addEventListener('pointerout', function(e){ if(on && (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.hwh-wall'))) hoverT = 0; });
  // keyboard focus on a card holds the wall still too
  sec.addEventListener('focusin', function(){ if(on) hoverT = 1; });
  sec.addEventListener('focusout', function(){ if(on) hoverT = 0; });

  if('IntersectionObserver' in window){
    new IntersectionObserver(function(es){ visible = es[0].isIntersecting; if(visible) start(); }, { rootMargin: '100px' }).observe(sec);
  } else visible = true;
  document.addEventListener('visibilitychange', start);
  var rt = 0;
  window.addEventListener('resize', function(){ clearTimeout(rt); rt = setTimeout(sync, 200); });
  if(mq && mq.addEventListener) mq.addEventListener('change', sync);
  window.addEventListener('load', function(){ if(on) measure(); });
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if(on) measure(); });
  sync();
})();

;
window._googlesitekit = window._googlesitekit || {};
window._googlesitekit.contentEvents = {"postID":15878,"isReadableSinglePost":false,"hasVimeoEmbed":false,"wordCount":0,"estimatedReadTimeSeconds":0,"isLastPageOfMultiPagePost":false,"readTimeThresholdPercent":85,"minimumReadTimeSeconds":5};
//# sourceURL=googlesitekit-events-provider-content-events-js-before
