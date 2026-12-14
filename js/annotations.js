'use strict';

// Optional annotations (off by default)
const annot = { on: false, selecting: false, color: '#ffd400', sel: null, page: null };
const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch (_) { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { showToast('Storage full: export your notes'); } };
const allMarks = () => read('fv_annot_marks', {});

// One note per PDF: { book, md, images: { id: dataURL } }
let notesDbPromise, noteQueue = Promise.resolve();
function notesDb() {
  notesDbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('FolioVaultNotes', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('notes', { keyPath: 'book' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return notesDbPromise;
}

async function getNote(book) {
  const db = await notesDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('notes').objectStore('notes').get(book);
    req.onsuccess = () => resolve(req.result || { book, md: '', images: {} });
    req.onerror = () => reject(req.error);
  });
}

// Writes are queued so quick edits cannot overwrite each other
function updateNote(book, change) {
  const job = noteQueue.then(async () => {
    const note = await getNote(book);
    change(note);
    const db = await notesDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readwrite');
      tx.objectStore('notes').put(note);
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  });
  noteQueue = job.catch(() => showToast('Could not save notes'));
  return job;
}

const appendLine = (note, line) => { note.md = note.md ? `${note.md}\n\n${line}` : line; };

// Move notes saved by the previous version (one shared localStorage document)
async function migrateNotes() {
  const old = read('fv_annot_doc', '');
  if (!old) return;
  for (const part of old.split(/^## /m).filter((p) => p.trim())) {
    const [title, ...body] = part.split('\n');
    const book = new DOMParser().parseFromString(title, 'text/html').body.textContent;
    await updateNote(book, (note) => appendLine(note, body.join('\n').trim()));
  }
  localStorage.removeItem('fv_annot_doc');
}

const withImages = (note) => note.md.replace(/\(img:(\w+)\)/g, (m, id) => (note.images[id] ? `(${note.images[id]})` : m));

async function captureBox(x, y, w, h) {
  const src = els.pdfCanvas;
  const book = state.currentBook?.name;
  const pageNo = state.currentPage;
  const sw = Math.round(w * src.width), sh = Math.round(h * src.height);
  if (!book || sw < 8 || sh < 8) return;
  const scale = Math.min(1, 1600 / sw);
  const out = document.createElement('canvas');
  out.width = Math.round(sw * scale);
  out.height = Math.round(sh * scale);
  out.getContext('2d').drawImage(src, x * src.width, y * src.height, sw, sh, 0, 0, out.width, out.height);
  const id = `i${Date.now().toString(36)}`;
  const url = out.toDataURL('image/png');
  await updateNote(book, (note) => {
    note.images[id] = url;
    appendLine(note, `![Page ${pageNo} capture](img:${id})\n*(p. ${pageNo})*`);
  });
  showToast('Capture added to notes');
}

function addBoxLayer() {
  const layer = document.createElement('div');
  layer.className = 'boxLayer';
  const box = document.createElement('div');
  layer.appendChild(box);
  let start = null;
  const point = (e) => {
    const r = layer.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const area = (e) => {
    const [x, y] = point(e);
    return [Math.min(x, start[0]), Math.min(y, start[1]), Math.abs(x - start[0]), Math.abs(y - start[1])];
  };
  layer.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    layer.setPointerCapture(e.pointerId);
    start = point(e);
  };
  layer.onpointermove = (e) => {
    if (!start || !e.isPrimary) return;
    const [x, y, w, h] = area(e);
    box.style.cssText = `display:block;left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`;
  };
  layer.onpointerup = (e) => {
    if (!start || !e.isPrimary) return;
    const rect = area(e);
    start = null;
    box.style.display = 'none';
    captureBox(...rect).catch(() => showToast('Capture failed'));
  };
  layer.onpointercancel = () => { start = null; box.style.display = 'none'; };
  els.canvasFrame.appendChild(layer);
}
const $ = (id) => document.getElementById(id);
const safeText = (t) => t.replace(/\s+/g, ' ').replace(/[&<>*_`[\]\\$~]/g, (c) => `&#${c.charCodeAt(0)};`);

function styleFor(type, color) {
  if (type === 'highlight') return `background-color:${color}66`;
  return `color:${color};text-decoration:${type === 'underline' ? 'underline' : 'line-through'}`;
}

function toMarkup(type, color, text) {
  const tag = { highlight: 'mark', underline: 'u', strike: 's' }[type];
  return `<${tag} style="${styleFor(type, color)}">${safeText(text)}</${tag}>`;
}

// Called by viewer.js after each page render
async function onPageRendered(page, viewport) {
  annot.page = { page, viewport };
  annot.sel = null;
  const frame = els.canvasFrame;
  frame.querySelectorAll('.textLayer, .markLayer, .boxLayer').forEach((n) => n.remove());
  if (!annot.on) return;
  const marks = document.createElement('div');
  marks.className = 'markLayer';
  const text = document.createElement('div');
  text.className = 'textLayer';
  text.style.setProperty('--scale-factor', viewport.scale);
  frame.append(text, marks);
  drawMarks();
  addBoxLayer();
  const content = await page.getTextContent();
  await pdfjsLib.renderTextLayer({ textContentSource: content, container: text, viewport, textDivs: [] }).promise;
}

function drawMarks() {
  const layer = els.canvasFrame.querySelector('.markLayer');
  if (!layer || !state.currentBook) return;
  layer.innerHTML = '';
  const list = allMarks()[state.currentBook.name]?.[state.currentPage] || [];
  list.forEach((m) => m.rects.forEach(([x, y, w, h]) => {
    const d = document.createElement('div');
    d.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%;`;
    if (m.type === 'highlight') d.style.background = `${m.color}66`;
    else if (m.type === 'underline') d.style.borderBottom = `2px solid ${m.color}`;
    else d.style.background = `linear-gradient(${m.color},${m.color}) center/100% 2px no-repeat`;
    layer.appendChild(d);
  }));
}

document.addEventListener('selectionchange', () => {
  const s = window.getSelection();
  const layer = els.canvasFrame.querySelector('.textLayer');
  if (!annot.selecting || !layer || !s.rangeCount || s.isCollapsed || !layer.contains(s.anchorNode) || !layer.contains(s.focusNode)) return;
  const box = els.canvasFrame.getBoundingClientRect();
  const rects = [...s.getRangeAt(0).getClientRects()]
    .filter((r) => r.width > 1 && r.height > 1 && r.width < box.width * 0.98)
    .map((r) => [(r.left - box.left) / box.width, (r.top - box.top) / box.height, r.width / box.width, r.height / box.height]);
  annot.sel = { text: s.toString().trim(), rects };
});

function addMark(type) {
  if (!annot.sel?.text || !state.currentBook) return showToast('Turn on Select, then select some text');
  const all = allMarks();
  const book = state.currentBook.name;
  all[book] ??= {};
  (all[book][state.currentPage] ??= []).push({ type, color: annot.color, rects: annot.sel.rects });
  write('fv_annot_marks', all);
  const line = `- ${toMarkup(type, annot.color, annot.sel.text)} *(p. ${state.currentPage})*`;
  updateNote(book, (note) => appendLine(note, line)).catch(() => {});
  annot.sel = null;
  window.getSelection().removeAllRanges();
  drawMarks();
}

async function copySelection() {
  if (!annot.sel?.text) return showToast('Select some text first');
  const plain = annot.sel.text;
  try {
    const html = `<span style="color:${annot.color}">${escapeHtml(plain)}</span>`;
    await navigator.clipboard.write([new ClipboardItem({
      'text/plain': new Blob([plain], { type: 'text/plain' }),
      'text/html': new Blob([html], { type: 'text/html' }),
    })]);
    showToast('Copied');
  } catch (_) {
    try { await navigator.clipboard.writeText(plain); showToast('Copied as plain text'); }
    catch (_) { showToast('Copy not allowed here'); }
  }
}

function undoMark() {
  const all = allMarks();
  const list = all[state.currentBook?.name]?.[state.currentPage];
  if (!list?.length) return showToast('No marks on this page');
  list.pop();
  write('fv_annot_marks', all);
  drawMarks();
  showToast('Mark removed (edit Notes to remove its text)');
}

// Markdown + KaTeX, sanitised
function renderNotes(src) {
  if (!window.marked || !window.DOMPurify) return `<pre>${escapeHtml(src)}</pre>`;
  const math = [];
  const held = src.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (raw, block, inline) => {
    math.push({ raw, tex: block ?? inline, display: block !== undefined });
    return `@@M${math.length - 1}@@`;
  });
  return DOMPurify.sanitize(marked.parse(held)).replace(/@@M(\d+)@@/g, (_, i) => {
    const m = math[i];
    if (!m) return '';
    return window.katex ? katex.renderToString(m.tex, { displayMode: m.display, throwOnError: false }) : escapeHtml(m.raw);
  });
}

function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function wrapSelection(mark) {
  const t = $('annotEditor');
  const { selectionStart: a, selectionEnd: b } = t;
  t.setRangeText(`${mark}${t.value.slice(a, b) || 'text'}${mark}`, a, b, 'select');
  t.focus();
  t.dispatchEvent(new Event('input'));
}

let openNote = null;
async function openNotes() {
  if (!state.currentBook) return showToast('Open a PDF to see its notes');
  await noteQueue;
  openNote = await getNote(state.currentBook.name);
  $('annotTitle').textContent = openNote.book;
  $('annotEditor').value = openNote.md;
  $('annotPreview').innerHTML = renderNotes(withImages(openNote));
  $('annotPanel').hidden = false;
}

function setMode(mode) {
  annot.selecting = mode === 'select';
  annot.boxing = mode === 'box';
  document.documentElement.classList.toggle('annot-selecting', annot.selecting);
  document.documentElement.classList.toggle('annot-boxing', annot.boxing);
  if (!annot.selecting) window.getSelection().removeAllRanges();
}

function exportNotes(kind) {
  const name = openNote.book.replace(/\.pdf$/i, '');
  const md = withImages(openNote);
  if (kind === 'md') return download(`${name}.md`, md, 'text/markdown');
  download(`${name}.html`, `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(name)}</title><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.css"><style>body{max-width:720px;margin:auto;padding:16px;font-family:sans-serif}img{max-width:100%}</style><body>${renderNotes(md)}</body>`, 'text/html');
}

function setAnnotations(on) {
  annot.on = on;
  write('fv_annot_on', on);
  document.documentElement.classList.toggle('annot-on', on);
  $('mobileBottomNav').firstElementChild.style.gridTemplateColumns = on ? 'repeat(5, 1fr)' : '';
  if (!on) { setMode(null); $('annotPanel').hidden = true; }
  if (annot.page && state.pdfDoc) onPageRendered(annot.page.page, annot.page.viewport);
}

function annotToggleButton() {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'w-full min-h-[46px] px-3.5 rounded-xl text-xs font-semibold flex justify-between items-center';
  b.style.backgroundColor = 'var(--bg-elevated)';
  b.textContent = `Annotations: ${annot.on ? 'ON' : 'OFF'}`;
  b.onclick = () => { setAnnotations(!annot.on); openDisplaySheet(); };
  return b;
}

window.addEventListener('DOMContentLoaded', () => {
  document.body.insertAdjacentHTML('beforeend', `
    <div id="annotBar" class="annot-only">
      <button data-a="select">Select</button>
      <button data-a="box">Box</button>
      <button data-a="highlight"><mark>H</mark></button>
      <button data-a="underline"><u>U</u></button>
      <button data-a="strike"><s>S</s></button>
      <button data-a="copy">Copy</button>
      <button data-a="undo">Undo</button>
      <input type="color" id="annotColor" value="${annot.color}" aria-label="Colour">
    </div>
    <section id="annotPanel" hidden>
      <strong id="annotTitle"></strong>
      <div class="annot-row">
        <button data-a="bold"><b>B</b></button>
        <button data-a="italic"><i>I</i></button>
        <button data-a="md">Export .md</button>
        <button data-a="html">Export .html</button>
        <button data-a="close">Close</button>
      </div>
      <textarea id="annotEditor" placeholder="Annotations appear here. Markdown and $KaTeX$ work."></textarea>
      <div id="annotPreview"></div>
    </section>`);

  const actions = {
    select: () => setMode(annot.selecting ? null : 'select'),
    box: () => setMode(annot.boxing ? null : 'box'),
    highlight: () => addMark('highlight'),
    underline: () => addMark('underline'),
    strike: () => addMark('strike'),
    copy: copySelection,
    undo: undoMark,
    bold: () => wrapSelection('**'),
    italic: () => wrapSelection('*'),
    md: () => exportNotes('md'),
    html: () => exportNotes('html'),
    close: () => { $('annotPanel').hidden = true; },
  };
  ['annotBar', 'annotPanel'].forEach((id) => {
    $(id).addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    $(id).addEventListener('click', (e) => actions[e.target.closest('[data-a]')?.dataset.a]?.());
  });
  $('annotColor').oninput = (e) => { annot.color = e.target.value; };
  $('annotEditor').oninput = (e) => {
    const md = e.target.value;
    openNote.md = md;
    updateNote(openNote.book, (note) => { note.md = md; }).catch(() => {});
    $('annotPreview').innerHTML = renderNotes(withImages(openNote));
  };

  // Keep page gestures from stealing the text selection
  ['touchstart', 'touchmove', 'touchend', 'mousedown'].forEach((type) =>
    els.canvasFrame.addEventListener(type, (e) => { if (annot.selecting || annot.boxing) e.stopPropagation(); }, { passive: true }));

  const tab = document.createElement('button');
  tab.className = 'annot-only min-h-[44px] flex flex-col items-center justify-center text-[11px]';
  tab.textContent = '📝 Notes';
  tab.onclick = openNotes;
  $('mobileBottomNav').firstElementChild.appendChild(tab);

  const head = document.createElement('button');
  head.className = 'annot-only touch-target text-xs font-semibold hidden lg:block';
  head.textContent = 'Notes';
  head.onclick = openNotes;
  els.headerDisplayBtn.before(head);

  migrateNotes().catch(console.warn);
  setAnnotations(read('fv_annot_on', false));
});
