'use strict';

// =====================================================================
// NAVIGATION & TABS (MOBILE + WIDE DESKTOP)
// =====================================================================
function syncTabVisuals() {
  const mapping = [
    { key: 'library', btn: els.tabLibraryBtn },
    { key: 'reader', btn: els.tabReaderBtn },
    { key: 'bookmarks', btn: els.tabBookmarksBtn },
    { key: 'display', btn: els.tabDisplayBtn },
  ];
  mapping.forEach(({ key, btn }) => {
    if (!btn) return;
    const active = state.activeTab === key;
    btn.style.color = active ? 'var(--accent)' : 'var(--text-muted)';
    btn.className = `min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${active ? 'font-semibold' : 'font-medium'}`;
  });
}

function syncHeaderMode() {
  const showBookHeader = Boolean(state.currentBook) && (isWideScreen() || state.activeTab === 'reader');
  if (showBookHeader) {
    els.headerBrandBlock.classList.add('hidden');
    els.headerBookBlock.classList.remove('hidden');
    els.headerPageControls.classList.remove('hidden');
    els.headerPageControls.classList.add('flex');
    if (!isWideScreen()) {
      els.headerBackBtn.classList.remove('hidden');
      els.headerBackBtn.classList.add('flex');
    } else {
      els.headerBackBtn.classList.add('hidden');
      els.headerBackBtn.classList.remove('flex');
    }
  } else {
    els.headerBackBtn.classList.add('hidden');
    els.headerBackBtn.classList.remove('flex');
    els.headerBookBlock.classList.add('hidden');
    els.headerPageControls.classList.add('hidden');
    els.headerPageControls.classList.remove('flex');
    els.headerBrandBlock.classList.remove('hidden');
  }
}

function setActiveTab(tab) {
  state.activeTab = tab;
  syncTabVisuals();

  if (state.gestureFullscreen) {
    els.libraryPanel.classList.add('hidden');
    els.libraryPanel.classList.remove('flex');
    els.readerPanel.classList.remove('hidden');
    els.readerPanel.classList.add('flex');
    if (tab === 'bookmarks') openBookmarksSheet();
    if (tab === 'display') openDisplaySheet();
    if (state.pdfDoc) {
      requestAnimationFrame(() => renderActivePage({ preserveScroll: true }));
    }
    return;
  }

  if (isWideScreen()) {
    els.libraryPanel.classList.remove('hidden');
    els.libraryPanel.classList.add('flex');
    els.readerPanel.classList.remove('hidden');
    els.readerPanel.classList.add('flex');
    syncHeaderMode();
    if (tab === 'bookmarks') openBookmarksSheet();
    if (tab === 'display') openDisplaySheet();
    if (state.pdfDoc) {
      requestAnimationFrame(() => renderActivePage({ preserveScroll: true }));
    }
    return;
  }

  if (tab === 'reader') {
    els.libraryPanel.classList.add('hidden');
    els.libraryPanel.classList.remove('flex');
    els.readerPanel.classList.remove('hidden');
    els.readerPanel.classList.add('flex');
    syncHeaderMode();
    if (state.pdfDoc) {
      requestAnimationFrame(() => renderActivePage({ preserveScroll: true }));
    }
  } else if (tab === 'library') {
    els.readerPanel.classList.add('hidden');
    els.readerPanel.classList.remove('flex');
    els.libraryPanel.classList.remove('hidden');
    els.libraryPanel.classList.add('flex');
    syncHeaderMode();
  } else if (tab === 'bookmarks') {
    openBookmarksSheet();
  } else if (tab === 'display') {
    openDisplaySheet();
  }
}
