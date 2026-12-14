'use strict';

// =====================================================================
// PDF.JS TEARDOWN, LEFT-SAFE 2D SCROLLING & ZOOM ENGINE
// =====================================================================
function setStatus(msg) {
  if (els.statusBadgeText) {
    els.statusBadgeText.textContent = msg;
  } else {
    els.statusBadge.textContent = msg;
  }
  els.statusBadge.classList.remove('hidden');
  refreshIcons();
}

function hideStatus() {
  els.statusBadge.classList.add('hidden');
}

async function teardownPdf() {
  if (state.renderTask) {
    try {
      state.renderTask.cancel();
    } catch (_) {}
    state.renderTask = null;
  }
  if (state.pdfDoc) {
    try {
      await state.pdfDoc.destroy();
    } catch (_) {}
    state.pdfDoc = null;
  }
  const ctx = els.pdfCanvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, els.pdfCanvas.width, els.pdfCanvas.height);
  els.pdfCanvas.width = 0;
  els.pdfCanvas.height = 0;
  state.renderedW = 0;
  state.renderedH = 0;
  els.pageSpacer.style.width = '0px';
  els.pageSpacer.style.height = '0px';
  els.canvasFrame.style.transform = '';
}

function getEffectiveZoom() {
  if (state.pinching) {
    return clamp(state.zoom * state.pinchFactor, MIN_ZOOM, MAX_ZOOM);
  }
  return clamp(state.zoom, MIN_ZOOM, MAX_ZOOM);
}

function syncZoomEdgeBar() {
  const eff = getEffectiveZoom();
  const vp = els.scrollViewport;
  const overflowing =
    Boolean(vp) && (vp.scrollWidth > vp.clientWidth + 2 || vp.scrollHeight > vp.clientHeight + 2);

  if (state.pdfDoc && (eff > 1.01 || overflowing)) {
    els.zoomPercentLabel.textContent = `${Math.round(eff * 100)}%`;
    els.zoomEdgeBar.classList.remove('hidden');
  } else {
    els.zoomEdgeBar.classList.add('hidden');
  }
}

function layoutSpacerAndScroll(targetW, targetH, desiredScrollLeft, desiredScrollTop) {
  const vp = els.scrollViewport;
  const availW = Math.max(120, vp.clientWidth - VIEWPORT_PADDING * 2);
  const availH = Math.max(120, vp.clientHeight - VIEWPORT_PADDING * 2);

  const w = Math.max(1, Math.round(targetW));
  const h = Math.max(1, Math.round(targetH));

  els.pageSpacer.style.width = `${w}px`;
  els.pageSpacer.style.height = `${h}px`;

  // Left-safe layout: when wider than available area, keep margin-left at VIEWPORT_PADDING
  // so scrollLeft = 0 always reveals the true left edge without flex clipping.
  if (w < availW) {
    const padLeft = Math.round((vp.clientWidth - w) / 2);
    els.pageSpacer.style.marginLeft = `${Math.max(VIEWPORT_PADDING, padLeft)}px`;
  } else {
    els.pageSpacer.style.marginLeft = `${VIEWPORT_PADDING}px`;
  }

  if (h < availH) {
    const padTop = Math.round((vp.clientHeight - h) / 2);
    els.pageSpacer.style.marginTop = `${Math.max(VIEWPORT_PADDING, padTop)}px`;
    els.pageSpacer.style.marginBottom = `${VIEWPORT_PADDING}px`;
  } else {
    els.pageSpacer.style.marginTop = `${VIEWPORT_PADDING}px`;
    els.pageSpacer.style.marginBottom = `${VIEWPORT_PADDING}px`;
  }

  const maxScrollLeft = Math.max(0, vp.scrollWidth - vp.clientWidth);
  const maxScrollTop = Math.max(0, vp.scrollHeight - vp.clientHeight);

  if (typeof desiredScrollLeft === 'number') {
    vp.scrollLeft = clamp(Math.round(desiredScrollLeft), 0, maxScrollLeft);
  } else {
    vp.scrollLeft = clamp(vp.scrollLeft, 0, maxScrollLeft);
  }

  if (typeof desiredScrollTop === 'number') {
    vp.scrollTop = clamp(Math.round(desiredScrollTop), 0, maxScrollTop);
  } else {
    vp.scrollTop = clamp(vp.scrollTop, 0, maxScrollTop);
  }

  syncZoomEdgeBar();
}

function scrollToLeftEdge() {
  const vp = els.scrollViewport;
  const maxTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
  vp.scrollLeft = 0;
  vp.scrollTop = clamp(vp.scrollTop, 0, maxTop);
  syncZoomEdgeBar();
}

function scrollToCenter() {
  const vp = els.scrollViewport;
  const maxLeft = Math.max(0, vp.scrollWidth - vp.clientWidth);
  const maxTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
  vp.scrollLeft = Math.round(maxLeft / 2);
  vp.scrollTop = clamp(vp.scrollTop, 0, maxTop);
  syncZoomEdgeBar();
}

async function computeFitMetrics() {
  if (!state.pdfDoc) return;
  const page = await state.pdfDoc.getPage(state.currentPage);
  const unscaled = page.getViewport({ scale: 1 });
  const availW = Math.max(200, els.scrollViewport.clientWidth - VIEWPORT_PADDING * 2);
  state.basePageW = unscaled.width;
  state.basePageH = unscaled.height;
  state.fitScale = clamp(availW / unscaled.width, 0.4, 3.0);
}

async function setZoomLevel(nextZoom, focalClientX = null, focalClientY = null) {
  if (!state.pdfDoc) return;
  const clampedZoom = clamp(+Number(nextZoom).toFixed(2), MIN_ZOOM, MAX_ZOOM);

  if (!state.basePageW || !state.basePageH || !state.fitScale) {
    await computeFitMetrics();
  }

  const vp = els.scrollViewport;
  const vpRect = vp.getBoundingClientRect();
  const fx = focalClientX !== null ? focalClientX - vpRect.left : vp.clientWidth / 2;
  const fy = focalClientY !== null ? focalClientY - vpRect.top : vp.clientHeight / 2;

  const spacerRect = els.pageSpacer.getBoundingClientRect();
  const curW = Math.max(1, state.renderedW || spacerRect.width || state.basePageW * state.fitScale * state.zoom);
  const curH = Math.max(1, state.renderedH || spacerRect.height || state.basePageH * state.fitScale * state.zoom);

  const normX = clamp((vp.scrollLeft + fx - (spacerRect.left - vpRect.left + vp.scrollLeft)) / curW, 0, 1);
  const normY = clamp((vp.scrollTop + fy - (spacerRect.top - vpRect.top + vp.scrollTop)) / curH, 0, 1);

  state.zoom = clampedZoom;
  state.pinchFactor = 1.0;
  state.pinching = false;
  els.canvasFrame.style.transform = '';
  els.pinchBadge.classList.add('hidden');

  const newW = Math.round(state.basePageW * state.fitScale * state.zoom);
  const newH = Math.round(state.basePageH * state.fitScale * state.zoom);

  await renderActivePage({
    preserveScroll: false,
    nextScrollLeft: normX * newW - fx,
    nextScrollTop: normY * newH - fy,
  });
}

async function resetToFitWidth() {
  if (!state.pdfDoc) return;
  state.zoom = 1.0;
  state.pinchFactor = 1.0;
  state.pinching = false;
  els.canvasFrame.style.transform = '';
  els.pinchBadge.classList.add('hidden');
  await computeFitMetrics();
  await renderActivePage({
    preserveScroll: false,
    nextScrollLeft: 0,
    nextScrollTop: 0,
  });
}

async function openBook(bookName) {
  const entry =
    state.books.find((b) => b.name === bookName) ||
    state.savedRemoteBooks.find((b) => b.name === bookName);
  if (!entry) {
    showToast('Book not found');
    return false;
  }

  try {
    setStatus(entry.isRemote ? 'Loading remote PDF…' : 'Opening PDF…');
    await teardownPdf();

    const savedProg = getBookProgress(bookName);
    let docConfig;

    if (entry.isRemote && entry.url) {
      docConfig = {
        url: applyCorsProxy(entry.url, entry.proxyPrefix),
        httpHeaders: buildAuthHeaders(entry.username, entry.password),
        disableAutoFetch: true,
        disableStream: true,
        rangeChunkSize: 65536 * 8,
      };
    } else {
      let buffer = entry._buf || null;
      if (!buffer && state.storageMode === 'os' && entry.handle) {
        const file = await entry.handle.getFile();
        buffer = await file.arrayBuffer();
      } else if (!buffer) {
        buffer = await dbGetPdfBuffer(bookName);
      }
      if (!buffer) {
        hideStatus();
        showToast('Unable to read PDF bytes');
        return false;
      }
      docConfig = {
        data: new Uint8Array(buffer),
        disableAutoFetch: true,
        disableStream: true,
      };
    }

    const pdfDoc = await pdfjsLib.getDocument({ ...docConfig, isEvalSupported: false }).promise;

    state.currentBook = { ...entry };
    state.pdfDoc = pdfDoc;
    state.totalPages = pdfDoc.numPages;
    state.currentPage = clamp(savedProg.page || 1, 1, pdfDoc.numPages);
    state.zoom = 1.0;
    state.pinchFactor = 1.0;
    state.pinching = false;

    els.headerBookTitle.textContent = bookName;
    els.readerEmptyEl.classList.add('hidden');
    els.scrollViewport.classList.remove('hidden');
    els.floatingReaderBar.classList.remove('hidden');

    saveBookProgress(bookName, {
      page: state.currentPage,
      totalPages: state.totalPages,
    });
    syncBookmarkUI(savedProg.bookmarks || []);
    renderLibraryList();
    renderContinueCard();
    setActiveTab('reader');

    await computeFitMetrics();
    await renderActivePage({
      preserveScroll: false,
      nextScrollLeft: 0,
      nextScrollTop: 0,
    });
    return true;
  } catch (err) {
    console.error(err);
    hideStatus();
    if (entry.isRemote && entry.url) {
      showToast('Failed to load remote PDF (check CORS or URL)');
      showSheetCorsHelper(
        entry.url,
        'This remote PDF could not be opened directly in the browser (likely blocked by CORS). Open in a new tab to download it.'
      );
    } else {
      showToast(`Could not open PDF: ${err.message || err}`);
    }
    return false;
  }
}

async function renderActivePage(opts = {}) {
  if (!state.pdfDoc) return;
  const direction = opts.direction || null;
  const preserveScroll = Boolean(opts.preserveScroll);
  const nextScrollLeft = opts.nextScrollLeft;
  const nextScrollTop = opts.nextScrollTop;

  if (state.renderTask) {
    try {
      state.renderTask.cancel();
    } catch (_) {}
    state.renderTask = null;
  }

  if (direction && state.transition !== 'instant' && !state.isTurning) {
    state.isTurning = true;
    const outAnim =
      state.transition === 'flip'
        ? direction === 'next'
          ? 'anim-flip-out-next'
          : 'anim-flip-out-prev'
        : direction === 'next'
        ? 'anim-slide-out-next'
        : 'anim-slide-out-prev';

    els.canvasFrame.classList.add(outAnim);
    await new Promise((r) => setTimeout(r, state.transition === 'flip' ? 170 : 125));
    els.canvasFrame.classList.remove(outAnim);
  }

  setStatus(`Page ${state.currentPage} of ${state.totalPages}`);

  try {
    await computeFitMetrics();
    const scale = state.fitScale * state.zoom;
    const page = await state.pdfDoc.getPage(state.currentPage);
    const viewport = page.getViewport({ scale });

    const cssW = Math.max(1, Math.round(viewport.width));
    const cssH = Math.max(1, Math.round(viewport.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    els.pdfCanvas.width = Math.max(1, Math.round(viewport.width * dpr));
    els.pdfCanvas.height = Math.max(1, Math.round(viewport.height * dpr));
    els.pdfCanvas.style.width = `${cssW}px`;
    els.pdfCanvas.style.height = `${cssH}px`;

    state.renderedW = cssW;
    state.renderedH = cssH;

    const ctx = els.pdfCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    state.renderTask = page.render({ canvasContext: ctx, viewport });
    await state.renderTask.promise;
    onPageRendered(page, viewport).catch(console.warn);

    const vp = els.scrollViewport;
    const sLeft =
      typeof nextScrollLeft === 'number'
        ? nextScrollLeft
        : preserveScroll
        ? vp.scrollLeft
        : 0;
    const sTop =
      typeof nextScrollTop === 'number'
        ? nextScrollTop
        : preserveScroll
        ? vp.scrollTop
        : 0;

    layoutSpacerAndScroll(cssW, cssH, sLeft, sTop);

    if (direction && state.transition !== 'instant') {
      const inAnim =
        state.transition === 'flip'
          ? direction === 'next'
            ? 'anim-flip-in-next'
            : 'anim-flip-in-prev'
          : direction === 'next'
          ? 'anim-slide-in-next'
          : 'anim-slide-in-prev';

      els.canvasFrame.classList.add(inAnim);
      setTimeout(() => {
        els.canvasFrame.classList.remove(inAnim);
        state.isTurning = false;
      }, 240);
    } else {
      state.isTurning = false;
    }

    if (state.theme === 'eink' && state.einkFlash && direction) {
      els.pdfCanvas.classList.remove('anim-eink-flash');
      void els.pdfCanvas.offsetWidth;
      els.pdfCanvas.classList.add('anim-eink-flash');
      setTimeout(() => els.pdfCanvas.classList.remove('anim-eink-flash'), 250);
    }

    const counterText = `${state.currentPage} / ${state.totalPages}`;
    els.pageCounterLabel.textContent = counterText;
    els.headerPageLabel.textContent = counterText;
    els.headerBookMeta.textContent = `Page ${state.currentPage} of ${state.totalPages}`;

    els.prevPageBtn.disabled = state.currentPage <= 1;
    els.nextPageBtn.disabled = state.currentPage >= state.totalPages;
    els.headerPrevBtn.disabled = state.currentPage <= 1;
    els.headerNextBtn.disabled = state.currentPage >= state.totalPages;

    if (state.currentBook) {
      const updated = saveBookProgress(state.currentBook.name, {
        page: state.currentPage,
        totalPages: state.totalPages,
      });
      syncBookmarkUI(updated.bookmarks);
      renderContinueCard();
    }
  } catch (err) {
    state.isTurning = false;
    if (err?.name !== 'RenderingCancelledException') {
      console.error(err);
      showToast(`Render error: ${err.message || err}`);
    }
  } finally {
    hideStatus();
    state.renderTask = null;
  }
}

function goToPage(target, forcedDir = null) {
  if (!state.pdfDoc || state.isTurning) return;
  const pageNum = clamp(parseInt(target, 10) || 1, 1, state.totalPages);
  if (pageNum === state.currentPage) return;
  const dir = forcedDir || (pageNum > state.currentPage ? 'next' : 'prev');
  state.currentPage = pageNum;
  renderActivePage({
    direction: dir,
    preserveScroll: false,
    nextScrollLeft: 0,
    nextScrollTop: 0,
  });
}

function openJumpDialog() {
  if (!state.pdfDoc) return;
  openModal({
    title: 'Jump to Page',
    message: `Enter a page number between 1 and ${state.totalPages}.`,
    confirmLabel: 'Go',
    fields: [
      {
        id: 'pageInput',
        label: `Page (1–${state.totalPages})`,
        type: 'number',
        min: 1,
        max: state.totalPages,
        value: String(state.currentPage),
      },
    ],
    onConfirm(vals) {
      const num = parseInt(vals.pageInput, 10);
      if (!Number.isFinite(num) || num < 1 || num > state.totalPages) {
        showToast(`Enter 1 to ${state.totalPages}`);
        return false;
      }
      goToPage(num);
      return true;
    },
  });
}
