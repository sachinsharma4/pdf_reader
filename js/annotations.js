"use strict";

// Optional annotations (off by default)
const annot = {
  on: false,
  selecting: false,
  boxing: false,
  color: "#ffd400",
  sel: null,
  page: null,
  previewOnly: false,
};
const redoStack = [];
const read = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? fallback;
  } catch (_) {
    return fallback;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (_) {
    showToast("Storage full: export your notes");
  }
};
const allMarks = () => read("fv_annot_marks", {});

// One note per PDF: { book, md, images: { id: dataURL } }
let notesDbPromise,
  noteQueue = Promise.resolve();
function notesDb() {
  notesDbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("FolioVaultNotes", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("notes", { keyPath: "book" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return notesDbPromise;
}

async function getNote(book) {
  const db = await notesDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction("notes").objectStore("notes").get(book);
    req.onsuccess = () => resolve(req.result || { book, md: "", images: {} });
    req.onerror = () => reject(req.error);
  });
}

function updateNote(book, change) {
  const job = noteQueue.then(async () => {
    const note = await getNote(book);
    change(note);
    const db = await notesDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("notes", "readwrite");
      tx.objectStore("notes").put(note);
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  });
  noteQueue = job.catch(() => showToast("Could not save notes"));
  return job;
}

const appendLine = (note, line) => {
  note.md = note.md ? `${note.md}\n\n${line}` : line;
};

async function migrateNotes() {
  const old = read("fv_annot_doc", "");
  if (!old) return;
  for (const part of old.split(/^## /m).filter((p) => p.trim())) {
    const [title, ...body] = part.split("\n");
    const book = new DOMParser().parseFromString(title, "text/html").body
      .textContent;
    await updateNote(book, (note) => appendLine(note, body.join("\n").trim()));
  }
  localStorage.removeItem("fv_annot_doc");
}

const withImages = (note) =>
  note.md.replace(/\(img:(\w+)\)/g, (m, id) =>
    note.images[id] ? `(${note.images[id]})` : m,
  );

async function captureBox(x, y, w, h) {
  const src = els.pdfCanvas;
  const book = state.currentBook?.name;
  const pageNo = state.currentPage;
  const sw = Math.round(w * src.width),
    sh = Math.round(h * src.height);
  if (!book || sw < 8 || sh < 8) return;
  const scale = Math.min(1, 1600 / sw);
  const out = document.createElement("canvas");
  out.width = Math.round(sw * scale);
  out.height = Math.round(sh * scale);
  out
    .getContext("2d")
    .drawImage(
      src,
      x * src.width,
      y * src.height,
      sw,
      sh,
      0,
      0,
      out.width,
      out.height,
    );
  const id = `i${Date.now().toString(36)}`;
  const url = out.toDataURL("image/png");
  await updateNote(book, (note) => {
    note.images[id] = url;
    appendLine(note, `![Page ${pageNo} capture](img:${id})\n*(p. ${pageNo})*`);
  });
  showToast("Capture added to notes");
}

function addBoxLayer() {
  const layer = document.createElement("div");
  layer.className = "boxLayer";
  const box = document.createElement("div");
  layer.appendChild(box);
  let start = null;
  const point = (e) => {
    const r = layer.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    ];
  };
  const area = (e) => {
    const [x, y] = point(e);
    return [
      Math.min(x, start[0]),
      Math.min(y, start[1]),
      Math.abs(x - start[0]),
      Math.abs(y - start[1]),
    ];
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
    box.style.display = "none";
    captureBox(...rect).catch(() => showToast("Capture failed"));
  };
  layer.onpointercancel = () => {
    start = null;
    box.style.display = "none";
  };
  els.canvasFrame.appendChild(layer);
}

const $ = (id) => document.getElementById(id);
const safeText = (t) =>
  t
    .replace(/\s+/g, " ")
    .replace(/[&<>*_`[\]\\$~]/g, (c) => `&#${c.charCodeAt(0)};`);

function styleFor(type, color) {
  if (type === "highlight") return `background-color:${color}66`;
  return `color:${color};text-decoration:${type === "underline" ? "underline" : "line-through"}`;
}

function toMarkup(type, color, text) {
  const tag = { highlight: "mark", underline: "u", strike: "s" }[type];
  return `<${tag} style="${styleFor(type, color)}">${safeText(text)}</${tag}>`;
}

async function onPageRendered(page, viewport) {
  annot.page = { page, viewport };
  annot.sel = null;
  const frame = els.canvasFrame;
  frame
    .querySelectorAll(".textLayer, .markLayer, .boxLayer")
    .forEach((n) => n.remove());
  if (!annot.on) return;
  const marks = document.createElement("div");
  marks.className = "markLayer";
  const text = document.createElement("div");
  text.className = "textLayer";
  text.style.setProperty("--scale-factor", viewport.scale);
  frame.append(text, marks);
  drawMarks();
  addBoxLayer();
  const content = await page.getTextContent();
  await pdfjsLib.renderTextLayer({
    textContentSource: content,
    container: text,
    viewport,
    textDivs: [],
  }).promise;
}

function drawMarks() {
  const layer = els.canvasFrame.querySelector(".markLayer");
  if (!layer || !state.currentBook) return;
  layer.innerHTML = "";
  const list = allMarks()[state.currentBook.name]?.[state.currentPage] || [];
  list.forEach((m) =>
    m.rects.forEach(([x, y, w, h]) => {
      const d = document.createElement("div");
      d.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%;`;
      if (m.type === "highlight") d.style.background = `${m.color}66`;
      else if (m.type === "underline")
        d.style.borderBottom = `2px solid ${m.color}`;
      else
        d.style.background = `linear-gradient(${m.color},${m.color}) center/100% 2px no-repeat`;
      layer.appendChild(d);
    }),
  );
}

document.addEventListener("selectionchange", () => {
  const s = window.getSelection();
  const layer = els.canvasFrame?.querySelector(".textLayer");
  if (
    !annot.selecting ||
    !layer ||
    !s.rangeCount ||
    s.isCollapsed ||
    !layer.contains(s.anchorNode) ||
    !layer.contains(s.focusNode)
  )
    return;
  const box = els.canvasFrame.getBoundingClientRect();
  const rects = [...s.getRangeAt(0).getClientRects()]
    .filter((r) => r.width > 1 && r.height > 1 && r.width < box.width * 0.98)
    .map((r) => [
      (r.left - box.left) / box.width,
      (r.top - box.top) / box.height,
      r.width / box.width,
      r.height / box.height,
    ]);
  annot.sel = { text: s.toString().trim(), rects };
});

function addMark(type) {
  if (!annot.sel?.text || !state.currentBook)
    return showToast("Turn on Select, then select some text");
  const all = allMarks();
  const book = state.currentBook.name;
  all[book] ??= {};
  (all[book][state.currentPage] ??= []).push({
    type,
    color: annot.color,
    rects: annot.sel.rects,
  });
  redoStack.length = 0;
  write("fv_annot_marks", all);
  const line = `- ${toMarkup(type, annot.color, annot.sel.text)} *(p. ${state.currentPage})*`;
  updateNote(book, (note) => appendLine(note, line)).catch(() => {});
  annot.sel = null;
  window.getSelection().removeAllRanges();
  drawMarks();
}

async function copySelection() {
  if (!annot.sel?.text) return showToast("Select some text first");
  const plain = annot.sel.text;
  try {
    const html = `<span style="color:${annot.color}">${escapeHtml(plain)}</span>`;
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": new Blob([plain], { type: "text/plain" }),
        "text/html": new Blob([html], { type: "text/html" }),
      }),
    ]);
    showToast("Copied");
  } catch (_) {
    try {
      await navigator.clipboard.writeText(plain);
      showToast("Copied as plain text");
    } catch (_) {
      showToast("Copy not allowed here");
    }
  }
}

function undoMark() {
  const all = allMarks();
  const book = state.currentBook?.name;
  const list = all[book]?.[state.currentPage];
  if (!list?.length) return showToast("No marks on this page");
  const removed = list.pop();
  redoStack.push({ book, page: state.currentPage, mark: removed });
  write("fv_annot_marks", all);
  drawMarks();
  showToast("Mark undone");
}

function redoMark() {
  const book = state.currentBook?.name;
  const idx = [...redoStack]
    .reverse()
    .findIndex((item) => item.book === book && item.page === state.currentPage);
  if (idx === -1) return showToast("Nothing to redo on this page");
  const actualIdx = redoStack.length - 1 - idx;
  const [entry] = redoStack.splice(actualIdx, 1);
  const all = allMarks();
  all[book] ??= {};
  (all[book][state.currentPage] ??= []).push(entry.mark);
  write("fv_annot_marks", all);
  drawMarks();
  showToast("Mark redone");
}

function renderNotes(src) {
  if (!window.marked || !window.DOMPurify)
    return `<pre>${escapeHtml(src)}</pre>`;
  const math = [];
  const held = src.replace(
    /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g,
    (raw, block, inline) => {
      math.push({ raw, tex: block ?? inline, display: block !== undefined });
      return `@@M${math.length - 1}@@`;
    },
  );
  return DOMPurify.sanitize(marked.parse(held)).replace(
    /@@M(\d+)@@/g,
    (_, i) => {
      const m = math[i];
      if (!m) return "";
      return window.katex
        ? katex.renderToString(m.tex, {
            displayMode: m.display,
            throwOnError: false,
          })
        : escapeHtml(m.raw);
    },
  );
}

function htmlToMarkdown(container, note) {
  const images = note?.images || {};
  const dataUrlToId = new Map(
    Object.entries(images).map(([id, url]) => [url, id]),
  );

  function serializeNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const tag = node.tagName.toLowerCase();
    if (tag === "br") return "\n";
    if (tag === "img") {
      const src = node.getAttribute("src") || "";
      const alt = node.getAttribute("alt") || "capture";
      let id = dataUrlToId.get(src);
      if (!id && src.startsWith("data:image/")) {
        id = `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        images[id] = src;
        dataUrlToId.set(src, id);
      }
      return id ? `![${alt}](img:${id})` : src ? `![${alt}](${src})` : "";
    }

    const inner = [...node.childNodes].map(serializeNode).join("");
    if (tag === "strong" || tag === "b") return inner ? `**${inner}**` : "";
    if (tag === "em" || tag === "i") return inner ? `*${inner}*` : "";
    if (tag === "u") return inner ? `<u>${inner}</u>` : "";
    if (tag === "s" || tag === "strike" || tag === "del")
      return inner ? `<s>${inner}</s>` : "";
    if (tag === "mark") {
      const style = node.getAttribute("style");
      return inner
        ? style
          ? `<mark style="${escapeHtml(style)}">${inner}</mark>`
          : `<mark>${inner}</mark>`
        : "";
    }
    if (tag === "code") return `\`${inner}\``;
    if (tag === "h1") return inner.trim() ? `# ${inner.trim()}\n\n` : "";
    if (tag === "h2") return inner.trim() ? `## ${inner.trim()}\n\n` : "";
    if (tag === "h3") return inner.trim() ? `### ${inner.trim()}\n\n` : "";
    if (tag === "blockquote") {
      const lines = inner
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((l) => `> ${l}`);
      return lines.length ? `${lines.join("\n")}\n\n` : "";
    }
    if (tag === "li") {
      const parentTag = node.parentElement?.tagName.toLowerCase();
      const prefix = parentTag === "ol" ? "1. " : "- ";
      return `${prefix}${inner.trim()}\n`;
    }
    if (tag === "ul" || tag === "ol") return `${inner.trim()}\n\n`;
    if (tag === "p" || tag === "div")
      return inner.trim() ? `${inner.trim()}\n\n` : "";
    return inner;
  }

  return [...container.childNodes]
    .map(serializeNode)
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function download(name, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function execWysiwyg(cmd, val = null) {
  const editor = $("annotEditor");
  if (!editor) return;
  if (annot.previewOnly) togglePreview(false);
  editor.focus();
  if (cmd === "highlight") {
    document.execCommand("hiliteColor", false, `${annot.color}66`);
  } else if (cmd === "math") {
    const tex = prompt("Enter LaTeX formula (e.g. x^2 + y^2 = r^2):");
    if (tex && tex.trim()) {
      document.execCommand("insertText", false, `$${tex.trim()}$`);
    }
  } else {
    document.execCommand(cmd, false, val);
  }
  editor.dispatchEvent(new Event("input", { bubbles: true }));
}

function togglePreview(forceState) {
  const next =
    typeof forceState === "boolean" ? forceState : !annot.previewOnly;
  annot.previewOnly = next;
  const editor = $("annotEditor");
  const preview = $("annotPreview");
  const btn = $("annotPanel")?.querySelector('[data-a="preview"]');
  if (!editor || !preview || !openNote) return;
  if (next) {
    preview.innerHTML = renderNotes(withImages(openNote));
    editor.hidden = true;
    preview.hidden = false;
    btn?.classList.add("is-active");
  } else {
    preview.hidden = true;
    editor.hidden = false;
    btn?.classList.remove("is-active");
    editor.focus();
  }
}

let openNote = null;
async function openNotes() {
  if (!state.currentBook) return showToast("Open a PDF to see its notes");
  toggleColorPopover(false);
  await noteQueue;
  openNote = await getNote(state.currentBook.name);
  annot.previewOnly = false;
  $("annotTitle").textContent = openNote.book;
  const editor = $("annotEditor");
  const preview = $("annotPreview");
  editor.innerHTML = openNote.md ? renderNotes(withImages(openNote)) : "";
  preview.hidden = true;
  editor.hidden = false;
  $("annotPanel")
    .querySelector('[data-a="preview"]')
    ?.classList.remove("is-active");
  $("annotPanel").hidden = false;
}

function setMode(mode) {
  annot.selecting = mode === "select";
  annot.boxing = mode === "box";
  document.documentElement.classList.toggle("annot-selecting", annot.selecting);
  document.documentElement.classList.toggle("annot-boxing", annot.boxing);
  if (!annot.selecting) window.getSelection().removeAllRanges();
}

function exportNotes(kind) {
  if (!openNote) return;
  const name = openNote.book.replace(/\.pdf$/i, "");
  const md = withImages(openNote);
  if (kind === "md") return download(`${name}.md`, md, "text/markdown");
  download(
    `${name}.html`,
    `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(name)}</title><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.css"><style>body{max-width:720px;margin:auto;padding:16px;font-family:sans-serif}img{max-width:100%}</style><body>${renderNotes(md)}</body>`,
    "text/html",
  );
}

function setAnnotations(on) {
  annot.on = on;
  write("fv_annot_on", on);
  document.documentElement.classList.toggle("annot-on", on);
  const navRow = $("mobileBottomNav")?.firstElementChild;
  if (navRow) {
    navRow.style.gridTemplateColumns = on ? "repeat(5, 1fr)" : "";
  }
  if (!on) {
    setMode(null);
    toggleColorPopover(false);
    if ($("annotPanel")) $("annotPanel").hidden = true;
  }
  if (annot.page && state.pdfDoc)
    onPageRendered(annot.page.page, annot.page.viewport);
}

function annotToggleButton() {
  const b = document.createElement("button");
  b.type = "button";
  b.className =
    "w-full min-h-[46px] px-3.5 rounded-xl text-xs font-semibold flex justify-between items-center";
  b.style.backgroundColor = "var(--bg-elevated)";
  b.textContent = `Annotations: ${annot.on ? "ON" : "OFF"}`;
  b.onclick = () => {
    setAnnotations(!annot.on);
    openDisplaySheet();
  };
  return b;
}

function normalizeHex(val) {
  if (!val) return null;
  let hex = String(val).trim();
  if (!hex.startsWith("#")) hex = `#${hex}`;
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : null;
}

function selectAnnotColor(rawHex) {
  const hex = normalizeHex(rawHex);
  if (!hex) return;
  annot.color = hex;

  const picker = $("annotColor");
  const hexInput = $("annotHexInput");
  const dot = $("annotColorDot");
  if (picker) picker.value = hex;
  if (hexInput && document.activeElement !== hexInput)
    hexInput.value = hex.toUpperCase();
  if (dot) dot.style.backgroundColor = hex;

  document.querySelectorAll("#annotColorPopover .swatch-btn").forEach((btn) => {
    btn.classList.toggle(
      "is-selected",
      btn.dataset.color?.toLowerCase() === hex,
    );
  });
}

function toggleColorPopover(force) {
  const pop = $("annotColorPopover");
  const trigger = $("annotColorTrigger");
  if (!pop) return;
  const open = typeof force === "boolean" ? force : pop.hidden;
  pop.hidden = !open;
  trigger?.classList.toggle("is-open", open);
  if (open) {
    if (open) {
      const hexInput = $("annotHexInput");
      if (hexInput) hexInput.value = annot.color.toUpperCase();
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  if (!$("annotPanel")) {
    document.body.insertAdjacentHTML(
      "beforeend",
      `
      <section id="annotPanel" hidden>
        <div class="annot-header">
          <button type="button" data-a="close">Done</button>
          <strong id="annotTitle" class="text-xs font-bold truncate"></strong>
          <button type="button" data-a="preview">Preview</button>
        </div>
        <div class="annot-row" role="toolbar" aria-label="WYSIWYG formatting">
          <button type="button" data-a="h2" title="Heading">H2</button>
          <button type="button" data-a="bold" title="Bold"><b>B</b></button>
          <button type="button" data-a="italic" title="Italic"><i>I</i></button>
          <button type="button" data-a="noteUnderline" title="Underline"><u>U</u></button>
          <button type="button" data-a="list" title="Bullet List">• List</button>
          <button type="button" data-a="quote" title="Quote">“Quote</button>
          <button type="button" data-a="math" title="Math formula">∑ Math</button>
          <button type="button" data-a="md">.md</button>
          <button type="button" data-a="html">.html</button>
        </div>
        <div class="annot-workspace">
          <div
            id="annotEditor"
            contenteditable="true"
            role="textbox"
            aria-multiline="true"
            data-placeholder="Write formatted notes here. Highlights, captures, and $KaTeX$ appear directly in your note."
          ></div>
          <div id="annotPreview" hidden></div>
        </div>
      </section>`,
    );
  }

  const actions = {
    select: () => setMode(annot.selecting ? null : "select"),
    box: () => setMode(annot.boxing ? null : "box"),
    highlight: () => addMark("highlight"),
    underline: () => addMark("underline"),
    strike: () => addMark("strike"),
    copy: copySelection,
    undo: undoMark,
    redo: redoMark,
    palette: () => toggleColorPopover(),
    h2: () => execWysiwyg("formatBlock", "H2"),
    bold: () => execWysiwyg("bold"),
    italic: () => execWysiwyg("italic"),
    noteUnderline: () => execWysiwyg("underline"),
    list: () => execWysiwyg("insertUnorderedList"),
    quote: () => execWysiwyg("formatBlock", "BLOCKQUOTE"),
    math: () => execWysiwyg("math"),
    preview: () => togglePreview(),
    md: () => exportNotes("md"),
    html: () => exportNotes("html"),
    close: () => {
      $("annotPanel").hidden = true;
    },
  };

  ["annotBar", "annotPanel"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) e.preventDefault();
    });
    el.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-a]");
      if (!btn) return;
      actions[btn.dataset.a]?.();
    });
  });

  document.querySelectorAll("#annotColorPopover .swatch-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectAnnotColor(btn.dataset.color);
      toggleColorPopover(false);
    });
  });

  $("annotColor")?.addEventListener("input", (e) =>
    selectAnnotColor(e.target.value),
  );

  $("annotHexInput")?.addEventListener("input", (e) => {
    const valid = normalizeHex(e.target.value);
    if (valid) selectAnnotColor(valid);
  });

  $("annotHexInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      toggleColorPopover(false);
    }
  });

  document.addEventListener("pointerdown", (e) => {
    const pop = $("annotColorPopover");
    if (
      pop &&
      !pop.hidden &&
      !pop.contains(e.target) &&
      !e.target.closest("#annotColorTrigger")
    ) {
      toggleColorPopover(false);
    }
  });

  $("annotEditor")?.addEventListener("input", (e) => {
    if (!openNote) return;
    const md = htmlToMarkdown(e.currentTarget, openNote);
    openNote.md = md;
    updateNote(openNote.book, (note) => {
      note.md = md;
      note.images = { ...note.images, ...openNote.images };
    }).catch(() => {});
  });

  ["touchstart", "touchmove", "touchend", "mousedown"].forEach((type) =>
    els.canvasFrame?.addEventListener(
      type,
      (e) => {
        if (annot.selecting || annot.boxing) e.stopPropagation();
      },
      { passive: true },
    ),
  );

  if (!$("tabNotesBtn") && $("mobileBottomNav")?.firstElementChild) {
    const tab = document.createElement("button");
    tab.id = "tabNotesBtn";
    tab.type = "button";
    tab.className =
      "annot-only min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium";
    tab.style.color = "var(--text-muted)";
    tab.innerHTML =
      '<i data-lucide="notebook-pen" class="lucide-icon"></i><span>Notes</span>';
    tab.onclick = openNotes;
    $("mobileBottomNav").firstElementChild.appendChild(tab);
  } else {
    $("tabNotesBtn")?.addEventListener("click", openNotes);
  }

  $("headerNotesBtn")?.addEventListener("click", openNotes);
  selectAnnotColor(annot.color);
  window.lucide?.createIcons?.();

  migrateNotes().catch(console.warn);
  setAnnotations(read("fv_annot_on", false));
});

window.addEventListener('DOMContentLoaded', () => {
  const pop = $('annotColorPopover');
  if (!pop) return;
  pop.insertAdjacentHTML('afterbegin', `
    <div id="svBox"><span id="svDot"></span></div>
    <input type="range" id="hueBar" min="0" max="360" value="50" aria-label="Hue">`);
  const box = $('svBox'), dot = $('svDot'), hue = $('hueBar');
  let h = 50, s = 1, v = 1;

  const toHex = () => '#' + [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6;
    const c = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  }).join('');

  const paint = () => {
    box.style.backgroundColor = `hsl(${h} 100% 50%)`;
    dot.style.left = `${s * 100}%`;
    dot.style.top = `${(1 - v) * 100}%`;
    hue.value = h;
  };

  const apply = () => {
    paint();
    selectAnnotColor(toHex());
    $('annotHexInput').value = annot.color.toUpperCase();
  };

  const sync = () => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(annot.color.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (d) h = Math.round(60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4));
    s = max ? d / max : 0;
    v = max;
    paint();
  };

  const pick = (e) => {
    const r = box.getBoundingClientRect();
    s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    v = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    apply();
  };

  box.onpointerdown = (e) => { e.preventDefault(); box.setPointerCapture(e.pointerId); pick(e); };
  box.onpointermove = (e) => { if (box.hasPointerCapture(e.pointerId)) pick(e); };
  hue.oninput = () => { h = Number(hue.value); apply(); };

  $('annotColorTrigger')?.addEventListener('click', sync);
  $('annotHexInput')?.addEventListener('input', () => setTimeout(sync));
  sync();
});
