/* Deck JSON → template markup. Shared by the server (export) and the browser
   (editor, preview, import / export). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CAIRender = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);

  /* Templates (deck.meta.template). Each one is a set of CSS overrides in
     cai-slides.css (.slide.theme-<id>) plus the logos, fonts and starter text
     below. Decks without a template use 'cai'. */
  const FIRA = 'family=Fira+Mono&family=Fira+Sans:ital,wght@0,300;0,400;0,500;0,600;1,400';
  // A damped step response: the LOCCI-style title-slide motif
  const TRACE = '<svg class="trace" viewBox="0 0 1400 160" preserveAspectRatio="none" aria-hidden="true">' +
    '<line class="target" x1="0" y1="70" x2="1400" y2="70"/>' +
    '<path class="curve" d="M0,140 H380 C425,140 432,18 486,18 C540,18 548,112 600,112 C652,112 660,46 712,46 ' +
    'C764,46 772,82 824,82 C876,82 884,66 936,66 C980,66 990,70 1030,70 H1400"/></svg>';
  // Part of the CAI template (like its logos): shown on CAI title slides only
  const CAI_AFFILIATION = 'Collaborative Artificial Intelligence Group, University of Stuttgart<br>' +
    '<a class="ext" href="https://www.collaborative-ai.org/" target="_blank">www.collaborative-ai.org</a>';
  const TEMPLATES = {
    cai: {
      label: 'CAI', fonts: FIRA, logo: 'figures/cai_logo_small_white.svg',
      titleGraphic: '<img src="figures/cai_logo_light.svg" alt="CAI"><img src="figures/USTUTT_logo.svg" alt="University of Stuttgart">',
      docTitle: 'CAI Slides', institute: '', affiliation: CAI_AFFILIATION
    },
    blank: { label: 'Blank', fonts: FIRA, logo: '', titleGraphic: '', docTitle: 'Slides', institute: '' },
    locci: {
      label: 'LOCCI', fonts: 'family=Archivo:wdth,wght@62..125,300..800&family=Fira+Mono',
      logo: '', titleGraphic: TRACE, docTitle: 'LOCCI Slides',
      institute: 'A Living and Open Curriculum on Computational Interaction'
    }
  };
  const templateOf = deck => (deck && deck.meta && TEMPLATES[deck.meta.template]) ? deck.meta.template : 'cai';
  const tplOf = deck => TEMPLATES[templateOf(deck)];

  // Values that land in class and style attributes: numbers and known words only
  const num = (v, d) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d);
  const word = (v, d) => (/^[a-z-]+$/i.test(v || '') ? v : d);
  function elementHTML(e) {
    const pos = `left:${num(e.x, 0)}px;top:${num(e.y, 0)}px;width:${num(e.w, 100)}px;height:${num(e.h, 100)}px;`;
    const cls = e.fragment ? ' fragment' : '';
    const id = ` data-id="${esc(e.id)}"`;
    if (e.type === 'text') {
      const bg = /^#[0-9a-f]{6}$/i.test(e.bg || '') ? e.bg : '';   // optional box background
      const style = pos + `font-size:${num(e.fontSize, 38) || 38}px;text-align:${word(e.align, 'left')};` + (bg ? `background:${bg};` : '');
      return `<div class="el el-text v-${word(e.variant, 'plain')} va-${word(e.valign, 'top')}${bg ? ' has-bg' : ''}${cls}"${id} style="${style}">` +
        `<div class="el-inner">${e.html || ''}</div></div>`;
    }
    if (e.type === 'image') {
      return `<div class="el el-image${cls}"${id} style="${pos}">` +
        `<img src="${esc(e.src)}" alt="${esc(e.alt)}" style="object-fit:${word(e.fit, 'contain')}"></div>`;
    }
    if (e.type === 'video') {
      const attrs = [
        e.controls !== false && 'controls',
        e.autoplay && 'autoplay',
        (e.muted || e.autoplay) && 'muted',
        e.loop && 'loop',
        'playsinline', 'preload="metadata"'
      ].filter(Boolean).join(' ');
      return `<div class="el el-video${cls}"${id} style="${pos}">` +
        `<video src="${esc(e.src)}" ${attrs} style="object-fit:${word(e.fit, 'contain')}"></video></div>`;
    }
    return '';
  }

  // editor=true adds data-field hooks so fields can be edited in place.
  // Hidden slides are left out of a page (a hidden section still appears in the
  // outline); the editor shows them but numbers the others without them.
  function slideHTML(s, editor, tpl) {
    const T = TEMPLATES[tpl] || TEMPLATES.cai;
    if (s.hidden && !editor && s.type !== 'section' && s.type !== 'subsection') return '';
    const els = (s.elements || []).map(elementHTML).join('');
    const f = name => (editor ? ` data-field="${name}"` : '');
    const sid = ` data-sid="${esc(s.id)}"`;
    const app = (s.appendix ? ' appendix' : '') + (s.hidden ? ' skip' : '');   // unnumbered slide
    const appAttr = (s.appendix ? ' data-appendix' : '') + (s.hidden ? (editor ? ' data-skip' : ' data-hidden') : '');
    switch (s.type) {
      case 'title':
        return `<section class="slide title-slide${app}"${sid}>` +
          `<div class="title-graphic">${T.titleGraphic}</div>` +
          `<h1${f('title')}>${s.title || ''}</h1>` +
          `<p class="subtitle"${f('subtitle')}>${s.subtitle || ''}</p>` +
          '<div class="separator"></div>' +
          `<p class="author"${f('author')}>${s.author || ''}</p>` +
          `<p class="date"${f('date')}${s.date ? '' : ' data-today'}>${s.date || ''}</p>` +
          `<p class="institute"${f('institute')}>${s.institute || ''}</p>` +
          (T.affiliation ? `<p class="institute affiliation">${T.affiliation}</p>` : '') +
          els + '</section>';
      case 'section':
        return `<div class="section"${appAttr}${s.outlineTitle ? ` data-outline-title="${esc(s.outlineTitle)}"` : ''} data-title="${esc(s.title)}" data-toc="${esc(s.toc || s.title)}"></div>`;
      case 'subsection':
        return `<div class="subsection"${appAttr} data-title="${esc(s.title)}" data-toc="${esc(s.toc || s.title)}"></div>`;
      case 'standout':
        return `<section class="slide standout${app}"${sid}><div${f('text')}>${s.text || ''}</div>${els}</section>`;
      default:
        return `<section class="slide${app}"${sid}><h2${f('title')}>${s.title || ''}</h2>` +
          `<div class="content free">${els}</div></section>`;
    }
  }

  // Older decks marked one "appendix start"; convert that to per-slide flags.
  // Older title slides held the CAI affiliation in the institute field; it is
  // now part of the CAI template, so the field is emptied.
  const plainText = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  function normalize(deck) {
    deck.slides.forEach(s => {
      if (s.type === 'title' && s.institute && plainText(s.institute) === plainText(CAI_AFFILIATION)) s.institute = '';
    });
    if (deck.appendixStart !== undefined) {
      const i = deck.slides.findIndex(s => s.id === deck.appendixStart);
      if (i >= 0) deck.slides.slice(i).forEach(s => { s.appendix = true; });
      delete deck.appendixStart;
    }
    return deck;
  }

  function deckMarkup(deck, editor) {
    normalize(deck);
    const tpl = templateOf(deck);
    return deck.slides.map(s => slideHTML(s, editor, tpl)).join('\n');
  }

  // Settings the runtime reads from the .deck element (as dataset keys)
  function deckData(deck) {
    const m = deck.meta || {};
    return { footer: m.footer || '', outlineTitle: m.outlineTitle || 'Outline', logo: tplOf(deck).logo, theme: templateOf(deck) };
  }
  function deckAttrs(deck) {
    const d = deckData(deck);
    return `data-footer="${esc(d.footer)}" data-outline-title="${esc(d.outlineTitle)}" data-logo="${esc(d.logo)}" data-theme="${esc(d.theme)}"`;
  }

  // figures/… and media/… paths a page references (data-logo is the title-bar
  // logo, which the runtime inserts later)
  const ASSET_REF = /(src|href|data-logo)="((?:figures|media)\/[^"]+)"/g;
  const assetRefs = html => [...new Set([...html.matchAll(ASSET_REF)].map(m => m[2]))];
  // Replace each referenced asset path with map(path), where it returns a value
  const mapAssets = (html, map) => html.replace(ASSET_REF, (m, a, rel) => {
    const to = map(rel);
    return to ? `${a}="${to}"` : m;
  });

  // The deck JSON travels inside every page, so an export can be imported again
  const DECK_JSON = /<script type="application\/json" id="cai-deck">([\s\S]*?)<\/script>/;
  function embeddedDeck(html) {
    const m = DECK_JSON.exec(html);
    if (!m) return null;
    try {
      const d = JSON.parse(m[1]);
      return d && Array.isArray(d.slides) ? d : null;
    } catch { return null; }
  }

  // Full standalone page. opt.css / opt.js inline the runtime instead of linking
  // it; opt.base is the folder that holds cai-slides.css/js when linked.
  function pageHTML(deck, opt) {
    opt = opt || {};
    const m = deck.meta || {};
    const base = opt.base || '';
    const css = opt.css ? `<style>\n${opt.css}\n</style>` : `<link rel="stylesheet" href="${base}cai-slides.css">`;
    const js = opt.js ? `<script>\n${opt.js}\n<\/script>` : `<script src="${base}cai-slides.js"><\/script>`;
    const data = JSON.stringify(deck).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.docTitle || tplOf(deck).docTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${tplOf(deck).fonts}&display=swap">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.css" integrity="sha512-fHwaWebuwA7NSF5Qg/af4UeDx9XqUpYpOGgubo3yWu+b2IQR4UeQwbb42Ti7gVAjNtVoI/I9TEoYeu9omwcC6g==" crossorigin="anonymous" referrerpolicy="no-referrer">
${css}
</head>
<body>
<main class="deck" ${deckAttrs(deck)}>
${deckMarkup(deck, false)}</main>
<script type="application/json" id="cai-deck">${data}<\/script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.js" integrity="sha512-LQNxIMR5rXv7o+b1l8+N1EZMfhG7iFZ9HhnbJkTp4zjNr5Wvst75AqUeFDxeRUa7l5vEDyUiAip//r+EFLLCyA==" crossorigin="anonymous" referrerpolicy="no-referrer"><\/script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/contrib/auto-render.min.js" integrity="sha512-iWiuBS5nt6r60fCz26Nd0Zqe0nbk1ZTIQbl3Kv7kYsX+yKMUFHzjaH2+AnM6vp2Xs+gNmaBAVWJjSmuPw76Efg==" crossorigin="anonymous" referrerpolicy="no-referrer"><\/script>
${js}
<script>
  if (window.renderMathInElement) renderMathInElement(document.body, {
    delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
    throwOnError: false
  });
<\/script>
</body>
</html>
`;
  }

  function textEl(props) {
    return Object.assign({
      id: uid(), type: 'text', x: 100, y: 180, w: 1400, h: 560,
      fontSize: 38, align: 'left', valign: 'middle', variant: 'plain', fragment: false,
      html: '<p>Double-click to edit</p>'
    }, props);
  }

  function newSlide(type, tpl) {
    const T = TEMPLATES[tpl] || TEMPLATES.cai;
    switch (type) {
      case 'title':
        return {
          id: uid(), type, title: 'Title', subtitle: 'Subtitle', author: 'Author', date: '',
          institute: T.institute, elements: []
        };
      case 'section': return { id: uid(), type, title: 'Section Title', toc: 'Section Title' };
      case 'subsection': return { id: uid(), type, title: 'Subsection Title', toc: 'Subsection Title' };
      case 'standout': return { id: uid(), type, text: 'Thank you!<br>Any Questions?', elements: [] };
      default:
        return {
          id: uid(), type: 'content', title: 'Frame Title',
          elements: [textEl({ html: '<ul><li>item 1</li><li>item 2</li><li>item 3</li></ul>' })]
        };
    }
  }

  // Starter deck for a new presentation. 'blank' starts with just a title
  // slide and one empty content slide; the others show each slide type.
  function defaultDeck(tpl) {
    tpl = TEMPLATES[tpl] ? tpl : 'cai';
    const T = TEMPLATES[tpl];
    const s = t => newSlide(t, tpl);
    const meta = { template: tpl, docTitle: T.docTitle, footer: 'Author – Title', outlineTitle: 'Outline' };
    if (tpl === 'blank') {
      return {
        meta: Object.assign(meta, { footer: '' }),
        slides: [s('title'), Object.assign(s('content'), { title: 'Title', elements: [textEl()] })]
      };
    }
    const sec1 = Object.assign(s('section'), { title: 'Section 1 Title Name', toc: 'Section ToC Name 1' });
    const sub1 = Object.assign(s('subsection'), { title: 'Subsection 1 Title Name', toc: 'Subsection ToC Name 1' });
    const twoCol = Object.assign(s('content'), {
      title: 'Two Columns',
      elements: [
        textEl({ x: 100, w: 680, html: '<ol><li>First step</li><li>Second step</li><li>Third step</li></ol>' }),
        textEl({ x: 820, w: 680, variant: 'box', valign: 'middle', y: 330, h: 260,
          html: '<p><b>Block</b></p><p>Use the style menu for box / example / alert.</p>' })
      ]
    });
    const sec2 = Object.assign(s('section'), { title: 'Section 2 Title Name', toc: 'Section ToC Name 2' });
    const thanks = Object.assign(s('standout'), { appendix: true });
    const backup = Object.assign(s('content'), {
      title: 'Backup slides', appendix: true,
      elements: [textEl({ html: '<p>Unnumbered slides have no page number or progress bar; the other slides are numbered without them.</p>' })]
    });
    return { meta, slides: [s('title'), sec1, s('content'), sub1, twoCol, sec2, s('content'), thanks, backup] };
  }

  return {
    TEMPLATES, templateOf, esc, uid, normalize, elementHTML, slideHTML, deckMarkup, deckData, pageHTML, newSlide, textEl, defaultDeck,
    assetRefs, mapAssets, embeddedDeck
  };
});
