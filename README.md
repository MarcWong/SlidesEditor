# CAI Slides Editor

A browser-based editor for 16:9 HTML presentations in the style of the CAI beamer template
(blue title bar, CAI logo, progress bar, auto-generated outline pages). Decks export to static HTML
that runs anywhere without a server.

**Online:** <https://marcwong.github.io/SlidesEditor/> — nothing to install; see
[Without a server](#without-a-server).

## Quick start

Run it locally to keep decks as files on disk. Requires Node.js 18+ (no `npm install` needed).

```bash
cd SlidesEditor
npm start          # PORT=8080 npm start for another port
```

Open the address printed in the terminal (normally <http://localhost:5173>). If the port is taken, the
next free one is used, so several editors can run side by side. Stop with `Ctrl+C`.

Changes save automatically (`⌘S` / `Ctrl+S` saves at once). Switch, create or **Import** decks in
the top bar (delete one in the right panel); the interface language is under **Language**.

**New** asks for a name and a template:

| Template | Look | Starts with |
| --- | --- | --- |
| **CAI** | Blue title bar, CAI and University of Stuttgart logos, CAI group affiliation and website on the title slide, Fira Sans | Sample deck showing every slide type |
| **Blank** | No logos or colours: dark text on white, plain titles, no progress bar | A title slide and one content slide |
| **LOCCI** | Styled after the [LOCCI site](https://computationalinteraction.github.io/locci/): grid paper, bold black Archivo titles, magenta accent, damped-curve motif on the title slide | Sample deck showing every slide type |

A deck's template is stored in its JSON (`meta.template`; missing means CAI) and can be changed later
in the right panel (**Deck → Template**); this changes only the styling, not the content. All
templates keep the title bar and footer at the same height, so elements stay clear of them after a
switch; coloured title text that would be hard to read on the new title bar (say, a pastel picked
for CAI's blue bar, on LOCCI's light header) is shown in a darker or lighter shade of the same hue,
while the deck keeps the original colour. Templates
are CSS overrides in `template/cai-slides.css` (`.slide.theme-<name>`), plus the logos, fonts and
starter text in `TEMPLATES` in `shared/render.js`.

## Editing

**Slides** (left sidebar): **＋ New slide** inserts after the current slide; drag thumbnails to reorder;
hover a thumbnail to hide (eye), duplicate (⧉) or delete (✕) it. Hidden slides stay in the editor
(dimmed, number crossed out) but are skipped in preview and exports; a hidden section still appears in
the outline.

| Type | Purpose | Edit by clicking |
| --- | --- | --- |
| **Title** | Title page (logos and the CAI affiliation come from the template) | Title, subtitle, author, date (empty = today), institute (optional extra line) |
| **Section** | Shown as an outline slide highlighting this section (like `\AtBeginSection`) | Heading, section and subsection names |
| **Subsection** | Divider with section and subsection title | Either title |
| **Content** | Normal slide with frame title | Title; add text, images, videos |
| **Thank you** | Teal closing slide | The text |

Section and subsection slides are generated, so they cannot hold elements. A section's *Title* (divider)
and *ToC name* (outline) can differ. Tick **Unnumbered** to drop a slide's page number and progress
bar; the other slides are numbered without it.

**Elements**: insert with **＋ Text / Image / Video**, drop image or video files onto the canvas, or paste
a screenshot or text.

| Action | How |
| --- | --- |
| Select several | Drag on an empty part of the canvas to draw a box (selects what is fully inside), **Shift**-click to add or remove, `⌘A` for all; then move, nudge, copy, delete or reorder them together |
| Move / resize | Drag, or drag the handles. Snaps to margins, centres and other elements (hold **Alt** to disable). Media keep their aspect ratio on corners (**Shift** toggles) |
| Nudge | Arrow keys (1 px), **Shift** + arrows (10 px) |
| Duplicate / copy / paste / delete | `⌘D`, `⌘C` / `⌘V` (also across slides and decks), `Delete` |
| Undo / redo | `⌘Z` / `⇧⌘Z` |
| Edit text | Double-click (selects the word under the pointer) or `Enter`; `Esc` or click outside to finish; `Tab` indents lists |
| Copy text | Copied text keeps its colour, font and size when pasted into another box (or from another app); into titles it pastes as plain text |

The right panel holds the selected element, the deck (footer, page title), the current slide and a
shortcut list; click a header to fold a section. For text boxes it sets font size, alignment, style
(plain, grey / blue / orange block, caption) and **Colour**: switch **Text** / **Background**, then use a
swatch, the colour picker, or a hex value (applied when you click elsewhere or press `Enter`). While
editing, only the selected text is coloured. With no element selected, the **Slide** section has a
**Text colour** picker for the title, subtitle, author and other slide text: select part of it on the
canvas first, or pick a colour with nothing selected to recolour the whole title. Images and videos have
fit, alt text and playback options.
**Reveal step by step** hides an element until you advance (like `\pause`).

Maths between `$…$` or `$$…$$` is rendered in the preview and exports, not in the editor.

## Preview, export and present

- **▶ Preview** opens the deck in a new tab.
- **Export ▾**
  - **Download single HTML**: everything in one file; large videos make it large.
  - **Download ZIP**: a folder with `index.html`, the runtime, logos and media. Unzip and open
    `index.html`, or share the ZIP.
  - **Export as folder** (local server only): writes the ZIP's folder to `exports/<deck>-<date>-<time>/`.
  - **Export PDF…**: opens the deck in a new tab and, once fonts and media are loaded, the print
    dialog; choose **Save as PDF**. Each slide becomes one 16:9 page, step-by-step parts are all
    shown, hidden slides are left out and each video appears as its first frame. The tab closes
    afterwards.
- Exports are snapshots: export again after editing. Fonts and maths load from a CDN, so without
  internet a system font is used and `$…$` stays as text.
- Every export contains the deck data, so **Import** turns it back into an editable deck. Import also
  takes deck `.json` files with their media, or a whole folder (e.g. an export or `data/`). You can
  also drop these files onto the canvas.

| Key | Action |
| --- | --- |
| `→` `Space` `PageDown` / `←` `PageUp` | Next / previous step or slide |
| `Home` / `End` | First / last slide |
| `F` / `O` | Full screen / overview |
| `Esc` | Close the overview; in **▶ Preview**, back to the editor at the current slide |
| `Shift+P` / `⌘P` | Print or save as PDF (videos print as their first frame) |

## Without a server

On GitHub Pages, or any static host, the editor finds no server and keeps decks and media in the
browser's storage (IndexedDB); a **Browser storage** badge shows this. That storage belongs to one
browser on one computer, and clearing site data deletes it, so **Download ZIP** regularly as a backup
and to move decks; **Import** brings them back. Decks move between the online and local editors the
same way.

`npm run build` writes the static site to `_site/`. Every push to `main` on GitHub publishes it through
`.github/workflows/pages.yml` (repository **Settings → Pages → Source: GitHub Actions**).

## Files

```
server.js          local server (storage, uploads, folder export)
build.js           static build for GitHub Pages (npm run build → _site/)
shared/render.js   deck → slide HTML (used by server and browser)
public/            editor, preview page, storage (store.js), import/export (io.js)
template/          slide template: cai-slides.css, cai-slides.js, logos, hand-written sample index.html
data/              your decks (decks/*.json) and uploads (media/), not tracked by git
exports/           exported folders, not tracked by git
```

Back up your work by copying `data/` (or download ZIPs). Editor, preview and exports all use `template/`, so changes there
affect all of them. To write a deck by hand, copy `template/` and edit `index.html`; its header comment
lists the available markup.

If the interface looks outdated after an update, restart `npm start` and reload the page.
