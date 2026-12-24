(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 截图按语言分目录（img/shots/<zh|en|ja>/），取自三语实机录像同一时间点，界面文字跟随网站语言
  var MEDIA_V = 2;   // 更换截图、玩法短片、预告封面后 +1，避免浏览器用缓存里的旧图
  var SHOTS = ['01-lava', '02-isles', '03-forest-ult', '04-guild', '05-diner', '06-perfect-fry', '07-new-recipe', '08-rainbow', '09-recipe-book', '10-smithy'];
  function shotSrc(i) { return 'img/shots/' + lang + '/' + SHOTS[i] + '.webp?v=' + MEDIA_V; }
  // 预告与 PV 优先播 Steam 商店页同款高清流（1080p 自适应，不占本站空间）；连不上 Steam 时回退到本地 mp4。
  // Steam 上重新上传视频后，这里的地址会变，需要按 store.steampowered.com/api/appdetails?appids=5411840 更新。
  var STEAM_CDN = 'https://video.akamai.steamstatic.com/store_trailers/5411840/';
  var VIDEOS = {
    pv: {
      langs: ['zh', 'en'],
      hls: {
        zh: STEAM_CDN + '295901825/c83835a683df6b019bd0963b50da886c8b5223a4/1794452184/hls_264_master.m3u8?t=1794452717',
        en: STEAM_CDN + '999107862/86c91622d40e19e4ab38bff1f109860c48536439/1794451973/hls_264_master.m3u8?t=1794452718'
      },
      mp4: { zh: 'video/pv-zh.mp4', en: 'video/pv-en.mp4' },
      poster: function () { return 'img/ui/poster-pv.webp'; }
    },
    trailer: {
      langs: ['zh', 'en', 'ja'],
      hls: {
        zh: STEAM_CDN + '777741909/379ba885ee9bbb887d5f06940dd4448c067d284c/1798003017/hls_264_master.m3u8?t=1798004861',
        en: STEAM_CDN + '1377837543/ddba75a275fadd9a913de5efd3276eb043c05d64/1798004426/hls_264_master.m3u8?t=1798004862',
        ja: STEAM_CDN + '507992500/ca51e05a9150dd966c06b8ea06d187dc6559c481/1798004426/hls_264_master.m3u8?t=1798004861'
      },
      mp4: { zh: 'video/trailer-zh.mp4?v=2', en: 'video/trailer-en.mp4?v=2', ja: 'video/trailer-ja.mp4?v=2' },
      poster: function (l) { return 'img/ui/poster-trailer-' + l + '.webp?v=' + MEDIA_V; }
    }
  };

  var lang = 'zh', T = I18N.zh;
  var charIndex = 0, charAlt = false, playIndex = 0, shotIndex = 0;

  /* ---------------- language ---------------- */
  function pickLang() {
    var q = (location.search.match(/[?&]lang=(zh|en|ja)/) || [])[1];
    if (q) return q;
    try { var s = localStorage.getItem('wok-lang'); if (s && I18N[s]) return s; } catch (e) {}
    var n = (navigator.language || 'zh').toLowerCase();
    if (n.indexOf('ja') === 0) return 'ja';
    if (n.indexOf('zh') === 0) return 'zh';
    return 'en';
  }
  function setLang(l) {
    lang = l; T = I18N[l];
    try { localStorage.setItem('wok-lang', l); } catch (e) {}
    document.documentElement.lang = T.htmlLang;
    document.title = T.docTitle;
    var md = $('meta[name="description"]'); if (md) md.setAttribute('content', T.docDesc);
    $$('[data-i18n]').forEach(function (el) {
      var v = T[el.getAttribute('data-i18n')];
      if (v != null) el.innerHTML = v;
    });
    var logo = $('#heroLogo'); logo.src = T.logo; logo.alt = T.logoAlt;
    $('#trailerPoster').src = VIDEOS.trailer.poster(l);
    $$('.lang button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-lang') === l); });
    buildRail(); renderChar(false);
    buildTabs(); renderPlay(true);
    buildGallery();
  }

  // 联系邮箱：源码里不写完整地址，打开页面时再拼出来，减少被爬虫收集
  (function () {
    var m = document.getElementById('bizMail'); if (!m) return;
    var addr = m.getAttribute('data-u') + '@' + m.getAttribute('data-d');
    m.href = 'mailto:' + addr; m.textContent = addr;
  })();

  /* ---------------- contact form ---------------- */
  (function () {
    var form = $('#contactForm'); if (!form) return;
    var btn = form.querySelector('button'), label = $('#contactBtn'), status = $('#contactStatus'), mail = $('#contactMail');
    var bm = $('#bizMail'), addr = bm.getAttribute('data-u') + '@' + bm.getAttribute('data-d');
    // 写回 data-i18n，切换语言时提示文字也会跟着换
    function say(el, key) {
      if (key) { el.setAttribute('data-i18n', key); el.textContent = T[key]; }
      else { el.removeAttribute('data-i18n'); el.textContent = ''; }
    }
    function result(key) {
      say(status, key); status.parentNode.classList.toggle('bad', !!key && key !== 'contact.ok');
      mail.hidden = key !== 'contact.fail';
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      var data = { lang: lang };
      ['name', 'email', 'message', 'website'].forEach(function (k) { data[k] = form.elements[k].value; });
      btn.disabled = true; say(label, 'contact.sending'); result('');
      var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 15000);
      fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: ctl.signal })
        .then(function (r) {
          if (r.ok) { form.reset(); result('contact.ok'); }
          else if (r.status === 429) result('contact.many');
          else throw new Error(r.status);
        })
        .catch(function () {
          // 发不出去时给一个带好正文的邮件链接，访客不用重写
          mail.textContent = addr; mail.href = 'mailto:' + addr + '?body=' + encodeURIComponent(data.message.slice(0, 1500));
          result('contact.fail');
        })
        .then(function () { clearTimeout(timer); btn.disabled = false; say(label, 'contact.send'); });
    });
    // 整屏翻页时：表单里的按键不翻页；留言框自己能滚动时，滚轮和触摸留给它
    form.addEventListener('keydown', function (e) { e.stopPropagation(); });
    var ta = form.elements.message;
    ['wheel', 'touchstart', 'touchmove', 'touchend'].forEach(function (t) {
      ta.addEventListener(t, function (e) { if (ta.scrollHeight > ta.clientHeight + 1) e.stopPropagation(); }, { passive: true });
    });
  })();

  /* ---------------- share ---------------- */
  (function () {
    var box = $('#share'), btn = $('#shareBtn'), pop = $('#sharePop');
    if (!box) return;
    function pageUrl() { return location.origin + location.pathname + (lang !== 'zh' ? '?lang=' + lang : ''); }
    function text() { return (T && T['share.text']) || document.title; }
    function fill() {
      var u = encodeURIComponent(pageUrl()), t = encodeURIComponent(text());
      var map = {
        x: 'https://twitter.com/intent/tweet?text=' + t + '&url=' + u,
        facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + u,
        weibo: 'https://service.weibo.com/share/share.php?url=' + u + '&title=' + t,
        line: 'https://social-plugins.line.me/lineit/share?url=' + u
      };
      [].forEach.call(pop.querySelectorAll('a[data-share]'), function (a) { a.href = map[a.getAttribute('data-share')]; });
    }
    function open(v) { pop.hidden = !v; btn.setAttribute('aria-expanded', v ? 'true' : 'false'); box.classList.toggle('open', v); if (v) fill(); }
    var touch = window.matchMedia('(pointer: coarse)').matches;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (touch && navigator.share) { navigator.share({ title: document.title, text: text(), url: pageUrl() }).catch(function () {}); return; }
      open(pop.hidden);
    });
    pop.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { if (!pop.hidden) open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) open(false); });
    [].forEach.call(pop.querySelectorAll('a[data-share]'), function (a) { a.addEventListener('click', function () { setTimeout(function () { open(false); }, 50); }); });
    var copyBtn = pop.querySelector('[data-share="copy"]'), copyLabel = copyBtn.querySelector('span');
    copyBtn.addEventListener('click', function () {
      var url = pageUrl();
      function done() {
        copyBtn.classList.add('ok'); copyLabel.textContent = T['share.copied'];
        setTimeout(function () { copyBtn.classList.remove('ok'); copyLabel.textContent = T['share.copy']; open(false); }, 1200);
      }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, legacy); else legacy();
      function legacy() {
        var ta = document.createElement('textarea'); ta.value = url; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (err) {} ta.remove(); done();
      }
    });
  })();

  /* ---------------- nav ---------------- */
  var nav = $('#nav');
  function onScroll() { nav.classList.toggle('solid', window.scrollY > 40); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $('#burger').addEventListener('click', function () { nav.classList.toggle('open'); });
  $$('.nav-links a').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('open'); }); });
  $$('.lang button').forEach(function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); }); });

  if ('IntersectionObserver' in window) {
    var links = $$('.nav-links a');
    var secObs = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['home', 'story', 'characters', 'gameplay', 'media', 'contact'].forEach(function (id) { secObs.observe(document.getElementById(id)); });

    var revObs = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); revObs.unobserve(e.target); } });
    }, { threshold: .15 });
    $$('.reveal').forEach(function (el) { revObs.observe(el); });

    // 玩法视频只在可见时播放
    var pv = $('#playVideo');
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { if (!pv.getAttribute('src')) loadPlay(); pv.play().catch(function () {}); }
        else pv.pause();
      });
    }, { threshold: .25 }).observe(pv);
  } else {
    $$('.reveal').forEach(function (el) { el.classList.add('in'); });
  }

  var ANIM_V = 8;   // 重新导出角色动画后 +1，避免浏览器用缓存里的旧视频
  // 角色透明动画尺寸 id → [宽, 高]，由 anim/key_anim*.sh 的裁切尺寸填写；不在表里的角色显示静态立绘
  // （艾瑟拉 / 诺拉 / 雷欧 2026-12-23 换了新立绘，还没有新动画）
  var ANIM_DIMS = { milia: [498, 866], chef: [614, 606], tita: [416, 1136], goblin: [710, 1108] };
  var animExt = (function () {
    var v = document.createElement('video');
    var apple = /Apple/.test(navigator.vendor || '');
    if (apple && v.canPlayType('video/mp4; codecs="hvc1"')) return 'mov';
    if (!apple && v.canPlayType('video/webm; codecs="vp9"')) return 'webm';
    return null;
  })();

  /* ---------------- hero：第 20 层奔跑群像（分层透明动画 + 背景循环 + 场景粒子） ---------------- */
  // 构图照旧版主视觉 hero/source/kv-run-c.jpg：米莉亚骑彩虹咩咩居中，小绿左前，诺拉右后，三只魔物在右上追。
  // 每个图层是 Flow 首尾同帧生成的原地奔跑循环（anim/hero_key.sh 抠成透明），背景是同一张图去掉角色后的微风循环。
  // x = 图层水平中心（占首屏宽 %），h = 图层高度（占首屏高 %），b = 底边离首屏底部（%），d = 视差深度，dust = 脚下扬尘点（相对图层的 [x%, y%]）
  var HERO_V = 2;
  // 2026-12-03 用户要求换回第一版：整张画面的奔跑循环视频（video/hero-1080/720.mp4），不再叠分层角色和粒子。
  // 分层版素材备份在 anim/old-hero-v4/，要恢复就把图层表填回来。
  var LAYERS = [];
  var heroBtn = $('#heroSound'), heroVids = [];
  (function buildHero() {
    var box = $('#heroCast'); if (!box) return;
    // 背景循环：海报图先行，load 后再拉视频
    var bg = $('#heroBgVid');
    LAYERS.forEach(function (c, i) {
      var el = document.createElement(animExt && !reduceMotion ? 'video' : 'img');
      el.className = 'run run-' + c.id;
      el.style.cssText = '--x:' + c.x + '%;--h:' + c.h + '%;--b:' + c.b + '%;--z:' + c.z + ';--d:' + c.d + ';--i:' + i + ';aspect-ratio:' + c.w + '/' + c.hh;
      var base = 'video/hero/' + c.id;
      if (el.tagName === 'VIDEO') {
        el.muted = true; el.loop = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.preload = 'none';
        el.poster = base + '-poster.webp?v=' + HERO_V;
        el.setAttribute('data-src', base + '.' + animExt + '?v=' + HERO_V);
        heroVids.push(el);
      } else {
        el.src = base + '-poster.webp?v=' + HERO_V; el.alt = '';
      }
      c.el = el;
      box.appendChild(el);
    });
    if (bg) heroVids.unshift(bg);
    requestAnimationFrame(function () { $('#home').classList.add('cast-in'); });
  })();
  function heroBgSrc(v) {
    var w = Math.max(screen.width, screen.height) * Math.min(window.devicePixelRatio || 1, 2);
    var small = window.matchMedia('(max-width: 860px)').matches && w < 2000;
    var conn = navigator.connection;
    if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ''))) small = true;
    return v.getAttribute(small ? 'data-sd' : 'data-hd');
  }
  function srcOf(v) { return v.id === 'heroBgVid' ? heroBgSrc(v) : v.getAttribute('data-src'); }
  function startHero() {
    if (reduceMotion || !heroVids.length) { heroBtn.classList.add('paused'); return; }
    heroVids.forEach(function (v, i) {
      if (getComputedStyle(v).display === 'none') return;
      v.src = srcOf(v);
      // 错开起始时间，几个角色的步伐不同步，更像真的在跑
      if (i) v.addEventListener('loadedmetadata', function () { try { v.currentTime = (i * 1.9) % (v.duration || 8); } catch (e) {} }, { once: true });
      v.addEventListener('playing', function () { v.classList.add('ready'); }, { once: true });
      v.play().catch(function () {});
    });
  }
  if (document.readyState === 'complete') setTimeout(startHero, 200);
  else window.addEventListener('load', function () { setTimeout(startHero, 200); });
  function visibleVids() { return heroVids.filter(function (v) { return getComputedStyle(v).display !== 'none'; }); }

  // 场景点缀：飘落花瓣、浮动光点、贴地掠过的速度光条、奔跑脚下的扬尘
  (function heroFx() {
    var c = $('#heroFx'), hero = $('#home'); if (!c || reduceMotion) return;
    var ctx = c.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0, parts = [], running = true, last = 0;
    function size() { W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); window.addEventListener('resize', size);
    var R = Math.random;
    function petal(init) {
      var pink = R() < .65;
      return { k: 'petal', x: init ? R() * W : -20 - R() * W * .3, y: init ? R() * H : R() * H * .7 - H * .1, s: 5 + R() * 6, vx: 30 + R() * 45, vy: 8 + R() * 18,
        a: R() * 6.28, va: (R() - .5) * 2.4, sw: R() * 6.28, col: pink ? 'rgba(255,170,190,' : 'rgba(150,210,110,', o: .55 + R() * .4 };
    }
    function mote(init) { return { k: 'mote', x: R() * W, y: init ? R() * H : H + 10, r: .8 + R() * 1.8, vy: -(6 + R() * 14), vx: (R() - .3) * 8, tw: R() * 6.28, o: .35 + R() * .5 }; }
    function streak() { return { k: 'streak', x: -200 - R() * W * .5, y: H * (.62 + R() * .36), len: 80 + R() * 160, vx: 700 + R() * 600, o: .08 + R() * .14 }; }
    for (var i = 0; i < 22; i++) parts.push(petal(true));
    for (i = 0; i < 34; i++) parts.push(mote(true));
    for (i = 0; i < 7; i++) parts.push(streak());
    function dust(x, y, sc) {
      parts.push({ k: 'dust', x: x, y: y, r: (6 + R() * 10) * sc, vx: (60 + R() * 80) * sc, vy: -(10 + R() * 25) * sc, life: 0, max: .9 + R() * .7 });
    }
    var dustT = 0;
    function emitDust(dt) {
      dustT += dt; if (dustT < .07) return; dustT = 0;
      var hr = hero.getBoundingClientRect();
      LAYERS.forEach(function (L) {
        if (!L.el || getComputedStyle(L.el).display === 'none') return;
        var r = L.el.getBoundingClientRect(), sc = Math.max(.4, r.height / 700);
        L.dust.forEach(function (p) { if (R() < .45) dust(r.left - hr.left + r.width * p[0] + (R() - .5) * 20, r.top - hr.top + r.height * p[1], sc); });
      });
    }
    function frame(t) {
      if (!running) return;
      var dt = Math.min(.05, (t - last) / 1000 || .016); last = t;
      ctx.clearRect(0, 0, W, H);
      emitDust(dt);
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        if (p.k === 'petal') {
          p.sw += dt * 2; p.a += p.va * dt; p.x += (p.vx + Math.sin(p.sw) * 20) * dt; p.y += (p.vy + Math.cos(p.sw * .7) * 10) * dt;
          if (p.x > W + 30 || p.y > H + 30) { parts[i] = petal(false); continue; }
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(1, .55 + .45 * Math.sin(p.sw * 1.3));
          ctx.fillStyle = p.col + p.o + ')'; ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * .55, 0, 0, 6.283); ctx.fill(); ctx.restore();
        } else if (p.k === 'mote') {
          p.tw += dt * 3; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y < -10) { parts[i] = mote(false); continue; }
          var o = p.o * (.6 + .4 * Math.sin(p.tw));
          ctx.fillStyle = 'rgba(255,240,180,' + o + ')'; ctx.shadowColor = 'rgba(255,230,150,.9)'; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
        } else if (p.k === 'streak') {
          p.x += p.vx * dt;
          if (p.x - p.len > W) { parts[i] = streak(); continue; }
          var g = ctx.createLinearGradient(p.x - p.len, 0, p.x, 0);
          g.addColorStop(0, 'rgba(255,255,230,0)'); g.addColorStop(1, 'rgba(255,255,230,' + p.o + ')');
          ctx.strokeStyle = g; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p.x - p.len, p.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        } else {
          p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .97; p.r += 18 * dt;
          if (p.life > p.max) { parts.splice(i, 1); continue; }
          var k = 1 - p.life / p.max, gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
          gr.addColorStop(0, 'rgba(225,205,160,' + (.32 * k) + ')'); gr.addColorStop(1, 'rgba(225,205,160,0)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    new IntersectionObserver(function (es) { var vis = es[0].isIntersecting; if (vis && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); } running = vis; }).observe(hero);
  })();
  heroBtn.addEventListener('click', function () {
    var vs = visibleVids(); if (!vs.length) return;
    var paused = vs[0].paused || !vs[0].getAttribute('src');
    if (paused) { vs.forEach(function (v) { if (!v.getAttribute('src')) v.src = srcOf(v); v.play().catch(function () {}); }); heroBtn.classList.remove('paused'); }
    else { vs.forEach(function (v) { v.pause(); }); heroBtn.classList.add('paused'); }
  });
  // 鼠标视差：背景往反方向轻移，角色按远近层次移动
  (function parallax() {
    var hero = $('#home'); if (!hero || reduceMotion || window.matchMedia('(pointer: coarse)').matches) return;
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    hero.addEventListener('mousemove', function (e) {
      var r = hero.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - .5; ty = (e.clientY - r.top) / r.height - .5;
      if (!raf) raf = requestAnimationFrame(tick);
    });
    hero.addEventListener('mouseleave', function () { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(tick); });
    function tick() {
      cx += (tx - cx) * .08; cy += (ty - cy) * .08;
      hero.style.setProperty('--mx', cx.toFixed(4)); hero.style.setProperty('--my', cy.toFixed(4));
      raf = (Math.abs(tx - cx) > .001 || Math.abs(ty - cy) > .001) ? requestAnimationFrame(tick) : 0;
    }
  })();

  /* ---------------- embers ---------------- */
  (function embers() {
    var c = $('#embers'); if (!c || reduceMotion) return;
    var ctx = c.getContext('2d'), w, h, dpr = Math.min(window.devicePixelRatio || 1, 2), parts = [], running = true;
    function size() { w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function spawn(init) {
      return { x: Math.random() * w, y: init ? Math.random() * h : h + 10, r: Math.random() * 2.2 + .6,
        vy: Math.random() * .7 + .35, vx: (Math.random() - .5) * .3, a: Math.random() * .6 + .3, t: Math.random() * 6.28 };
    }
    size(); window.addEventListener('resize', size);
    var n = w < 700 ? 26 : 50; for (var i = 0; i < n; i++) parts.push(spawn(true));
    new IntersectionObserver(function (es) { running = es[0].isIntersecting; if (running) tick(); }).observe(c);
    function tick() {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i]; p.t += .03; p.y -= p.vy; p.x += p.vx + Math.sin(p.t) * .3;
        if (p.y < -10) parts[i] = p = spawn(false);
        var fade = Math.min(1, (h - p.y) / 120) * Math.min(1, p.y / (h * .5));
        var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, 'rgba(255,214,140,' + (p.a * fade) + ')');
        g.addColorStop(.4, 'rgba(255,120,50,' + (p.a * fade * .5) + ')');
        g.addColorStop(1, 'rgba(255,80,30,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, 6.283); ctx.fill();
      }
      requestAnimationFrame(tick);
    }
    tick();
  })();

  /* ---------------- characters ---------------- */
  // 角色待机动画（Flow 图生视频 + 抠像）：Chrome/Edge/Firefox 用透明 WebM，Safari 用透明 HEVC；都不支持就用静态立绘。
  var ANIM = ANIM_DIMS;

  function showAnim(key) {
    var vid = $('#charVid'), img = $('#charImg');
    var dims = key && animExt && !reduceMotion ? ANIM[key] : null;
    if (!dims) {
      vid.pause(); vid.removeAttribute('src'); vid.hidden = true; img.hidden = false;
      return false;
    }
    var src = 'video/chars/' + key + '.' + animExt + '?v=' + ANIM_V;
    vid.style.aspectRatio = dims[0] + ' / ' + dims[1];
    vid.poster = 'video/chars/' + key + '-poster.webp?v=' + ANIM_V;
    if (vid.getAttribute('src') !== src) { vid.src = src; }
    vid.hidden = false; img.hidden = true;
    vid.play().catch(function () {});
    return true;
  }

  // 角色主题色（头像是 img/chars/avatar-<id>.webp，从立绘裁的脸部）
  var CC = { milia: '#ef7fa3', aethra: '#3f9e7c', tita: '#e0703a', nora: '#8a6bd1', leo: '#d9553f', goblin: '#5f9a35' };
  // 切换：旧角色先淡出退场（.28s），再换图登场，同时扫过一道主题色光
  var swapTimer = 0;
  function swapChar(fn) {
    var stage = $('#charStage'), sec = $('#characters');
    clearTimeout(swapTimer);
    if (reduceMotion) { fn(); renderChar(false); return; }
    stage.classList.add('leave');
    swapTimer = setTimeout(function () {
      fn(); stage.classList.remove('leave');
      sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash');
      renderChar(true);
    }, 280);
  }
  function pickChar(i) {
    i = (i + T.chars.length) % T.chars.length;
    if (i === charIndex) return;
    swapChar(function () { charIndex = i; charAlt = false; });
  }
  $('#charPrev').addEventListener('click', function () { pickChar(charIndex - 1); });
  $('#charNext').addEventListener('click', function () { pickChar(charIndex + 1); });
  var bgLayer = 0;
  function buildRail() {
    var rail = $('#charRail'); rail.innerHTML = '';
    T.chars.forEach(function (c, i) {
      var b = document.createElement('button');
      b.className = 'char-thumb' + (i === charIndex ? ' on' : '');
      b.setAttribute('role', 'tab');
      b.style.setProperty('--cc', CC[c.id] || '#4f9a3a');
      b.innerHTML = '<i><img src="img/chars/avatar-' + c.id + '.webp?v=' + ANIM_V + '" alt="" loading="lazy"></i><span>' + c.name + '</span>';
      b.addEventListener('click', function () { pickChar(i); });
      rail.appendChild(b);
    });
  }
  function renderChar(animate) {
    var c = T.chars[charIndex], a = charAlt && c.alt ? c.alt : {};
    var info = $('#charInfo');
    $('#charName').textContent = a.name || c.name;
    $('#charEn').textContent = a.en || c.en;
    $('#charTitle').textContent = a.title || c.title;
    $('#charQuote').textContent = a.quote || c.quote;
    $('#charDesc').textContent = a.desc || c.desc;
    var img = $('#charImg'), key = a.img || c.img, src = 'img/chars/' + key + '.webp?v=' + ANIM_V;
    if (img.getAttribute('src') !== src) img.src = src;
    img.alt = a.name || c.name;
    $('#charStage').setAttribute('data-key', key);   // 半身像 / 带大光效的形态在 CSS 里做边缘渐隐
    var animated = showAnim(key);
    // 米莉亚外在形态时，身后浮着顾大厨的虚影
    $('#charGhost').hidden = !(c.id === 'milia' && !charAlt);
    var tg = $('#charToggle');
    tg.hidden = !c.alt;
    if (c.alt) $('#charToggleLabel').textContent = c.toggle[charAlt ? 1 : 0];
    $('#characters').style.setProperty('--cc', CC[c.id] || '#4f9a3a');
    var layers = $$('#charBg i'), bgUrl = 'url("img/ui/' + c.bg + '.webp")';
    if (layers[bgLayer].style.backgroundImage !== bgUrl) {
      bgLayer = 1 - bgLayer;
      layers[bgLayer].style.backgroundImage = bgUrl;
      layers[bgLayer].classList.add('on'); layers[1 - bgLayer].classList.remove('on');
    }
    $('#charWord').textContent = /^[\x00-\x7f]+$/.test(a.en || c.en) ? (a.en || c.en) : (c.id === 'goblin' ? 'SPROUT' : c.id.toUpperCase());
    $('#charTab').textContent = a.name || c.name;
    $('#charNo').textContent = ('0' + (charIndex + 1)).slice(-2);
    $('#charTotal').textContent = '/ ' + ('0' + T.chars.length).slice(-2);
    $$('.char-thumb').forEach(function (t, i) { t.classList.toggle('on', i === charIndex); });
    if (animate) {
      var el = animated ? $('#charVid') : img;
      var word = $('#charWord');
      info.classList.remove('swap'); img.classList.remove('enter'); $('#charVid').classList.remove('enter'); word.classList.remove('enter');
      void info.offsetWidth;
      info.classList.add('swap'); el.classList.add('enter'); word.classList.add('enter');
    }
  }
  $('#charToggle').addEventListener('click', function () { swapChar(function () { charAlt = !charAlt; }); });

  /* ---------------- gameplay ---------------- */
  function buildTabs() {
    var box = $('#playTabs'); box.innerHTML = '';
    T.play.forEach(function (p, i) {
      var b = document.createElement('button');
      b.className = 'play-tab' + (i === playIndex ? ' on' : '');
      b.setAttribute('role', 'tab');
      b.innerHTML = '<i>' + ('0' + (i + 1)) + '</i>' + p.tab;
      b.addEventListener('click', function () { if (i === playIndex) return; playIndex = i; renderPlay(false); });
      box.appendChild(b);
    });
  }
  function loadPlay() {
    var p = T.play[playIndex], v = $('#playVideo');
    var src = 'video/play-' + p.id + '-' + lang + '.mp4?v=' + MEDIA_V;
    if (v.getAttribute('src') === src) return;
    v.classList.add('fade');
    setTimeout(function () {
      v.src = src;
      v.play().catch(function () {});
      v.onloadeddata = function () { v.classList.remove('fade'); };
    }, 200);
  }
  function renderPlay(silent) {
    var p = T.play[playIndex];
    $('#playNo').textContent = '0' + (playIndex + 1);
    $('#playTitle').textContent = p.title;
    $('#playDesc').textContent = p.desc;
    $('#playPoints').innerHTML = p.points.map(function (t) { return '<li>' + t + '</li>'; }).join('');
    $$('.play-tab').forEach(function (t, i) { t.classList.toggle('on', i === playIndex); });
    var txt = $('.play-text');
    txt.classList.remove('swap'); void txt.offsetWidth; txt.classList.add('swap');
    var v = $('#playVideo');
    if (!silent || v.getAttribute('src')) loadPlay();
  }

  /* ---------------- gallery & lightbox ---------------- */
  function buildGallery() {
    var g = $('#gallery'); g.innerHTML = '';
    SHOTS.forEach(function (s, i) {
      var b = document.createElement('button');
      b.className = 'shot';
      b.innerHTML = '<img src="' + shotSrc(i) + '" alt="' + T.shots[i] + '" loading="lazy"><span>' + T.shots[i] + '</span>';
      b.addEventListener('click', function () { openLb(i); });
      g.appendChild(b);
    });
  }
  var gal = $('#gallery');
  function galStep(d) { var s = gal.querySelector('.shot'); gal.scrollBy({ left: d * (s ? s.offsetWidth + 18 : 400), behavior: 'smooth' }); }
  $('#galPrev').addEventListener('click', function () { galStep(-1); });
  $('#galNext').addEventListener('click', function () { galStep(1); });

  var lb = $('#lightbox');
  function showLb() { $('#lbImg').src = shotSrc(shotIndex); $('#lbImg').alt = T.shots[shotIndex]; }
  function openLb(i) { shotIndex = i; showLb(); lb.hidden = false; document.body.style.overflow = 'hidden'; }
  function closeLb() { lb.hidden = true; document.body.style.overflow = ''; }
  function lbStep(d) { shotIndex = (shotIndex + d + SHOTS.length) % SHOTS.length; showLb(); }
  $('#lbX').addEventListener('click', closeLb);
  $('#lbPrev').addEventListener('click', function () { lbStep(-1); });
  $('#lbNext').addEventListener('click', function () { lbStep(1); });
  lb.addEventListener('click', function (e) { if (e.target === lb) closeLb(); });

  /* ---------------- video modal ---------------- */
  var modal = $('#modal'), mv = $('#modalVideo'), hv = $('#heroBgVid'), hls = null, playToken = 0, hlsLib = null;
  function loadHlsLib() {
    if (hlsLib) return hlsLib;
    hlsLib = new Promise(function (ok, fail) {
      if (window.Hls) return ok(window.Hls);
      var s = document.createElement('script');
      s.src = 'js/hls.min.js';
      s.onload = function () { window.Hls ? ok(window.Hls) : fail(); };
      s.onerror = fail;
      document.head.appendChild(s);
    });
    return hlsLib;
  }
  function stopModalVideo() {
    playToken++;
    if (hls) { hls.destroy(); hls = null; }
    mv.pause(); mv.removeAttribute('src'); mv.load();
  }
  function playFile(src, token) {
    if (token !== playToken) return;
    if (hls) { hls.destroy(); hls = null; }
    mv.src = src;
    mv.play().catch(function () {});
  }
  function playStream(hlsUrl, mp4Url) {
    stopModalVideo();
    var token = playToken, started = false;
    var fallback = function () { if (!started && token === playToken) { started = true; playFile(mp4Url, token); } };
    // 8 秒内没出画面（Steam 连不上 / 被墙）就回退本地文件
    var timer = setTimeout(fallback, 8000);
    mv.addEventListener('loadeddata', function once() { mv.removeEventListener('loadeddata', once); if (token === playToken) { started = true; clearTimeout(timer); } });
    var native = function () {                                       // iOS Safari 等：浏览器原生 HLS
      if (!mv.canPlayType('application/vnd.apple.mpegurl')) { clearTimeout(timer); return fallback(); }
      mv.src = hlsUrl;
      mv.onerror = function () { clearTimeout(timer); fallback(); };
      mv.play().catch(function () {});
    };
    // 电脑上优先用 hls.js：先从 720p 起播保证流畅，带宽足够时再由 ABR 自动升档
    loadHlsLib().then(function (Hls) {
      if (token !== playToken) return;
      if (!Hls.isSupported()) return native();
      hls = new Hls({ capLevelToPlayerSize: true, abrEwmaDefaultEstimate: 3000000, abrBandWidthUpFactor: 0.8 });
      hls.on(Hls.Events.ERROR, function (e, d) { if (d.fatal) { clearTimeout(timer); fallback(); } });
      hls.on(Hls.Events.MANIFEST_PARSED, function (e, d) {
        var start = -1;
        d.levels.forEach(function (lv, i) { if (lv.height <= 720 && (start < 0 || lv.height > d.levels[start].height)) start = i; });
        if (start < 0) { start = 0; d.levels.forEach(function (lv, i) { if (lv.height < d.levels[start].height) start = i; }); }
        hls.startLevel = start;
        hls.startLoad();
        mv.play().catch(function () {});
      });
      hls.attachMedia(mv);
      hls.loadSource(hlsUrl);
    }, native);
  }
  function playModal(key, l) {
    var v = VIDEOS[key];
    if (v.langs.indexOf(l) < 0) l = v.langs.indexOf(lang) >= 0 ? lang : (lang === 'ja' ? 'en' : v.langs[0]);
    mv.poster = v.poster(l);
    mv.onerror = null;
    playStream(v.hls[l], v.mp4[l]);
    var box = $('#modalLangs');
    box.innerHTML = v.langs.map(function (x) {
      return '<button data-vl="' + x + '" class="' + (x === l ? 'on' : '') + '">' + T.videoLangs[x] + '</button>';
    }).join('') + (key === 'pv' ? '<small>' + T.pvNote + '</small>' : '');
    $$('button', box).forEach(function (b) { b.addEventListener('click', function () { playModal(key, b.getAttribute('data-vl')); }); });
  }
  function openModal(key) {
    if (!hv.paused) { hv.pause(); hv.dataset.resume = '1'; }
    modal.hidden = false; document.body.style.overflow = 'hidden';
    playModal(key, lang === 'ja' && key === 'pv' ? 'en' : lang);
  }
  function closeModal() {
    mv.onerror = null;
    stopModalVideo();
    modal.hidden = true; document.body.style.overflow = '';
    if (hv.dataset.resume) { delete hv.dataset.resume; hv.play().catch(function () {}); }
  }
  $$('[data-play]').forEach(function (b) { b.addEventListener('click', function () { openModal(b.getAttribute('data-play')); }); });
  $('#modalX').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!modal.hidden) closeModal(); if (!lb.hidden) closeLb(); }
    if (!lb.hidden && e.key === 'ArrowLeft') lbStep(-1);
    if (!lb.hidden && e.key === 'ArrowRight') lbStep(1);
  });

  setLang(pickLang());
})();
