/* CAI slide editor — vanilla JS, no build step. */
(() => {
  const R = window.CAIRender;
  const W = 1600, H = 900, HEADER = 103, FOOT = 850;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const IO = window.CAIIO;
  const deckName = new URLSearchParams(location.search).get('deck') || 'default';
  const openDeck = name => { location.search = '?deck=' + encodeURIComponent(name); };
  let Store;   // set at boot: the server's data/ folder or this browser's storage (store.js)

  const stage = $('#stage'), area = $('#canvasArea'), thumbs = $('#thumbs'), panel = $('#panel');
  let deck, cur = 0, scale = 1, slidesDom = [];
  // Selected elements of the current slide; selId is set only when exactly one is selected
  let selIds = [], selId = null;
  const setSel = ids => { selIds = ids; selId = ids.length === 1 ? ids[0] : null; };
  const selectedEls = () => selIds.map(findEl).filter(Boolean);
  let undoStack = [], redoStack = [];

  /* ================= Helpers ================= */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const curSlide = () => deck.slides[cur];
  const hasElements = s => Array.isArray(s.elements);
  const findEl = id => (curSlide().elements || []).find(e => e.id === id);
  const elNode = id => stage.querySelector(`.el[data-id="${CSS.escape(id)}"]`);
  const t = s => I18N.t(s);
  const plain = h => String(h || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
  const isFormField = a => !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  // Section / subsection slides are generated, so they cannot hold elements
  function canHoldElements() {
    if (hasElements(curSlide())) return true;
    toast(t('章节 / 小节页不能放置元素，请换到内容页'));
    return false;
  }
  // Follow the pointer until release: onMove(ev) on every move, onUp() once at the end
  function trackPointer(onMove, onUp) {
    const up = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      onUp();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
  }

  // Screen-reader announcement: ariaNotify where available, else the live region
  function announce(msg) {
    if ('ariaNotify' in document) return document.ariaNotify(msg);
    const live = $('#announce');
    live.textContent = '';
    requestAnimationFrame(() => { live.textContent = msg; });
  }
  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('#toast');
    t.textContent = msg;
    if (!t.matches(':popover-open')) t.showPopover();
    announce(msg);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.hidePopover(), ms);
  }
  function status(msg, err) {
    const s = $('#status');
    s.textContent = msg; s.classList.toggle('err', !!err); s.classList.remove('saved');
    if (err) announce(msg);
  }

  /* ================= Persistence ================= */
  let saveTimer = null, dirty = false;
  const showSaveState = () => { status(dirty ? t('未保存…') : t('已保存')); $('#status').classList.toggle('saved', !dirty); };
  function scheduleSave() {
    dirty = true; showSaveState();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 600);
  }
  async function save() {
    clearTimeout(saveTimer);
    try {
      await Store.save(deckName, deck);
      dirty = false; showSaveState();
    } catch (e) { status(t('保存失败：') + e.message, true); }
  }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= Undo / change ================= */
  // Write the text of a focused editable straight into the data model
  function commitPendingEdits() {
    const a = document.activeElement;
    if (!a || !stage.contains(a) || !a.isContentEditable) return;
    if (a.matches('.el-inner')) {
      const el = findEl(a.closest('.el').dataset.id);
      if (el) el.html = a.innerHTML;
    } else if (a.dataset.field) {
      const obj = fieldTarget(a);
      if (obj) obj[a.dataset.field] = fieldValue(a);
    }
    a.dataset.orig = a.innerHTML;
  }
  function change(fn) {
    undoStack.push(JSON.stringify(deck));
    if (undoStack.length > 200) undoStack.shift();
    redoStack = [];
    commitPendingEdits();
    fn();
    refresh();
    scheduleSave();
  }
  // Move one snapshot from one history stack to the other
  function restore(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(deck));
    deck = JSON.parse(from.pop());
    refresh(); scheduleSave();
  }
  const undo = () => restore(undoStack, redoStack);
  const redo = () => restore(redoStack, undoStack);

  /* ================= Rendering ================= */
  function refresh() {
    cur = clamp(cur, 0, deck.slides.length - 1);
    setSel(selIds.filter(id => findEl(id)));
    const root = document.createElement('div');
    root.className = 'deck';
    root.setAttribute('data-manual', '');
    Object.assign(root.dataset, R.deckData(deck));
    root.innerHTML = CAIStore.withMedia(Store, R.deckMarkup(deck, true));
    slidesDom = CAISlides.build(root);
    renderThumbs();
    renderCanvas();
    renderPanel();
    updateToolbar();
  }

  // Slide types in the same order and wording as the "New slide" menu in index.html
  const SLIDE_TYPES = [['title', '标题页'], ['section', '章节页'], ['subsection', '小节页'], ['content', '内容页'], ['standout', '感谢页']];
  const TYPE_LABEL = Object.fromEntries(SLIDE_TYPES.filter(([k]) => k !== 'content'));   // thumbnail badges

  const EYE = '<svg class="icon sm" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4l16 16"/></svg>';

  function renderThumbs() {
    thumbs.replaceChildren(...slidesDom.map((sd, i) => {
      const s = deck.slides[i];
      const th = document.createElement('div');
      th.className = 'thumb' + (i === cur ? ' current' : '');
      th.draggable = true;
      th.dataset.index = i;
      th.innerHTML = `<div class="tnum">${i + 1}</div><div class="tbox"><div class="tscale"></div></div>` +
        '<div class="tacts">' +
        `<button type="button" data-tact="hide" class="${s.hidden ? 'on' : ''}" aria-pressed="${!!s.hidden}" title="${s.hidden ? '取消隐藏' : '隐藏此页（预览和导出时跳过）'}">${EYE}</button>` +
        '<button type="button" data-tact="dup" title="复制此页"><svg class="icon sm" aria-hidden="true"><use href="#i-copy"/></svg></button>' +
        '<button type="button" data-tact="del" title="删除此页"><svg class="icon sm" aria-hidden="true"><use href="#i-trash"/></svg></button></div>';
      if (s.hidden) th.classList.add('is-hidden');
      const clone = sd.cloneNode(true);
      clone.classList.add('active');
      clone.querySelectorAll('video').forEach(v => {
        const ph = document.createElement('div'); ph.className = 'video-ph'; v.replaceWith(ph);
      });
      clone.querySelectorAll('[data-field]').forEach(n => n.removeAttribute('data-field'));
      th.querySelector('.tscale').appendChild(clone);
      const label = TYPE_LABEL[s.type] || '';
      if (label) th.insertAdjacentHTML('beforeend', `<span class="badge">${label}</span>`);
      if (s.appendix) {
        th.insertAdjacentHTML('beforeend', `<span class="badge app" style="left:${label ? 78 : 30}px">不编号</span>`);
      }
      return th;
    }));
    I18N.apply(thumbs);
    const c = thumbs.querySelector('.current');
    if (c) c.scrollIntoView({ block: 'nearest' });
  }

  function renderCanvas() {
    const sd = slidesDom[cur];
    sd.classList.add('active');
    stage.replaceChildren(sd);
    hookGeneratedFields(sd, curSlide());
    sd.querySelectorAll('[data-field]').forEach(n => {
      n.contentEditable = 'true';
      n.spellcheck = false;
      n.dataset.orig = n.innerHTML;
    });
    sd.querySelectorAll('video').forEach(v => { v.autoplay = false; v.pause(); });
    sd.querySelectorAll('a').forEach(a => a.addEventListener('click', e => e.preventDefault()));
    markSelection();
    const s = curSlide();
    $('#canvasNote').textContent =
      s.type === 'section' ? '章节页：Outline 自动生成，点击标题或当前章节名即可编辑' :
      s.type === 'subsection' ? '小节页：点击章节 / 小节标题即可编辑' :
      '双击文本框编辑 · 拖拽移动 · 拖动控制点缩放 · 拖入图片/视频文件即可插入';
    I18N.apply($('#canvasNote'));
  }

  function fitStage() {
    const r = area.getBoundingClientRect(), pad = 28;
    scale = Math.max(0.05, Math.min((r.width - pad * 2) / W, (r.height - pad * 2 - 20) / H));
    stage.style.transform = `scale(${scale})`;
    stage.style.left = (r.width - W * scale) / 2 + 'px';
    stage.style.top = (r.height - 20 - H * scale) / 2 + 'px';
    stage.style.setProperty('--inv', 1 / scale);
  }
  new ResizeObserver(fitStage).observe(area);

  /* ================= Selection ================= */
  function markSelection() {
    $$('.el.selected', stage).forEach(n => {
      n.classList.remove('selected');
      n.querySelectorAll('.handle').forEach(h => h.remove());
    });
    selIds.forEach(id => { const m = elNode(id); if (m) m.classList.add('selected'); });
    const n = selId && elNode(selId);      // resize handles only for a single element
    if (!n) return;
    for (const d of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
      const h = document.createElement('div');
      h.className = 'handle ' + d; h.dataset.dir = d;
      n.appendChild(h);
    }
  }
  function select(ids) {
    setSel(ids == null ? [] : [].concat(ids));
    markSelection(); renderPanel(); updateToolbar();
  }

  /* ================= Snapping ================= */
  function snapLines(except) {
    const xs = [0, 100, W / 2, W - 100, W], ys = [0, HEADER, (HEADER + FOOT) / 2, H / 2, FOOT, H];
    for (const o of curSlide().elements || []) {
      if (except.includes(o.id)) continue;
      xs.push(o.x, o.x + o.w / 2, o.x + o.w);
      ys.push(o.y, o.y + o.h / 2, o.y + o.h);
    }
    return { xs, ys };
  }
  function snapAxis(pos, size, lines, offsets) {
    const T = 7 / scale;
    let best = null;
    for (const off of offsets) for (const L of lines) {
      const d = L - (pos + off);
      if (Math.abs(d) <= T && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, L };
    }
    return best ? [pos + best.d, best.L] : [pos, null];
  }
  function showGuides(gx, gy) {
    clearGuides();
    if (gx != null) stage.insertAdjacentHTML('beforeend', `<div class="guide v" style="left:${gx}px"></div>`);
    if (gy != null) stage.insertAdjacentHTML('beforeend', `<div class="guide h" style="top:${gy}px"></div>`);
  }
  const clearGuides = () => $$('.guide', stage).forEach(g => g.remove());

  /* ================= Drag / resize ================= */
  // Move the selected elements together, snapping their bounding box.
  // A click without movement on one of several selected elements selects just that one.
  function startDrag(e, clicked) {
    const els = selectedEls(), nodes = els.map(el => elNode(el.id));
    const box = bounds(els);
    const sx = e.clientX, sy = e.clientY;
    const lines = snapLines(selIds);
    let moved = false, dx = 0, dy = 0;
    const move = ev => {
      const mx = (ev.clientX - sx) / scale, my = (ev.clientY - sy) / scale;
      if (!moved && Math.hypot(mx, my) * scale < 3) return;
      moved = true;
      let nx = box.x + mx, ny = box.y + my, gx = null, gy = null;
      if (!ev.altKey) {
        [nx, gx] = snapAxis(nx, box.w, lines.xs, [0, box.w / 2, box.w]);
        [ny, gy] = snapAxis(ny, box.h, lines.ys, [0, box.h / 2, box.h]);
      }
      dx = Math.round(nx - box.x); dy = Math.round(ny - box.y);
      showGuides(gx, gy);
      els.forEach((el, i) => { nodes[i].style.left = el.x + dx + 'px'; nodes[i].style.top = el.y + dy + 'px'; });
      if (els.length === 1) updateGeomInputs(els[0].x + dx, els[0].y + dy, els[0].w, els[0].h);
    };
    trackPointer(move, () => {
      clearGuides();
      if (moved) { if (dx || dy) change(() => els.forEach(el => { el.x += dx; el.y += dy; })); }
      else if (clicked && selIds.length > 1) select(clicked);
    });
  }
  function bounds(els) {
    const x = Math.min(...els.map(e => e.x)), y = Math.min(...els.map(e => e.y));
    return { x, y, w: Math.max(...els.map(e => e.x + e.w)) - x, h: Math.max(...els.map(e => e.y + e.h)) - y };
  }

  // Drag on an empty part of the canvas to draw a selection box; elements fully
  // inside it are selected (Shift / ⌘ adds them to the current selection)
  function startMarquee(e) {
    const keep = e.shiftKey || e.metaKey || e.ctrlKey ? selIds.slice() : [];
    const a = area.getBoundingClientRect(), st = stage.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'marquee';
    let shown = false;
    const move = ev => {
      const x1 = Math.min(e.clientX, ev.clientX), y1 = Math.min(e.clientY, ev.clientY);
      const x2 = Math.max(e.clientX, ev.clientX), y2 = Math.max(e.clientY, ev.clientY);
      if (!shown && Math.hypot(x2 - x1, y2 - y1) < 4) return;
      if (!shown) { area.appendChild(box); shown = true; }
      Object.assign(box.style, { left: x1 - a.left + 'px', top: y1 - a.top + 'px', width: x2 - x1 + 'px', height: y2 - y1 + 'px' });
      // the same rectangle in slide coordinates
      const r = { x1: (x1 - st.left) / scale, y1: (y1 - st.top) / scale, x2: (x2 - st.left) / scale, y2: (y2 - st.top) / scale };
      const inside = (curSlide().elements || [])
        .filter(o => o.x >= r.x1 && o.y >= r.y1 && o.x + o.w <= r.x2 && o.y + o.h <= r.y2).map(o => o.id);
      select([...new Set([...keep, ...inside])]);
    };
    if (!keep.length && selIds.length) select(null);
    trackPointer(move, () => box.remove());
  }

  function startResize(e, id, dir) {
    const el = findEl(id), node = elNode(id);
    const sx = e.clientX, sy = e.clientY;
    const o = { x: el.x, y: el.y, w: el.w, h: el.h }, ratio = o.w / o.h;
    const lines = snapLines([id]);
    let g = { ...o };
    const move = ev => {
      const dx = (ev.clientX - sx) / scale, dy = (ev.clientY - sy) / scale;
      let { x, y, w, h } = o;
      let gx = null, gy = null;
      if (dir.includes('e')) { w = o.w + dx; if (!ev.altKey) { let r; [r, gx] = snapAxis(x + w, 0, lines.xs, [0]); w = r - x; } }
      if (dir.includes('w')) { x = o.x + dx; if (!ev.altKey) [x, gx] = snapAxis(x, 0, lines.xs, [0]); w = o.x + o.w - x; }
      if (dir.includes('s')) { h = o.h + dy; if (!ev.altKey) { let r; [r, gy] = snapAxis(y + h, 0, lines.ys, [0]); h = r - y; } }
      if (dir.includes('n')) { y = o.y + dy; if (!ev.altKey) [y, gy] = snapAxis(y, 0, lines.ys, [0]); h = o.y + o.h - y; }
      const keep = dir.length === 2 && ((el.type !== 'text') !== ev.shiftKey);
      if (keep) {
        if (w / o.w > h / o.h) h = w / ratio; else w = h * ratio;
        if (dir.includes('w')) x = o.x + o.w - w;
        if (dir.includes('n')) y = o.y + o.h - h;
        gx = gy = null;
      }
      w = Math.max(20, w); h = Math.max(20, h);
      g = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
      showGuides(gx, gy);
      Object.assign(node.style, { left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px' });
      updateGeomInputs(g.x, g.y, g.w, g.h);
    };
    trackPointer(move, () => {
      clearGuides();
      if (g.x !== o.x || g.y !== o.y || g.w !== o.w || g.h !== o.h) change(() => Object.assign(el, g));
    });
  }

  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    // A pending hex value must be applied before this click changes the selection
    // (pointerdown runs before the browser moves focus out of the field)
    const act = document.activeElement;
    if (act && act.matches('.colorpick .hex') && !e.target.closest('.el.editing')) act.blur();
    const handle = e.target.closest('.handle');
    const n = e.target.closest('.el');
    if (n && n.classList.contains('editing') && !handle) return;   // let the caret move
    if (n) {
      e.preventDefault();
      const id = n.dataset.id;
      const a = document.activeElement;
      if (a && stage.contains(a) && a.isContentEditable) a.blur();   // may re-render
      if (handle) return startResize(e, id, handle.dataset.dir);
      if (e.shiftKey || e.metaKey || e.ctrlKey) {               // add to / remove from the selection
        select(selIds.includes(id) ? selIds.filter(x => x !== id) : [...selIds, id]);
        if (selIds.includes(id)) startDrag(e);
        return;
      }
      if (!selIds.includes(id)) select(id);
      startDrag(e, id);
    }
  });
  // Pointer down on empty canvas (on the slide or around it) starts a selection box
  area.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.el, [data-field], .canvas-note')) return;
    const a = document.activeElement;
    if (a && a !== document.body) a.blur();     // commit a text box, title or panel field first
    e.preventDefault();
    startMarquee(e);
  });

  /* ================= In-place text editing ================= */
  function startEdit(id, ev) {
    const n = elNode(id);
    if (!n || !n.classList.contains('el-text')) return;
    if (selId !== id) select(id);
    const inner = n.querySelector('.el-inner');
    n.classList.add('editing');
    inner.contentEditable = 'true';
    inner.spellcheck = false;
    inner.dataset.orig = inner.innerHTML;
    inner.focus();
    const sel = getSelection();
    const r = ev && caretAt(ev.clientX, ev.clientY);
    sel.removeAllRanges();
    if (r && inner.contains(r.startContainer)) sel.addRange(wordAt(r));
    else { const all = document.createRange(); all.selectNodeContents(inner); sel.addRange(all); }
    updateToolbar();
  }
  function caretAt(x, y) {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    const p = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
    if (!p) return null;
    const r = document.createRange();
    r.setStart(p.offsetNode, p.offset);
    return r;
  }
  // The word around a caret (Intl.Segmenter also splits Chinese into words)
  function wordAt(caret) {
    const node = caret.startContainer, i = caret.startOffset;
    if (node.nodeType !== 3 || !window.Intl || !Intl.Segmenter) return caret;
    const lang = /[\u4e00-\u9fff]/.test(node.data) ? 'zh' : undefined;
    for (const seg of new Intl.Segmenter(lang, { granularity: 'word' }).segment(node.data)) {
      const end = seg.index + seg.segment.length;
      if (i < end || end === node.data.length) {
        if (!seg.isWordLike) return caret;
        const r = document.createRange();
        r.setStart(node, seg.index); r.setEnd(node, end);
        return r;
      }
    }
    return caret;
  }
  // Section / subsection / outline pages are generated by the runtime, so their
  // text gets edit hooks here. data-plain fields store text, not HTML.
  function hookGeneratedFields(sd, s) {
    const hook = (n, key, sid, meta) => {
      if (!n) return;
      n.dataset.field = key;
      n.setAttribute('data-plain', '');
      if (sid) n.dataset.fieldSid = sid;
      if (meta) n.dataset.scope = 'meta';
    };
    // wrap an <li>'s leading text so it can be edited without its nested list
    const textOf = li => {
      const tn = li && li.firstChild;
      if (!tn || tn.nodeType !== 3) return null;
      const span = document.createElement('span');
      li.insertBefore(span, tn);
      span.appendChild(tn);
      return span;
    };
    if (s.type === 'subsection') {
      hook(sd.querySelector('.section-page h3'), 'title');
      const parent = deck.slides.slice(0, cur).reverse().find(x => x.type === 'section');
      if (parent) hook(sd.querySelector('.section-page h2'), 'title', parent.id);
    } else if (s.type === 'section') {
      hook(sd.querySelector('.frametitle h2'), 'outlineTitle');   // per outline page
      const li = sd.querySelector('.toc > li:not(.shaded)');
      hook(textOf(li), 'toc');
      // subsection entries of this section, in slide order
      const subs = [];
      for (const x of deck.slides.slice(cur + 1)) {
        if (x.type === 'section') break;
        if (x.type === 'subsection') subs.push(x);
      }
      if (li) $$(':scope > ul > li', li).forEach((sub, i) => { if (subs[i]) hook(textOf(sub), 'toc', subs[i].id); });
    }
  }
  function fieldTarget(n) {
    if (n.dataset.scope === 'meta') return deck.meta;
    if (n.dataset.fieldSid) return deck.slides.find(x => x.id === n.dataset.fieldSid);
    return curSlide();
  }
  const fieldValue = n => (n.hasAttribute('data-plain') ? n.textContent.trim() : cleanField(n.innerHTML));
  function cleanField(html) {
    return html.replace(/(<br\s*\/?>|\s|&nbsp;)+$/i, '').trim();
  }

  stage.addEventListener('dblclick', e => {
    const n = e.target.closest('.el');
    if (!n || n.classList.contains('editing')) return;   // while editing, the browser selects the word
    if (n.classList.contains('el-text')) startEdit(n.dataset.id, e);
    else replaceMedia();
  });

  stage.addEventListener('focusout', e => {
    const node = e.target;
    if (!stage.contains(node)) return;
    const toPicker = e.relatedTarget && e.relatedTarget.closest('.colorpick');
    if (node.matches('.el-inner') && node.isContentEditable) {
      if (!toPicker) endEdit(node);
    } else if (node.dataset.field && !toPicker) commitField(node);
  });
  // Titles and other slide fields (not data-plain) hold formatted text and can be coloured
  const richField = n => !!n && n.nodeType === 1 && n.matches('[data-field]:not([data-plain])') && stage.contains(n);
  let fieldEditing = null;                  // the slide field being edited, kept while the colour picker is used
  stage.addEventListener('focusin', e => {
    if (!richField(e.target)) return;
    fieldEditing = e.target;
    if (selIds.length) select(null);        // the slide panel's colour picker then applies to it
  });
  function commitField(node) {
    if (node === fieldEditing) fieldEditing = null;
    if (node.innerHTML === node.dataset.orig) return;
    const obj = fieldTarget(node), key = node.dataset.field, v = fieldValue(node);
    if (obj) change(() => { obj[key] = v; });
  }
  function endEdit(inner) {
    const n = inner.closest('.el');
    inner.contentEditable = 'false';
    n.classList.remove('editing');
    const html = inner.innerHTML;
    if (html !== inner.dataset.orig) {
      const el = findEl(n.dataset.id);
      change(() => { el.html = html; });
    } else updateToolbar();
  }
  stage.addEventListener('focusin', () => updateToolbar());

  /* ================= Elements ================= */
  function addElement(el) {
    if (!canHoldElements()) return;
    const s = curSlide();
    // cascade if something already sits at the same spot
    while (s.elements.some(o => o.x === el.x && o.y === el.y)) { el.x += 30; el.y += 30; }
    change(() => { s.elements.push(el); setSel([el.id]); });
  }
  function addText(html) {
    addElement(R.textEl({ x: 400, y: 380, w: 800, h: 140, valign: 'top', html: html || '<p>New text</p>' }));
  }

  async function upload(file) {
    status(`${t('上传')} ${file.name}…`);
    const src = await Store.upload(file);
    status(t('已上传'));
    return src;
  }
  function mediaSize(src, type) {
    src = Store.url(src);
    return new Promise(res => {
      const done = (w, h) => res(w && h ? [w, h] : (type === 'video' ? [1280, 720] : [800, 600]));
      if (type === 'image') {
        const img = new Image();
        img.onload = () => done(img.naturalWidth, img.naturalHeight);
        img.onerror = () => done();
        img.src = src;
      } else {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => done(v.videoWidth, v.videoHeight);
        v.onerror = () => done();
        v.src = src;
      }
      setTimeout(() => done(), 5000);
    });
  }
  function fitBox(nw, nh, at) {
    const k = Math.min(1, 1000 / nw, 600 / nh);
    const w = Math.round(nw * k), h = Math.round(nh * k);
    let x = at ? at.x - w / 2 : (W - w) / 2;
    let y = at ? at.y - h / 2 : HEADER + (FOOT - HEADER - h) / 2;
    return { x: Math.round(clamp(x, 0, W - w)), y: Math.round(clamp(y, 0, H - h)), w, h };
  }
  async function insertMedia(src, type, at) {
    const [nw, nh] = await mediaSize(src, type);
    const box = fitBox(nw, nh, at);
    const el = { id: R.uid(), type, ...box, src, fit: 'contain', fragment: false };
    if (type === 'image') el.alt = '';
    else Object.assign(el, { controls: true, autoplay: false, loop: false, muted: false });
    addElement(el);
  }
  async function insertFiles(files, at) {
    if (!canHoldElements()) return;
    for (const f of files) {
      const type = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : null;
      if (!type) { toast(t('不支持的文件类型：') + f.name); continue; }
      try {
        const src = await upload(f);
        await insertMedia(src, type, at);
        if (at) { at = { x: at.x + 30, y: at.y + 30 }; }
      } catch (e) { status(t('上传失败：') + e.message, true); }
    }
  }
  function pickFiles(accept, multiple, folder = false) {
    return new Promise(res => {
      const inp = $('#fileInput');
      inp.accept = accept; inp.multiple = multiple; inp.webkitdirectory = folder; inp.value = '';
      inp.onchange = () => res([...inp.files]);
      inp.click();
    });
  }
  async function replaceMedia() {
    const el = selId && findEl(selId);
    if (!el || el.type === 'text') return;
    const [f] = await pickFiles(el.type + '/*', false);
    if (!f) return;
    try {
      const src = await upload(f);
      change(() => { el.src = src; });
    } catch (e) { status(t('上传失败：') + e.message, true); }
  }

  function deleteEl() {
    const s = curSlide();
    change(() => { s.elements = s.elements.filter(e => !selIds.includes(e.id)); setSel([]); });
  }
  // Copies of elements (from this slide or the clipboard), offset and selected
  function duplicateEls(list) {
    if (!canHoldElements()) return;
    const copies = list.map(src => ({ ...structuredClone(src), id: R.uid(), x: src.x + 30, y: src.y + 30 }));
    change(() => { curSlide().elements.push(...copies); setSel(copies.map(c => c.id)); });
  }
  // Layer order of the selected elements; several move together and keep their order
  function reorderEl(where) {
    const s = curSlide(), on = e => selIds.includes(e.id);
    change(() => {
      const els = s.elements;
      if (where === 'front') s.elements = [...els.filter(e => !on(e)), ...els.filter(on)];
      else if (where === 'back') s.elements = [...els.filter(on), ...els.filter(e => !on(e))];
      else if (where === 'up') {
        for (let i = els.length - 2; i >= 0; i--) if (on(els[i]) && !on(els[i + 1])) [els[i], els[i + 1]] = [els[i + 1], els[i]];
      } else {
        for (let i = 1; i < els.length; i++) if (on(els[i]) && !on(els[i - 1])) [els[i], els[i - 1]] = [els[i - 1], els[i]];
      }
    });
  }

  /* ================= Slides ================= */
  function go(i) {
    const a = document.activeElement;
    if (a && stage.contains(a)) a.blur();
    cur = clamp(i, 0, deck.slides.length - 1);
    setSel([]);
    refresh();
  }
  function cloneSlide(s) {
    const c = structuredClone(s);
    c.id = R.uid();
    (c.elements || []).forEach(e => { e.id = R.uid(); });
    return c;
  }
  function addSlide(type) {
    change(() => { deck.slides.splice(cur + 1, 0, R.newSlide(type, R.templateOf(deck))); cur++; setSel([]); });
  }
  function dupSlide(i) {
    change(() => { deck.slides.splice(i + 1, 0, cloneSlide(deck.slides[i])); cur = i + 1; setSel([]); });
  }
  function delSlide(i) {
    if (deck.slides.length <= 1) return toast(t('至少保留一页'));
    change(() => {
      deck.slides.splice(i, 1);
      if (cur >= i && cur > 0) cur--;
      setSel([]);
    });
  }
  function moveSlide(from, to) {
    if (to === from || to === from + 1) return;
    change(() => {
      const [s] = deck.slides.splice(from, 1);
      const dest = to > from ? to - 1 : to;
      deck.slides.splice(dest, 0, s);
      cur = dest;
    });
  }
  function setSlideType(type) {
    const s = curSlide();
    if (s.type === type) return;
    if ((type === 'section' || type === 'subsection') && (s.elements || []).length &&
        !confirm(t('章节 / 小节页不能放置元素，转换后本页元素将被删除。继续？'))) { renderPanel(); return; }
    const n = R.newSlide(type, R.templateOf(deck));
    n.id = s.id;
    if (hasElements(n) && hasElements(s)) n.elements = s.elements;
    if (s.title && 'title' in n && type !== 'title') n.title = plain(s.title);
    if (s.toc && 'toc' in n) n.toc = s.toc;
    change(() => { deck.slides[cur] = n; });
  }

  // Thumbnail interactions
  let dragFrom = null;
  thumbs.addEventListener('click', e => {
    const th = e.target.closest('.thumb');
    if (!th) return;
    const i = +th.dataset.index;
    const act = e.target.closest('[data-tact]');
    if (act) {
      const a = act.dataset.tact;
      if (a === 'hide') change(() => { deck.slides[i].hidden = !deck.slides[i].hidden || undefined; });
      else a === 'dup' ? dupSlide(i) : delSlide(i);
      return;
    }
    if (i !== cur) go(i);
  });
  thumbs.addEventListener('dragstart', e => {
    dragFrom = +e.target.closest('.thumb').dataset.index;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/x-slide', String(dragFrom));
  });
  const clearDropMarks = () => $$('.thumb', thumbs).forEach(th => th.classList.remove('drop-before', 'drop-after'));
  // drop in the lower half of a thumbnail = after it
  const dropsAfter = (th, e) => { const r = th.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
  thumbs.addEventListener('dragover', e => {
    const th = dragFrom !== null && e.target.closest('.thumb');
    if (!th) return;
    e.preventDefault();
    clearDropMarks();
    th.classList.add(dropsAfter(th, e) ? 'drop-after' : 'drop-before');
  });
  thumbs.addEventListener('drop', e => {
    if (dragFrom === null) return;
    e.preventDefault();
    const th = e.target.closest('.thumb');
    if (th) moveSlide(dragFrom, +th.dataset.index + (dropsAfter(th, e) ? 1 : 0));
    clearDropMarks(); dragFrom = null;
  });
  thumbs.addEventListener('dragend', () => { clearDropMarks(); dragFrom = null; });

  /* ================= Right panel ================= */
  const KIND = { text: '文本框', image: '图片', video: '视频' };
  const val = v => R.esc(v == null ? '' : v);
  const options = (list, current) =>
    list.map(([v, l]) => `<option value="${v}" ${current === v ? 'selected' : ''}>${l}</option>`).join('');
  const seg = (key, cur, opts) => `<span class="seg">${opts.map(([v, l]) =>
    `<button type="button" data-set="${key}" data-val="${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${l}</button>`).join('')}</span>`;
  // Collapsible panel section; which sections are folded is remembered per browser
  const FOLD_KEY = 'cai-editor-folded';
  let folded = {};
  try { folded = JSON.parse(localStorage.getItem(FOLD_KEY)) || {}; } catch {}
  const group = (key, title, small, body) =>
    `<div class="pg${folded[key] ? ' folded' : ''}" data-group="${key}">
      <div class="pt" data-toggle><span class="pt-title"><span class="chev"></span>${title}</span>${small ? `<small>${small}</small>` : ''}</div>
      <div class="pbody">${body}</div></div>`;
  function toggleGroup(g) {
    const key = g.dataset.group;
    folded[key] = !folded[key];
    g.classList.toggle('folded', folded[key]);
    try { localStorage.setItem(FOLD_KEY, JSON.stringify(folded)); } catch {}
  }
  const chk = (bind, on, label) =>
    `<label class="chk"><input type="checkbox" data-bind="${bind}" ${on ? 'checked' : ''}> ${label}</label>`;

  function elementPanel(el) {
    let h = `<div class="grid4">
        <label>X<input type="number" data-bind="el.x" value="${el.x}"></label>
        <label>Y<input type="number" data-bind="el.y" value="${el.y}"></label>
        <label>宽<input type="number" data-bind="el.w" value="${el.w}"></label>
        <label>高<input type="number" data-bind="el.h" value="${el.h}"></label>
      </div>`;
    if (el.type === 'text') {
      h += `<div class="row"><label>字号</label><input type="number" min="8" max="200" data-bind="el.fontSize" value="${el.fontSize || 38}"></div>
        <div class="row"><label>水平对齐</label>${seg('align', el.align || 'left', [['left', '左'], ['center', '居中'], ['right', '右']])}</div>
        <div class="row"><label>垂直对齐</label>${seg('valign', el.valign || 'top', [['top', '上'], ['middle', '中'], ['bottom', '下']])}</div>
        <div class="row"><label>样式</label><select data-bind="el.variant">${options([['plain', '普通文本'],
          ['box', '灰色块 (block)'], ['example', '蓝色块 (example)'], ['alert', '橙色提示 (alert)'], ['caption', '注释 / 来源']], el.variant)}
        </select></div>
        ${colorPickerHTML('el')}`;
    } else {
      h += `<div class="row"><label>填充</label><select data-bind="el.fit">${options(
          [['contain', '完整显示'], ['cover', '裁切填满'], ['fill', '拉伸']], el.fit)}</select></div>
        <div class="row"><label>地址</label><input type="text" data-bind="el.src" value="${val(el.src)}"></div>`;
      if (el.type === 'image') h += `<div class="row"><label>替代文字</label><input type="text" data-bind="el.alt" value="${val(el.alt)}"></div>`;
      else h += chk('el.controls', el.controls !== false, '显示控制条') + chk('el.autoplay', el.autoplay, '进入此页自动播放（静音）') +
        chk('el.loop', el.loop, '循环播放') + chk('el.muted', el.muted, '静音');
      h += `<div class="btns"><button class="pbtn" data-act="replaceMedia">替换文件…</button>
        <button class="pbtn" data-act="naturalRatio">恢复原始比例</button></div>`;
    }
    h += `<div class="psub"><div class="psub-title">动画</div>` +
      chk('el.fragment', el.fragment, '逐步显示（点击后出现，按图层顺序）') + '</div>';
    h += orderButtons();
    return group('element', KIND[el.type], '', h);
  }
  const orderButtons = () => `<div class="psub"><div class="psub-title">层级</div><div class="order-btns">
      <button class="pbtn" data-act="front">置顶</button><button class="pbtn" data-act="up">上移</button>
      <button class="pbtn" data-act="back">置底</button><button class="pbtn" data-act="down">下移</button>
    </div></div>`;
  const multiPanel = () => group('element', '多个元素', `${selIds.length}`,
    '<div class="hint">拖动可一起移动；方向键微移，Delete 删除，⌘C / ⌘D 复制。</div>' + orderButtons());

  function slidePanel(s) {
    let h = `<div class="row"><label>类型</label><select data-act="slideType">${options(SLIDE_TYPES, s.type)}</select></div>`;
    if (s.type === 'content') {
      h += `<div class="row"><label>标题</label><input type="text" data-bind="slide.title" value="${val(plain(s.title))}"></div>`;
    } else if (s.type === 'section' || s.type === 'subsection') {
      h += `<div class="row"><label>标题</label><input type="text" data-bind="slide.title" value="${val(s.title)}"></div>
        <div class="row"><label>目录名称</label><input type="text" data-bind="slide.toc" value="${val(s.toc)}"></div>
        ${s.type === 'section' ? `<div class="row"><label>页面标题</label><input type="text" data-bind="slide.outlineTitle" value="${val(s.outlineTitle || deck.meta.outlineTitle || 'Outline')}"></div>` : ''}
        <div class="hint">${s.type === 'section'
          ? '播放时显示为高亮当前章节的 Outline 页（同 \\AtBeginSection）。'
          : '播放时显示 “章节标题 + 小节标题” 的过渡页。'}</div>`;
    } else {
      h += '<div class="hint">直接点击画布上的文字即可编辑。标题页日期留空则自动显示当天日期。</div>';
    }
    if (/^(title|content|standout)$/.test(s.type) && !selIds.length) {
      h += `<div class="psub"><div class="psub-title">文字颜色</div>${colorPickerHTML('slide')}
        <div class="hint">先在画布上选中标题等文字中的一部分再选颜色；未选中时改整个标题。</div></div>`;
    }
    h += chk('slide.appendix', s.appendix, '此页不编号');
    return group('slide', '幻灯片', `${cur + 1} / ${deck.slides.length}`, h);
  }

  function deckPanel() {
    const m = deck.meta;
    const tpl = R.templateOf(deck);
    const opts = TEMPLATE_IDS.map(id =>
      `<option value="${id}" ${id === tpl ? 'selected' : ''}>${R.TEMPLATES[id].label}</option>`).join('');
    return group('deck', '演示文稿', R.esc(deckName),
      `<div class="row"><label>模版</label><select data-bind="meta.template">${opts}</select></div>
      <div class="hint">更换模版只改变样式，不改动内容。</div>
      <div class="row"><label>页脚</label><input type="text" data-bind="meta.footer" value="${val(m.footer)}"></div>
      <div class="row"><label>网页标题</label><input type="text" data-bind="meta.docTitle" value="${val(m.docTitle)}"></div>
      <div class="btns"><button class="pbtn danger" data-act="deleteDeck">删除此演示文稿</button></div>`);
  }

  function keysPanel() {
    return group('keys', '快捷键', '', `<div class="keys">
      <kbd>⇧ 点击</kbd><span>加选 / 减选元素</span>
      <kbd>⌘D</kbd><span>复制元素 / 页面</span>
      <kbd>⌘Z / ⇧⌘Z</kbd><span>撤销 / 重做</span>
      <kbd>Alt 拖拽</kbd><span>关闭吸附</span>
      <kbd>⇧ 缩放</kbd><span>切换锁定比例</span>
      <kbd>Esc</kbd><span>退出编辑 / 取消选择</span>
    </div>`);
  }

  function renderPanel() {
    const el = selId && findEl(selId);
    panel.innerHTML = (el ? elementPanel(el) : selIds.length > 1 ? multiPanel() : '') +
      deckPanel() + slidePanel(curSlide()) + keysPanel();
    I18N.apply(panel);
    syncPicker();
  }
  function updateGeomInputs(x, y, w, h) {
    const set = (k, v) => { const i = panel.querySelector(`[data-bind="el.${k}"]`); if (i) i.value = v; };
    set('x', x); set('y', y); set('w', w); set('h', h);
  }

  panel.addEventListener('change', e => {
    const input = e.target;
    if (input.dataset.act === 'slideType') return setSlideType(input.value);
    const bind = input.dataset.bind;
    if (!bind) return;
    const [scope, key] = bind.split('.');
    const target = scope === 'el' ? findEl(selId) : scope === 'slide' ? curSlide() : deck.meta;
    if (!target) return;
    let v = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
    if (input.type === 'number' && !Number.isFinite(v)) return renderPanel();
    if (scope === 'slide' && key === 'title' && target.type === 'content') v = R.esc(v);   // content titles are HTML
    change(() => { target[key] = v; });
  });
  panel.addEventListener('click', e => {
    const header = e.target.closest('[data-toggle]');
    if (header) return toggleGroup(header.closest('.pg'));
    const b = e.target.closest('button');
    if (!b) return;
    const el = selId && findEl(selId);
    if (b.dataset.set) return change(() => { el[b.dataset.set] = b.dataset.val; });
    if (b.dataset.cpmode) {
      pickTarget = b.dataset.cpmode;
      if (pickTarget === 'bg' && el && el.bg) pick = hexToHsv(el.bg);   // start from the current background
      return renderPanel();
    }
    if (b.dataset.color) {
      pick = hexToHsv(b.dataset.color); syncPicker();
      return applyColor(b.dataset.color);
    }
    switch (b.dataset.act) {
      case 'front': case 'back': case 'up': case 'down': return reorderEl(b.dataset.act);
      case 'replaceMedia': return replaceMedia();
      case 'naturalRatio':
        return mediaSize(el.src, el.type).then(([nw, nh]) => change(() => { el.h = Math.round(el.w * nh / nw); }));
      case 'clearBg': return el && el.bg && change(() => { delete el.bg; });
      case 'deleteDeck': return deleteDeck();
    }
  });

  /* ================= Colour picker (text panel) ================= */
  const SWATCHES = [
    ['#23373B', '正文色'], ['#004191', 'PUI 蓝'], ['#657C9D', 'PUI 浅蓝'], ['#2BA0B0', 'CAI 青'], ['#EB811B', '强调橙'],
    ['#8A9396', '灰色'], ['#000000', '黑色'], ['#FFFFFF', '白色'], ['#C0392B', '红色'], ['#2E8B57', '绿色']
  ];
  let pick = { h: 190, s: 0.4, v: 0.23 };          // last used colour, kept across re-renders
  let pickTarget = 'text';                          // what the picker colours: 'text' or 'bg' (box background)
  let savedRange = null;                            // text selection while editing

  const hsvToHex = ({ h, s, v }) => {
    const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  };
  function hexToHsv(hex) {
    const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(1 + i, 3 + i), 16) / 255);
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let h = 0;
    if (d) h = 60 * (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    return { h: (h + 360) % 360, s: max ? d / max : 0, v: max };
  }
  function normHex(v) {
    let x = String(v).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(x)) x = x.replace(/./g, c => c + c);
    return /^[0-9a-f]{6}$/i.test(x) ? '#' + x.toUpperCase() : null;
  }

  // scope 'el': text box (text or background colour); 'slide': text of the slide's title and fields
  function colorPickerHTML(scope) {
    return `<div class="colorpick" data-scope="${scope}">
      ${scope === 'el' ? `<div class="row"><label>颜色</label><span class="seg">
        <button type="button" data-cpmode="text" class="${pickTarget === 'text' ? 'on' : ''}" aria-pressed="${pickTarget === 'text'}">文字</button>
        <button type="button" data-cpmode="bg" class="${pickTarget === 'bg' ? 'on' : ''}" aria-pressed="${pickTarget === 'bg'}">背景</button></span></div>` : ''}
      <div class="cp-swatches">${SWATCHES.map(([c, n]) =>
        `<button class="sw" data-color="${c}" style="background:${c}" title="${n}"></button>`).join('')}</div>
      <div class="sv"><div class="sv-knob"></div></div>
      <div class="hue"><div class="hue-knob"></div></div>
      <div class="cp-row"><span class="cp-preview"></span>
        <input class="hex" type="text" maxlength="7" spellcheck="false" title="点击别处或按 Enter 应用"></div>
      ${scope === 'el' && pickTarget === 'bg' ? '<div class="btns"><button class="pbtn" data-act="clearBg">无背景</button></div>' : ''}
    </div>`;
  }
  // Move knobs / preview to match `pick`; keepHex leaves the field alone while typing
  function syncPicker(keepHex) {
    const cp = panel.querySelector('.colorpick');
    if (!cp) return;
    const hex = hsvToHex(pick);
    cp.querySelector('.sv').style.backgroundColor = `hsl(${pick.h}, 100%, 50%)`;
    Object.assign(cp.querySelector('.sv-knob').style, { left: pick.s * 100 + '%', top: (1 - pick.v) * 100 + '%' });
    cp.querySelector('.hue-knob').style.left = pick.h / 360 * 100 + '%';
    cp.querySelector('.cp-preview').style.background = hex;
    if (!keepHex) cp.querySelector('.hex').value = hex;
  }
  const bgMode = () => pickTarget === 'bg' && panel.querySelector('.colorpick')?.dataset.scope === 'el';
  function applyColor(hex) {
    if (bgMode()) {
      const el = selId && findEl(selId);
      if (el) change(() => { el.bg = hex; });
      return;
    }
    // the hex field takes focus, so return to the text and restore its selection
    const inner = stage.querySelector('.el.editing .el-inner');
    if (inner || selId) {
      if (inner && document.activeElement !== inner) {
        inner.focus();
        if (savedRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); }
      }
      return applyFormat('foreColor', hex);
    }
    // a slide field: the selected part of it, or all of it (the title when none is being edited)
    const field = fieldEditing && fieldEditing.isConnected ? fieldEditing
      : stage.querySelector('[data-field="title"]:not([data-plain]), [data-field="text"]');
    if (!field) return;
    const wasEditing = field === fieldEditing;
    const sel = getSelection();
    if (document.activeElement !== field) {
      field.focus();
      if (wasEditing && savedRange && field.contains(savedRange.startContainer)) { sel.removeAllRanges(); sel.addRange(savedRange); }
    }
    if (!sel.rangeCount || sel.isCollapsed || !field.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const r = document.createRange(); r.selectNodeContents(field);
      sel.removeAllRanges(); sel.addRange(r);
    }
    applyFormat('foreColor', hex);
    if (!wasEditing) field.blur();                 // commit right away
  }
  // Apply the hex field's value if it changed since the field was focused
  function commitHex(field) {
    const hex = normHex(field.value);
    if (!hex) {
      if (field.value.trim()) toast(t('无效的颜色值'));
      syncPicker();                                  // show the last valid colour again
      return;
    }
    if (hex === field.dataset.start) return;
    field.dataset.start = hex;
    pick = hexToHsv(hex); syncPicker();
    applyColor(hex);
  }

  document.addEventListener('selectionchange', () => {
    const s = getSelection();
    if (!s.rangeCount) return;
    const r = s.getRangeAt(0), node = r.startContainer;
    const host = (node.nodeType === 1 ? node : node.parentElement)?.closest('.el-inner, [data-field]:not([data-plain])');
    if (host && host.isContentEditable) savedRange = r.cloneRange();
  });

  // mousedown must not move focus out of the text being edited
  panel.addEventListener('mousedown', e => {
    if (e.target.closest('.colorpick [data-color], .sv, .hue, [data-cpmode], [data-act="clearBg"]')) e.preventDefault();
  });
  panel.addEventListener('pointerdown', e => {
    const area = e.target.closest('.sv, .hue');
    if (!area || e.button !== 0) return;
    const isSV = area.classList.contains('sv');
    const update = ev => {
      const r = area.getBoundingClientRect();
      const x = clamp((ev.clientX - r.left) / r.width, 0, 1), y = clamp((ev.clientY - r.top) / r.height, 0, 1);
      if (isSV) { pick.s = x; pick.v = 1 - y; } else pick.h = x * 360;
      syncPicker();
      if (bgMode() && selId) {                          // live preview while dragging
        const n = elNode(selId);
        if (n) n.style.background = hsvToHex(pick);
      }
    };
    update(e);
    trackPointer(update, () => applyColor(hsvToHex(pick)));
  });
  // Hex field: typing only previews; the colour is applied when the field
  // loses focus (click elsewhere) or on Enter
  panel.addEventListener('focusin', e => {
    if (e.target.matches('.colorpick .hex')) e.target.dataset.start = normHex(e.target.value) || '';
  });
  panel.addEventListener('input', e => {
    if (!e.target.matches('.colorpick .hex')) return;
    const hex = normHex(e.target.value);
    if (hex) { pick = hexToHsv(hex); syncPicker(true); }
  });
  panel.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return;   // Enter confirms an IME candidate
    if (e.key === 'Enter' && e.target.matches('.colorpick .hex')) {
      e.preventDefault();
      commitHex(e.target);
    }
  });
  panel.addEventListener('focusout', e => {
    const field = e.target;
    if (!field.matches('.colorpick .hex')) return;
    const to = e.relatedTarget;
    commitHex(field);                    // may focus the edited text to colour its saved selection
    if (to && (to.matches('.el-inner') || to === fieldEditing)) return;   // clicked back into the text: keep editing
    // clicked anywhere else: finish the pending text edit, then let focus go where the user clicked
    const inner = stage.querySelector('.el.editing .el-inner');
    if (inner) { if (document.activeElement === inner) inner.blur(); else endEdit(inner); }
    const fe = fieldEditing;
    if (fe) { if (document.activeElement === fe) fe.blur(); else commitField(fe); }
    if (to && to.isConnected) to.focus();
  });

  /* ================= Toolbar ================= */
  function editingTarget() {
    const a = document.activeElement;
    return a && stage.contains(a) && a.isContentEditable ? a : null;
  }
  function updateToolbar() {
    const s = curSlide();
    const el = selId && findEl(selId);
    const canFmt = !!editingTarget() || (el && el.type === 'text');
    $('#fmt').classList.toggle('disabled', !canFmt);
    $$('[data-insert]').forEach(b => { b.disabled = !hasElements(s); });
    $('#undoBtn').disabled = !undoStack.length;
    $('#redoBtn').disabled = !redoStack.length;
  }

  // Format the selection while editing, or the whole text box when only selected
  function applyFormat(cmd, value) {
    if (cmd === 'createLink') {
      value = prompt(t('链接地址'), 'https://');
      if (!value) return;
    }
    document.execCommand('styleWithCSS', false, cmd === 'foreColor');
    const ed = editingTarget();
    if (ed) { document.execCommand(cmd, false, value); return; }
    const el = selId && findEl(selId);
    if (!el || el.type !== 'text') return;
    const inner = elNode(selId).querySelector('.el-inner');
    inner.contentEditable = 'true';
    inner.focus();
    const r = document.createRange(); r.selectNodeContents(inner);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.execCommand(cmd, false, value);
    const html = inner.innerHTML;
    inner.contentEditable = 'false';
    inner.dataset.orig = html;     // the focusout that follows must not double-commit
    inner.blur();
    change(() => { el.html = html; });
  }

  document.querySelector('.topbar').addEventListener('mousedown', e => {
    // keep the text selection while clicking formatting buttons
    if (e.target.closest('[data-exec]')) e.preventDefault();
  });
  /* Dropdown menus (top bar and sidebar). Each is a popover after its trigger
     (commandfor / command="toggle-popover"): the browser opens and closes it on
     click, Enter and Space, and closes it on Esc or a click outside, returning
     focus to the trigger. Here: keyboard opens enter the menu, arrow keys,
     aria-expanded, closing after a command, and placement without anchor positioning. */
  const menuPops = $$('.menu-pop[popover]');
  const triggerOf = m => document.querySelector(`[commandfor="${m.id}"]`);
  const menuItems = m => $$('button', m).filter(b => !b.hidden && !b.disabled);
  const nativeMenus = 'commandForElement' in HTMLButtonElement.prototype && CSS.supports('position-area: block-end');
  if (!nativeMenus) document.documentElement.classList.add('js-menus');
  function placeMenu(m, trig) {
    const r = trig.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    let left = m.classList.contains('right') ? r.right - w : r.left;
    left = clamp(left, 4, innerWidth - w - 4);
    const top = r.bottom + h + 4 <= innerHeight ? r.bottom : Math.max(4, r.top - h - 8);
    Object.assign(m.style, { left: left + 'px', top: top + 'px' });
  }
  let pointerOpen = false, enterOnOpen = null;
  document.addEventListener('pointerdown', e => { pointerOpen = !!e.target.closest('[aria-haspopup="menu"]'); }, true);
  document.addEventListener('keydown', () => { pointerOpen = false; }, true);
  menuPops.forEach(m => {
    const trig = triggerOf(m);
    m.addEventListener('toggle', e => {
      const open = e.newState === 'open';
      trig.setAttribute('aria-expanded', open);
      if (!open) return;
      if (!nativeMenus) placeMenu(m, trig);
      if (!pointerOpen || enterOnOpen === m) menuItems(m)[0]?.focus();
      enterOnOpen = null;
    });
    // ArrowDown on the trigger opens the menu (if closed) and enters it
    trig.addEventListener('keydown', e => {
      if (e.key !== 'ArrowDown') return;
      e.preventDefault(); e.stopPropagation();
      if (m.matches(':popover-open')) menuItems(m)[0]?.focus();
      else { enterOnOpen = m; trig.click(); }
    });
    // Up / Down / Home / End move between items (native focusgroup does this where supported)
    const group = $('[focusgroup]', m);
    if (!('focusGroup' in HTMLElement.prototype)) {
      group.setAttribute('role', 'menu');
      $$('button:not([role])', group).forEach(b => b.setAttribute('role', 'menuitem'));
    }
    m.addEventListener('keydown', e => {
      if (e.key === 'Tab') { m.hidePopover(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.stopPropagation();          // not the editor's slide / element arrow keys
      if ('focusGroup' in HTMLElement.prototype) return;
      const items = menuItems(m), i = items.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 :
        (i + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
      items[n].focus();
    });
    // Hover follows focus, so hover and keyboard highlight one item
    m.addEventListener('pointermove', e => {
      const b = e.target.closest('button');
      if (b && b !== document.activeElement && !b.disabled) b.focus({ preventScroll: true });
    });
  });
  // A command closes its menu (the language choice keeps it open to show the tick);
  // focus moving out of a menu closes it too
  document.addEventListener('click', e => {
    const b = e.target.closest('.menu-pop button');
    if (b && b.getAttribute('role') !== 'menuitemradio') b.closest('.menu-pop').hidePopover();
  }, true);
  document.addEventListener('focusin', e => {
    menuPops.forEach(m => {
      if (m.matches(':popover-open') && !m.contains(e.target) && e.target !== triggerOf(m)) m.hidePopover();
    });
  });

  document.querySelector('.topbar').addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || b.hasAttribute('data-menu')) return;
    if (b.dataset.exec) return applyFormat(b.dataset.exec);
    switch (b.dataset.cmd) {
      case 'addText': return addText();
      case 'addImage': return insertFiles(await pickFiles('image/*', true));
      case 'addVideo': return insertFiles(await pickFiles('video/*', true));
      case 'addImageUrl': case 'addVideoUrl': {
        const url = prompt(t('文件网址（https://…）'));
        if (url) insertMedia(url.trim(), b.dataset.cmd === 'addImageUrl' ? 'image' : 'video');
        return;
      }
    }
    if (b.dataset.export === 'pdf') return exportPdf();
    if (b.dataset.export) return doExport(b.dataset.export);
    if (b.dataset.import) return importProject(await pickFiles('.zip,.html,.htm,.json,image/*,video/*', true, b.dataset.import === 'folder'));
    if (b.dataset.lang) return setLang(b.dataset.lang);
  });
  $('.sidebar .menu').addEventListener('click', e => {
    const b = e.target.closest('[data-add-slide]');
    if (b) addSlide(b.dataset.addSlide);
  });

  $('#undoBtn').onclick = undo;
  $('#redoBtn').onclick = redo;

  async function flushAndSave() {
    const a = editingTarget();
    if (a) a.blur();
    await save();
  }
  $('#previewBtn').onclick = async () => {
    const w = window.open('about:blank', '_blank');
    await flushAndSave();
    // hidden slides are not in the preview, so count only the shown ones before this one
    const n = deck.slides.slice(0, cur).filter(s => !s.hidden).length;
    w.location = `preview.html?deck=${encodeURIComponent(deckName)}#${n + 1}`;
  };
  // Esc in the preview closes it and comes back here, at the slide it showed
  window.addEventListener('message', e => {
    const d = e.data;
    if (e.origin !== location.origin || !d || d.type !== 'cai-preview-exit' || d.deck !== deckName) return;
    const shown = deck.slides.map((s, i) => i).filter(i => !deck.slides[i].hidden);
    if (shown.length) go(shown[clamp(d.slide, 0, shown.length - 1)]);
  });
  // PDF: the preview page opens the print dialog (Save as PDF) once it is ready.
  // The tab is opened at once, before saving, so the popup blocker allows it.
  async function exportPdf() {
    const w = window.open('about:blank', '_blank');
    await flushAndSave();
    w.location = `preview.html?deck=${encodeURIComponent(deckName)}&pdf`;
    toast(t('在打印对话框中选择“另存为 PDF”'), 6000);
  }
  async function doExport(kind) {
    await flushAndSave();
    status(t('正在导出…'));
    try {
      if (kind === 'folder') {         // server only: writes exports/<deck>-<time>/
        const r = await fetch('api/export/' + encodeURIComponent(deckName), { method: 'POST' });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || r.statusText);
        toast(t('已导出到：') + body.dir, 6000);
      } else await (kind === 'zip' ? IO.exportZip : IO.exportSingle)(Store, deckName, deck);
      showSaveState();
    } catch (e) { status(t('导出失败：') + e.message, true); }
  }

  /* ================= Keyboard / clipboard / drop ================= */
  document.addEventListener('keydown', e => {
    // Keys pressed while an input method (Chinese, Japanese, …) is composing
    // belong to it: Enter picks a candidate, Esc cancels it
    if (e.isComposing || e.keyCode === 229) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key;
    const a = document.activeElement;
    const typing = a && (a.isContentEditable || isFormField(a));
    if (mod && k.toLowerCase() === 's') { e.preventDefault(); flushAndSave(); return; }
    if (typing) {
      if (k === 'Escape') { a.blur(); return; }
      if (a.isContentEditable && stage.contains(a)) {
        if (k === 'Enter' && a.matches('h1[data-field], h2[data-field], [data-plain], p.subtitle, p.author, p.date')) { e.preventDefault(); a.blur(); }
        else if (k === 'Enter' && !e.shiftKey && a.matches('[data-field]')) { e.preventDefault(); document.execCommand('insertLineBreak'); }
        else if (k === 'Tab' && a.matches('.el-inner')) { e.preventDefault(); document.execCommand(e.shiftKey ? 'outdent' : 'indent'); }
      }
      return;
    }
    if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    const els = selectedEls();
    if (mod && k.toLowerCase() === 'd') { e.preventDefault(); els.length ? duplicateEls(els) : dupSlide(cur); return; }
    if (mod && k.toLowerCase() === 'a' && hasElements(curSlide())) { e.preventDefault(); select(curSlide().elements.map(o => o.id)); return; }
    if (mod) return;
    if (els.length) {
      const step = e.shiftKey ? 10 : 1;
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[k];
      if (mv) { e.preventDefault(); change(() => els.forEach(el => { el.x += mv[0]; el.y += mv[1]; })); }
      else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); deleteEl(); }
      else if (k === 'Enter' && els.length === 1 && els[0].type === 'text') { e.preventDefault(); startEdit(els[0].id); }
      else if (k === 'Escape') select(null);
    } else {
      if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); go(cur - 1); }
      else if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); go(cur + 1); }
    }
  });

  // Elements travel through the clipboard as "cai-el:<json>" (one element or a
  // list; works across slides and decks)
  const CLIP = 'cai-el:';
  function copySelected(e) {
    if (editingTarget() || isFormField(document.activeElement)) return null;
    const els = selectedEls();
    if (!els.length) return null;
    e.clipboardData.setData('text/plain', CLIP + JSON.stringify(els));
    e.preventDefault();
    return els;
  }
  // Text copied from a text box carries its look (colour, font, size) inline,
  // so it keeps it when pasted into another box or another app
  const TEXT_STYLE = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration-line'];
  function copyText(e) {
    const a = editingTarget(), sel = getSelection();
    if (!a || !a.matches('.el-inner') || sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    let base = range.commonAncestorContainer;
    if (base.nodeType !== 1) base = base.parentElement;
    const cs = getComputedStyle(base);
    const holder = document.createElement('div');
    holder.appendChild(range.cloneContents());
    // children of a list item range need their list around them to stay valid
    if (/^(UL|OL)$/.test(base.tagName)) {
      const list = document.createElement(base.tagName);
      list.append(...holder.childNodes);
      holder.appendChild(list);
    }
    for (const n of [...holder.childNodes]) {
      let box = n;
      if (n.nodeType === 3) { box = document.createElement('span'); n.replaceWith(box); box.appendChild(n); }
      if (box.nodeType !== 1) continue;
      for (const p of TEXT_STYLE) {
        const v = cs.getPropertyValue(p);
        if (!box.style.getPropertyValue(p) && !(p === 'background-color' && /rgba\(0, 0, 0, 0\)|transparent/.test(v)) && !(p === 'text-decoration-line' && v === 'none')) {
          box.style.setProperty(p, v);
        }
      }
    }
    e.clipboardData.setData('text/html', holder.innerHTML);
    e.clipboardData.setData('text/plain', sel.toString());
    e.preventDefault();
    return true;
  }
  document.addEventListener('copy', e => {
    if (copyText(e)) return;
    const els = copySelected(e);
    if (els) toast(els.length > 1 ? `${t('已复制元素')} ×${els.length}` : t('已复制元素'));
  });
  document.addEventListener('cut', e => {
    if (copyText(e)) document.execCommand('delete');
    else if (copySelected(e)) deleteEl();
  });

  // Pasted HTML is reduced to text, lists, links and inline text styles
  const BLOCK = /^(P|DIV|H[1-6]|BLOCKQUOTE|PRE|LI|UL|OL)$/;
  const KEEP_TAG = /^(P|BR|UL|OL|LI|B|STRONG|I|EM|U|S|SUB|SUP|A|SPAN|CODE)$/;
  function cleanHTML(html) {
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    const clean = node => {
      for (const c of [...node.childNodes]) {
        if (c.nodeType === 3) continue;
        if (c.nodeType !== 1 || /^(SCRIPT|STYLE|META|LINK|TITLE|TEMPLATE|IMG|VIDEO|AUDIO|IFRAME|OBJECT|SVG|CANVAS|INPUT|BUTTON|SELECT|TEXTAREA)$/i.test(c.tagName)) { c.remove(); continue; }
        clean(c);
        let el = c;
        const styles = TEXT_STYLE.map(p => [p, c.style.getPropertyValue(p)]).filter(([, v]) => v);
        if (c.tagName === 'FONT' && c.getAttribute('color')) styles.push(['color', c.getAttribute('color')]);
        const href = c.tagName === 'A' && c.getAttribute('href');
        if (!KEEP_TAG.test(c.tagName)) {
          // other blocks become paragraphs (or vanish around nested blocks); other inline tags become spans
          const block = BLOCK.test(c.tagName);
          if (block && [...c.children].some(k => BLOCK.test(k.tagName))) { c.replaceWith(...c.childNodes); continue; }
          el = document.createElement(block ? 'p' : 'span');
          el.append(...c.childNodes);
          c.replaceWith(el);
        }
        for (const at of [...el.attributes]) el.removeAttribute(at.name);
        for (const [p, v] of styles) el.style.setProperty(p, v);
        if (href && /^(https?:|mailto:)/i.test(href)) { el.setAttribute('href', href); el.setAttribute('target', '_blank'); }
        if (el.tagName === 'SPAN' && !el.getAttribute('style')) el.replaceWith(...el.childNodes);
      }
    };
    clean(body);
    return body.innerHTML.trim();
  }
  // Drop inline styles that only repeat what the paste target already looks like
  function dropInherited(html, target) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const probe = document.createElement('span');
    target.appendChild(probe);
    const here = getComputedStyle(target);
    const same = (p, v) => { probe.style.setProperty(p, v); const r = getComputedStyle(probe).getPropertyValue(p) === here.getPropertyValue(p); probe.removeAttribute('style'); return r; };
    const walk = (node, setAbove) => {
      for (const c of node.children) {
        const set = new Set(setAbove);
        for (const p of TEXT_STYLE) {
          const v = c.style.getPropertyValue(p);
          if (!v) continue;
          if (!setAbove.has(p) && p !== 'background-color' && p !== 'text-decoration-line' && same(p, v)) c.style.removeProperty(p);
          else set.add(p);
        }
        if (!c.getAttribute('style')) c.removeAttribute('style');
        walk(c, set);
      }
    };
    walk(tpl.content, new Set());
    probe.remove();
    tpl.content.querySelectorAll('span:not([style])').forEach(sp => sp.replaceWith(...sp.childNodes));
    return tpl.innerHTML;
  }
  // Insert pasted HTML at the caret. (execCommand('insertHTML') drops the styles
  // of a lone span or paragraph, so the nodes are placed by hand.)
  const isBlock = n => n.nodeType === 1 && /^(P|UL|OL|LI)$/.test(n.tagName);
  function insertRich(html) {
    const sel = getSelection();
    if (!sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    // styles of blocks move onto spans inside them, so they survive the merge
    tpl.content.querySelectorAll('ul[style], ol[style]').forEach(list => {
      for (const li of list.children) for (const p of TEXT_STYLE) {
        if (!li.style.getPropertyValue(p)) li.style.setProperty(p, list.style.getPropertyValue(p));
      }
      list.removeAttribute('style');
    });
    tpl.content.querySelectorAll('p[style], li[style]').forEach(b => {
      const span = document.createElement('span');
      span.setAttribute('style', b.getAttribute('style'));
      span.append(...b.childNodes);
      b.appendChild(span);
      b.removeAttribute('style');
    });
    let tops = [...tpl.content.childNodes];
    if (tops.length === 1 && /^(P|LI)$/.test(tops[0].nodeName)) tops = [...tops[0].childNodes];   // one line: inline
    const caretAfter = n => { const r = document.createRange(); r.setStartAfter(n); sel.removeAllRanges(); sel.addRange(r); };
    const block = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement).closest('p, li');
    if (!tops.length) return;
    if (!tops.some(isBlock) || !block || !editingTarget().contains(block)) {
      const last = tops[tops.length - 1];
      const f = document.createDocumentFragment();
      f.append(...tops);
      range.insertNode(f);
      return caretAfter(last);
    }
    // several lines: split the current paragraph / list item at the caret and put them between
    const tailRange = document.createRange();
    tailRange.setStart(range.startContainer, range.startOffset);
    tailRange.setEnd(block, block.childNodes.length);
    const tail = block.cloneNode(false);
    tail.appendChild(tailRange.extractContents());
    const lines = [];
    let loose = null;                         // consecutive inline nodes form one line
    for (const n of tops) {
      if (!isBlock(n)) {
        if (!loose) { loose = document.createElement(block.tagName); lines.push(loose); }
        loose.appendChild(n);
        continue;
      }
      loose = null;
      if (block.tagName === 'LI' && /^(UL|OL)$/.test(n.tagName)) lines.push(...n.children);
      else if (block.tagName === 'LI' && n.tagName === 'P') { const li = document.createElement('li'); li.append(...n.childNodes); lines.push(li); }
      else lines.push(n);
    }
    // the first line joins the text before the caret, the last the text after it
    const plainLine = n => n && /^(P|LI)$/.test(n.tagName);
    if (plainLine(lines[0])) block.append(...lines.shift().childNodes);
    const tailStart = tail.firstChild;
    if (plainLine(lines[lines.length - 1])) tail.prepend(...lines.pop().childNodes);
    block.after(...lines, tail);
    const empty = b => !b.textContent.trim() && !b.querySelector('br');
    const r = document.createRange();
    if (tailStart) r.setStartBefore(tailStart);
    else {
      const end = empty(tail) ? (tail.remove(), lines[lines.length - 1] || block) : tail;
      r.selectNodeContents(end); r.collapse(false);
    }
    sel.removeAllRanges(); sel.addRange(r);
    if (empty(block) && block !== r.startContainer) block.remove();
  }
  // A copied picture often comes with HTML around it; then the file is what counts
  const hasText = (html, text) => !!(html ? plain(cleanHTML(html)).trim() : text.trim());
  const textToHTML = text => text.trim().split(/\n{2,}/).map(p => `<p>${R.esc(p).replace(/\n/g, '<br>')}</p>`).join('');

  document.addEventListener('paste', e => {
    if (isFormField(document.activeElement)) return;
    const files = [...e.clipboardData.files];
    const text = e.clipboardData.getData('text/plain');
    const html = e.clipboardData.getData('text/html');
    const a = editingTarget();
    if (a) {
      e.preventDefault();
      if (text.startsWith(CLIP)) return;
      if (files.length && !hasText(html, text)) return insertFiles(files);
      // text boxes keep the pasted styles; titles and other fields take plain text
      const at = getSelection().rangeCount && getSelection().getRangeAt(0).startContainer;
      const target = at && (at.nodeType === 1 ? at : at.parentElement);
      const rich = html && a.matches('.el-inner') && cleanHTML(html);
      if (rich) insertRich(dropInherited(rich, target && a.contains(target) ? target : a));
      else document.execCommand('insertText', false, text);
      return;
    }
    e.preventDefault();
    if (files.length && !hasText(html, text)) return insertFiles(files);
    if (text.startsWith(CLIP)) {
      try { duplicateEls([].concat(JSON.parse(text.slice(CLIP.length)))); } catch {}
      return;
    }
    const rich = html && cleanHTML(html);
    if (rich) addText(rich);
    else if (text.trim()) addText(textToHTML(text));
  });

  let dragDepth = 0;
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  area.addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; area.classList.add('dragging'); } });
  area.addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; area.classList.remove('dragging'); } });
  area.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  area.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0; area.classList.remove('dragging');
    const r = stage.getBoundingClientRect();
    const at = { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
    const files = [...e.dataTransfer.files];
    if (files.some(IO.isProjectFile)) importProject(files);
    else insertFiles(files, at);
  });
  // stop the browser from opening files dropped elsewhere
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', e => { if (hasFiles(e)) e.preventDefault(); });

  /* ================= Decks ================= */
  const NAME_RE = /^[\w\-一-鿿]{1,64}$/;
  // Fill the deck dropdown; returns whether the current deck was already stored
  async function loadDeckList() {
    const names = await Store.list();
    const existed = names.includes(deckName);
    if (!existed) names.push(deckName);
    $('#deckSel').innerHTML = names.sort().map(n =>
      `<option value="${R.esc(n)}" ${n === deckName ? 'selected' : ''}>${R.esc(n)}</option>`).join('');
    return existed;
  }
  $('#deckSel').onchange = async e => {
    await flushAndSave();
    openDeck(e.target.value);
  };
  // New deck: a dialog for the name and the template (each shown as a live
  // preview of its title slide)
  const TEMPLATE_IDS = Object.keys(R.TEMPLATES);
  const TEMPLATE_DESC = {
    cai: 'CAI 组模版：蓝色标题栏、CAI 与斯图加特大学标志',
    blank: '全空白：无标志、无配色，只有一页标题页和一页内容页',
    locci: 'LOCCI 网站风格：网格底纹、黑色大标题、洋红强调色'
  };
  const dlg = $('#newDeckDlg'), nameIn = $('#newDeckName'), nameErr = $('#newDeckErr');
  let newTpl = 'cai';
  function templatePreview(id) {
    const d = R.defaultDeck(id);
    const root = document.createElement('div');
    root.className = 'deck';
    root.setAttribute('data-manual', '');
    Object.assign(root.dataset, R.deckData(d));
    root.innerHTML = R.deckMarkup({ meta: d.meta, slides: [d.slides[0]] }, false);
    const sd = CAISlides.build(root)[0];
    sd.classList.add('active');
    const box = document.createElement('div');
    box.className = 'tscale';
    box.appendChild(sd);
    return box;
  }
  function renderTemplates() {
    $('#tplGrid').replaceChildren(...TEMPLATE_IDS.map(id => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tpl-card' + (id === newTpl ? ' on' : '');
      b.setAttribute('aria-pressed', id === newTpl);
      b.dataset.tpl = id;
      b.innerHTML = '<div class="tpl-prev"></div>' +
        `<div class="tpl-name">${R.TEMPLATES[id].label}</div><div class="tpl-desc">${TEMPLATE_DESC[id]}</div>`;
      b.firstChild.appendChild(templatePreview(id));
      return b;
    }));
    I18N.apply(dlg);
    requestAnimationFrame(() => $$('#tplGrid .tpl-prev').forEach(p => {
      p.firstChild.style.transform = `scale(${p.getBoundingClientRect().width / W})`;
    }));
  }
  function nameProblem(name) {
    if (!name) return '请输入名称';
    if (!NAME_RE.test(name)) return '名称只能包含字母、数字、中文、- 或 _';
    if ([...$('#deckSel').options].some(o => o.value === name)) return '已存在同名演示文稿';
    return '';
  }
  function showNameState(problem) {
    nameErr.textContent = t(problem || '字母、数字、中文、- 或 _');
    nameErr.classList.toggle('err', !!problem);
  }
  $('#newDeck').onclick = () => {
    newTpl = R.templateOf(deck);   // start from the current deck's template
    nameIn.value = '';
    showNameState('');
    renderTemplates();
    dlg.showModal();               // the name field has autofocus
  };
  $('#tplGrid').addEventListener('click', e => {
    const c = e.target.closest('.tpl-card');
    if (!c) return;
    newTpl = c.dataset.tpl;
    $$('#tplGrid .tpl-card').forEach(x => { x.classList.toggle('on', x === c); x.setAttribute('aria-pressed', x === c); });
  });
  nameIn.addEventListener('input', () => showNameState(nameIn.value.trim() && nameProblem(nameIn.value.trim())));
  $('#newDeckForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name = nameIn.value.trim(), problem = nameProblem(name);
    if (problem) { showNameState(problem); return nameIn.focus(); }
    dlg.close();
    try {
      await flushAndSave();
      await Store.save(name, R.defaultDeck(newTpl));
    } catch (err) { return status(t('保存失败：') + err.message, true); }
    openDeck(name);
  });
  async function deleteDeck() {
    if (!confirm(t('删除演示文稿 “{name}”？此操作无法撤销。').replace('{name}', deckName))) return;
    clearTimeout(saveTimer); dirty = false;
    await Store.remove(deckName);
    const rest = await Store.list();
    openDeck(rest[0] || 'default');
  }

  /* ================= Import ================= */
  // Decks found in the files are added under free names, with their media uploaded
  async function importProject(files) {
    if (!files.length) return;
    status(t('正在导入…'));
    let found;
    try { found = await IO.readProject(files); } catch (e) { return status(t('导入失败：') + e.message, true); }
    if (!found.length) { showSaveState(); return toast(t('未找到可导入的演示文稿（ZIP / HTML 导出或 JSON）'), 5000); }
    await flushAndSave();
    const taken = new Set(await Store.list());
    const names = [];
    let missing = 0;
    try {
      for (const { name, deck: d, media } of found) {
        const stored = new Map();   // file name → new media/… path
        for (const el of d.slides.flatMap(s => s.elements || [])) {
          if (typeof el.src !== 'string' || !el.src.startsWith('media/')) continue;
          const file = IO.baseName(el.src), blob = media.get(file);
          if (!blob) { missing++; continue; }
          if (!stored.has(file)) {
            stored.set(file, await Store.upload(new File([blob], file, { type: blob.type || IO.MIME[IO.ext(file)] || '' })));
          }
          el.src = stored.get(file);
        }
        let n = name.replace(/[^\w\-一-鿿]+/g, '_').slice(0, 60) || 'deck';
        for (let i = 2; taken.has(n); i++) n = `${name.slice(0, 60)}-${i}`.replace(/[^\w\-一-鿿]+/g, '_');
        taken.add(n); names.push(n);
        await Store.save(n, R.normalize(d));
      }
    } catch (e) { return status(t('导入失败：') + e.message, true); }
    let msg = t('已导入：') + names.join(', ');
    if (missing) msg += ` · ${t('缺少媒体文件：')}${missing}`;
    try { sessionStorage.setItem(FLASH, msg); } catch {}
    openDeck(names[0]);
  }
  const FLASH = 'cai-editor-flash';   // message shown after the page reloads

  /* ================= Language ================= */
  function renderLang() {
    $('#langLabel').textContent = I18N.lang === 'en' ? 'EN' : '中文';
    $$('#langMenu [data-lang]').forEach(b => b.setAttribute('aria-checked', b.dataset.lang === I18N.lang));
    I18N.apply(document.body);
  }
  function setLang(l) {
    if (l === I18N.lang) return;
    I18N.set(l);
    renderLang();
    if (deck) { refresh(); showSaveState(); }
  }
  renderLang();

  /* ================= Boot ================= */
  (async () => {
    try {
      Store = await CAIStore.ready;
      $('#modeBadge').hidden = Store.mode !== 'local';
      $('[data-export="folder"]').hidden = Store.mode !== 'server';
      deck = (await Store.load(deckName)) || R.defaultDeck();
      deck.meta = deck.meta || {};
      refresh();
      fitStage();
      if (await loadDeckList()) showSaveState();
      else save();                            // persist a freshly created deck
      let flash = null;
      try { flash = sessionStorage.getItem(FLASH); sessionStorage.removeItem(FLASH); } catch {}
      if (flash) toast(flash, 6000);
    } catch (e) {
      status(t('加载失败：') + e.message, true);
    }
  })();
})();
