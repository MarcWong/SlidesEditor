/* CAI Slide Template (HTML) — runtime.
   Expands section/subsection/appendix markers, adds frame title bars, progress
   bars and footers, scales the 1600×900 canvas, and handles navigation.
   CAISlides.build(deckEl) only decorates (used by the editor); the page
   auto-initialises when it contains a .deck without data-manual. */
(function () {
  const W = 1600, H = 900;

  /* ---- Readable coloured text across templates ----
     Text coloured for one template's title bar can vanish on another's (a
     pastel picked for CAI's blue bar on LOCCI's light header). Where such
     text has less than 3:1 contrast with its background, a CSS rule shows a
     darker or lighter shade of the same hue instead. Only rules are added, so
     the deck keeps its colours and switching back restores them.
     Backgrounds per template; keep in sync with cai-slides.css. */
  const SURFACES = {
    cai:   { '.frametitle': '#004191', '.standout': '#2BA0B0' },
    blank: { '.frametitle': '#FFFFFF', '.standout': '#FFFFFF' },
    locci: { '.frametitle': '#E8ECEF', '.standout': '#0B1620' }
  };
  const toneRules = new Set();
  const rgbOf = c => {
    let m = /^#?([0-9a-f]{6})$/i.exec(c);
    if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
    m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(c);
    return m ? [+m[1], +m[2], +m[3]] : null;
  };
  const lum = rgb => {
    const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function hsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function rgbFromHsl([h, s, l]) {
    const f = n => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
  }
  // A shade of rgb with at least 4.5:1 contrast against bg
  function readable(rgb, bg) {
    const [h, s] = hsl(rgb);
    let l = hsl(rgb)[2], out = rgb;
    const step = lum(bg) > 0.4 ? -0.02 : 0.02;
    while (contrast(out, bg) < 4.5 && l > 0 && l < 1) {
      l = Math.max(0, Math.min(1, l + step));
      out = rgbFromHsl([h, s, l]);
    }
    return '#' + out.map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function addToneRules(deck, theme) {
    const surfaces = SURFACES[theme];
    if (!surfaces) return;
    const fresh = [];
    for (const [sel, bgHex] of Object.entries(surfaces)) {
      const bg = rgbOf(bgHex);
      const scope = sel === '.standout' ? `.slide.theme-${theme}.standout` : `.slide.theme-${theme} ${sel}`;
      deck.querySelectorAll(`.slide${sel === '.standout' ? '.standout' : ' ' + sel} [style*="color" i]`).forEach(el => {
        const m = /(?:^|;)\s*color\s*:\s*([^;!]+)/i.exec(el.getAttribute('style') || '');
        const rgb = m && rgbOf(el.style.color);
        if (!rgb || contrast(rgb, bg) >= 3) return;
        const rule = `${scope} [style*="${m[1].trim().replace(/["\\]/g, '\\$&')}" i] { color: ${readable(rgb, bg)} !important; }`;
        if (!toneRules.has(rule)) { toneRules.add(rule); fresh.push(rule); }
      });
    }
    if (!fresh.length || typeof document === 'undefined') return;
    let st = document.getElementById('cai-tone');
    if (!st) {
      st = document.createElement('style');
      st.id = 'cai-tone';
      document.head.appendChild(st);
    }
    st.textContent = [...toneRules].join('\n');
  }

  /* ---- Decorate a .deck element; returns its slides ---- */
  function build(deck) {
    const footerText = deck.dataset.footer || '';
    // data-logo="" means no title-bar logo; data-theme picks a template's styles
    const logo = deck.hasAttribute('data-logo') ? deck.dataset.logo : 'figures/cai_logo_small_white.svg';
    const theme = deck.dataset.theme || 'cai';
    const outlineTitle = deck.dataset.outlineTitle || 'Outline';
    const autoOutline = deck.dataset.outline !== 'false';

    // 1. Collect sections (for the ToC)
    const sections = [];
    for (const el of deck.children) {
      if (el.matches('.section')) {
        sections.push({ title: el.dataset.title, toc: el.dataset.toc || el.dataset.title, subs: [] });
      } else if (el.matches('.subsection') && sections.length) {
        sections[sections.length - 1].subs.push(el.dataset.toc || el.dataset.title);
      }
    }

    function tocHTML(current) {
      return '<ul class="toc">' + sections.map((s, i) =>
        `<li class="${current >= 0 && i !== current ? 'shaded' : ''}">${s.toc}` +
        (s.subs.length ? '<ul>' + s.subs.map(t => `<li>${t}</li>`).join('') + '</ul>' : '') +
        '</li>').join('') + '</ul>';
    }

    // 2. Replace markers with generated slides (data-hidden: listed in the
    //    outline, but no slide of its own)
    let secIdx = -1, inAppendix = false;
    for (const el of [...deck.children]) {
      const mark = s => {
        if (el.hasAttribute('data-appendix')) s.classList.add('appendix');
        if (el.hasAttribute('data-skip')) s.classList.add('skip');
      };
      if (el.matches('.section, .subsection') && el.hasAttribute('data-hidden')) {
        if (el.matches('.section')) secIdx++;
        el.remove();
      } else if (el.matches('.section')) {
        secIdx++;
        if (autoOutline) {
          const s = document.createElement('section');
          s.className = 'slide';
          s.innerHTML = `<h2>${el.dataset.outlineTitle || outlineTitle}</h2><div class="content">${tocHTML(secIdx)}</div>`;
          mark(s);
          el.replaceWith(s);
        } else el.remove();
      } else if (el.matches('.subsection')) {
        const s = document.createElement('section');
        s.className = 'slide section-page';
        const secTitle = secIdx >= 0 ? sections[secIdx].title : '';
        s.innerHTML = `<div class="box"><h2>${secTitle}</h2>` +
          `<div class="bar"><i></i></div><h3>${el.dataset.title}</h3></div>`;
        mark(s);
        el.replaceWith(s);
      } else if (el.matches('.appendix:not(.slide)')) {   // old-style marker: all later slides unnumbered
        inAppendix = true;
        el.remove();
      } else if (el.matches('.slide') && inAppendix) {
        el.classList.add('appendix');
      }
    }
    // <div class="toc-here"></div> inside a slide → full table of contents
    deck.querySelectorAll('.toc-here').forEach(el => { el.outerHTML = tocHTML(-1); });

    // 3. Decorate slides. Slides with .appendix are unnumbered: no page number,
    //    no progress bar, and the other slides are numbered as if they weren't there.
    //    .skip (a hidden slide shown in the editor) is numbered the same way.
    const slides = [...deck.querySelectorAll(':scope > .slide')];
    const unnumbered = s => s.matches('.appendix, .skip');
    const mainCount = slides.filter(s => !unnumbered(s)).length || 1;
    let pageNo = 0;

    slides.forEach(s => {
      s.classList.add('theme-' + theme);
      if (!unnumbered(s)) pageNo++;
      const frac = Math.min(1, pageNo / mainCount) * 100 + '%';
      const special = s.matches('.title-slide, .standout, .section-page');
      const h2 = s.querySelector(':scope > h2');
      if (!special && h2) {
        const bar = document.createElement('div');
        bar.className = 'frametitle';
        bar.innerHTML = '<span></span>' + (logo ? `<img src="${logo}" alt="">` : '');
        bar.firstChild.replaceWith(h2);
        const prog = document.createElement('div');
        prog.className = 'progress';
        prog.innerHTML = `<i style="width:${frac}"></i>`;
        s.prepend(bar, prog);
        // Wrap loose content in .content if the author didn't
        if (!s.querySelector(':scope > .content')) {
          const c = document.createElement('div');
          c.className = 'content';
          [...s.childNodes].slice(2).forEach(n => c.appendChild(n));
          s.appendChild(c);
        }
      }
      const sb = s.querySelector('.section-page .bar > i');
      if (sb) sb.style.width = frac;
      if (!special && !unnumbered(s)) {
        const f = document.createElement('div');
        f.className = 'footline';
        f.innerHTML = `<span>${footerText}</span><span class="pageno">${pageNo}</span>`;
        s.appendChild(f);
      }
    });

    addToneRules(deck, theme);
    deck.querySelectorAll('[data-today]').forEach(el => {
      el.textContent = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    });
    return slides;
  }

  /* ---- Printing / PDF: each video prints as its first frame ----
     A printed <video> is often blank, so every video gets a canvas beside it
     with its first frame, shown only in print. A separate muted copy of the
     video loads the frame, so the one on the slide is left alone. */
  function videoFrames(root) {
    return Promise.all([...root.querySelectorAll('.el-video video')].map(v => {
      if (v.dataset.frame) return null;          // drawn already
      return new Promise(resolve => {
        const copy = document.createElement('video');
        copy.muted = true;
        copy.preload = 'auto';
        copy.playsInline = true;
        let timer;
        const finish = () => {
          clearTimeout(timer);
          copy.removeAttribute('src');
          copy.load();                           // stop downloading the rest
          resolve();
        };
        copy.addEventListener('loadeddata', () => {
          if (copy.videoWidth) {
            const c = document.createElement('canvas');
            c.className = 'video-frame';
            c.width = copy.videoWidth;
            c.height = copy.videoHeight;
            c.getContext('2d').drawImage(copy, 0, 0);
            c.style.objectFit = v.style.objectFit || 'contain';
            v.after(c);
            v.dataset.frame = '1';
          }
          finish();
        }, { once: true });
        copy.addEventListener('error', finish, { once: true });
        timer = setTimeout(finish, 20000);       // a video that will not load prints blank
        copy.src = v.currentSrc || v.getAttribute('src');
      });
    }));
  }

  /* ---- Presentation mode: scaling + navigation ---- */
  function init(deck) {
    const slides = build(deck);

    function fit() {
      const s = Math.min(window.innerWidth / W, window.innerHeight / H);
      deck.style.setProperty('--scale', s);
    }
    window.addEventListener('resize', fit);
    fit();

    const hud = document.createElement('div');
    hud.className = 'hud';
    document.body.appendChild(hud);

    let cur = 0;
    const frags = s => [...s.querySelectorAll('.fragment')];

    function show(i, fragState) {
      cur = Math.max(0, Math.min(slides.length - 1, i));
      slides.forEach((s, k) => {
        s.classList.toggle('active', k === cur);
        s.querySelectorAll('video').forEach(v => {
          if (k !== cur) v.pause();
          else if (v.autoplay) { v.currentTime = 0; v.play().catch(() => {}); }
        });
      });
      const f = frags(slides[cur]);
      f.forEach((el, k) => el.classList.toggle('visible', fragState === 'all' || k < (fragState || 0)));
      hud.textContent = `${cur + 1} / ${slides.length}  ·  ←/→ navigate · O overview · F fullscreen · Shift+P print`;
      if (location.hash !== '#' + (cur + 1)) history.replaceState(null, '', '#' + (cur + 1));
    }
    function next() {
      const hidden = frags(slides[cur]).filter(el => !el.classList.contains('visible'));
      if (hidden.length) hidden[0].classList.add('visible');
      else if (cur < slides.length - 1) show(cur + 1, 0);
    }
    function prev() {
      const shown = frags(slides[cur]).filter(el => el.classList.contains('visible'));
      if (shown.length) shown[shown.length - 1].classList.remove('visible');
      else if (cur > 0) show(cur - 1, 'all');
    }
    function toggleOverview(force) {
      const on = document.body.classList.toggle('overview', force);
      if (on) slides[cur].scrollIntoView({ block: 'center' });
    }

    // Print (or save as PDF) once fonts and video frames are ready
    async function printDeck() {
      hud.textContent = 'Preparing to print…';
      await Promise.all([document.fonts && document.fonts.ready, videoFrames(deck)]);
      window.print();
    }
    CAISlides.print = printDeck;

    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'p') {   // the browser's own print
        e.preventDefault();
        printDeck();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(k)) { e.preventDefault(); next(); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); prev(); }
      else if (k === 'Home') show(0, 0);
      else if (k === 'End') show(slides.length - 1, 0);
      else if (k === 'o' || k === 'O') toggleOverview();
      else if (k === 'Escape') toggleOverview(false);
      else if (k === 'f' || k === 'F') {
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      } else if (k === 'P') printDeck();
    });

    deck.addEventListener('click', e => {
      if (document.body.classList.contains('overview')) {
        const s = e.target.closest('.slide');
        if (s) { show(slides.indexOf(s), 'all'); toggleOverview(false); }
      }
    });

    let tx = null;
    document.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
    document.addEventListener('touchend', e => {
      if (tx === null) return;
      const dx = e.changedTouches[0].clientX - tx;
      if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
      tx = null;
    });

    window.addEventListener('hashchange', () => {
      const n = parseInt(location.hash.slice(1), 10);
      if (n && n - 1 !== cur) show(n - 1, 0);
    });
    window.addEventListener('beforeprint', () => slides.forEach(s => s.classList.add('active')));
    window.addEventListener('afterprint', () => show(cur, 'all'));

    show((parseInt(location.hash.slice(1), 10) || 1) - 1, 0);
  }

  window.CAISlides = { build, init, W, H };
  const d = document.querySelector('.deck');
  if (d && !d.hasAttribute('data-manual')) init(d);
})();
