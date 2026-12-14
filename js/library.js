'use strict';

// =====================================================================
// STORAGE SOURCES & LIBRARY LIST
// =====================================================================
function updateSourceLabels() {
  let srcName = 'Device Vault';
  let iconName = 'hard-drive';
  let iconColor = 'var(--accent)';
  if (state.storageMode === 'os' && state.dirHandle) {
    srcName = state.dirHandle.name;
    iconName = 'folder-open';
    iconColor = '#10B981';
    els.folderActionLabel.textContent = state.dirHandle.name;
  } else if (state.storageMode === 'remote' && state.remoteFolderCfg) {
    try {
      srcName = new URL(state.remoteFolderCfg.url).hostname || 'Remote';
    } catch (_) {
      srcName = 'Remote';
    }
    iconName = 'globe';
    iconColor = '#F59E0B';
    els.folderActionLabel.textContent = 'Remote';
  } else {
    els.folderActionLabel.textContent = 'Folder';
  }
  els.sourcePillLabel.textContent = srcName;
  setIcon('sourceModeIcon', iconName, iconColor);
  els.headerThemeSub.textContent = `${THEME_LABELS[state.theme]} • ${srcName}`;
  refreshIcons();
}

async function connectLocalOsFolder() {
  if (!('showDirectoryPicker' in window)) {
    showToast('OS Folder picker not supported here — use Add PDF or Remote Folder');
    return;
  }
  try {
    let handle;
    try {
      handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    } catch (err) {
      if (err.name === 'AbortError') return;
      handle = await window.showDirectoryPicker({ mode: 'read' });
    }
    if (!handle) return;
    state.dirHandle = handle;
    state.remoteFolderCfg = null;
    state.storageMode = 'os';
    updateSourceLabels();
    await refreshLibrary();
    showToast(`Connected "${handle.name}"`);
  } catch (err) {
    if (err.name !== 'AbortError') {
      showToast(`Folder error: ${err.message || err}`);
    }
  }
}

async function refreshLibrary() {
  if (state.storageMode === 'os' && state.dirHandle) {
    const found = [];
    for await (const [name, handle] of state.dirHandle.entries()) {
      if (handle.kind === 'file' && name.toLowerCase().endsWith('.pdf')) {
        const file = await handle.getFile();
        found.push({
          name: file.name,
          size: file.size,
          lastModified: file.lastModified,
          handle,
          isRemote: false,
        });
      }
    }
    found.sort((a, b) => a.name.localeCompare(b.name));
    state.books = found;
  } else if (state.storageMode === 'remote' && state.remoteFolderCfg) {
    try {
      state.books = await fetchRemoteFolderList(state.remoteFolderCfg);
    } catch (_) {
      state.books = [...state.savedRemoteBooks];
    }
  } else {
    const vaultItems = await dbListPdfs();
    const merged = [...vaultItems];
    for (const rb of state.savedRemoteBooks) {
      if (!merged.some((m) => m.name === rb.name)) merged.push(rb);
    }
    merged.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
    state.books = merged;
  }
  renderLibraryList();
  renderContinueCard();
}

async function handleImportedFiles(fileList) {
  const pdfs = Array.from(fileList).filter(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
  );
  if (!pdfs.length) {
    showToast('No PDF file selected');
    return;
  }
  if (state.storageMode === 'remote') {
    state.storageMode = 'vault';
    state.remoteFolderCfg = null;
    updateSourceLabels();
  }
  let targetName = null;
  for (const f of pdfs) {
    const buf = await f.arrayBuffer();
    if (state.storageMode === 'vault') {
      await dbPutPdf(f.name, buf, f.lastModified || Date.now());
    } else {
      const idx = state.books.findIndex((b) => b.name === f.name);
      const item = { name: f.name, size: f.size, lastModified: f.lastModified || Date.now(), isRemote: false, _buf: buf };
      if (idx >= 0) state.books[idx] = item;
      else state.books.unshift(item);
    }
    targetName = f.name;
  }
  await refreshLibrary();
  if (targetName) {
    showToast(`Added ${targetName}`);
    await openBook(targetName);
  }
}

async function exportBookFile(book) {
  try {
    let blob;
    if (book.isRemote && book.url) {
      const res = await fetch(applyCorsProxy(book.url, book.proxyPrefix), {
        headers: buildAuthHeaders(book.username, book.password),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      blob = await res.blob();
    } else {
      let buf = book._buf;
      if (!buf && state.storageMode === 'os' && book.handle) {
        const f = await book.handle.getFile();
        buf = await f.arrayBuffer();
      } else if (!buf) {
        buf = await dbGetPdfBuffer(book.name);
      }
      if (!buf) throw new Error('PDF bytes unavailable');
      blob = new Blob([buf], { type: 'application/pdf' });
    }

    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = book.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
    showToast(`Exported ${book.name}`);
  } catch (err) {
    showToast(`Export failed: ${err.message || err}`);
    if (book.isRemote && book.url) {
      showSheetCorsHelper(book.url, 'Browser blocked direct download. Open in a new tab to save.');
    }
  }
}

function renderContinueCard() {
  const last = getLastOpenedName();
  if (!last) {
    els.continueReadingCardWrap.classList.add('hidden');
    return;
  }
  const exists =
    state.books.some((b) => b.name === last) ||
    state.savedRemoteBooks.some((b) => b.name === last);
  if (!exists) {
    els.continueReadingCardWrap.classList.add('hidden');
    return;
  }
  const prog = getBookProgress(last);
  const pct = prog.totalPages ? clamp(Math.round((prog.page / prog.totalPages) * 100), 0, 100) : 0;
  els.continueBookTitle.textContent = last;
  els.continueBookSub.textContent = prog.totalPages
    ? `Page ${prog.page} of ${prog.totalPages} (${pct}%)`
    : `Page ${prog.page}`;
  els.continueProgressFill.style.width = `${pct}%`;
  els.continueReadingCardWrap.classList.remove('hidden');
}

function renderLibraryList() {
  const query = els.librarySearchInput.value.trim().toLowerCase();
  const matches = state.books.filter((b) => b.name.toLowerCase().includes(query));

  if (!matches.length) {
    els.bookListEl.innerHTML = `
      <div class="rounded-2xl p-6 text-center space-y-3 my-2" style="background-color: var(--bg-elevated); border: 1px dashed var(--border-subtle);">
        <div class="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center" style="background-color: var(--accent-soft); color: var(--accent);">
          <i data-lucide="file-text" class="lucide-icon"></i>
        </div>
        <p class="text-sm font-semibold">${state.books.length === 0 ? 'No PDFs here yet' : 'No matching books'}</p>
        <p class="text-xs" style="color: var(--text-muted);">Add a PDF, generate a sample textbook, connect a folder, or open a remote URL.</p>
        <button id="shelfSampleBtn" type="button" class="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5" style="background-color: var(--accent);">
          <i data-lucide="sparkles" class="lucide-icon-sm"></i>
          <span>Create Sample PDF</span>
        </button>
      </div>
    `;
    refreshIcons();
    const sBtn = document.getElementById('shelfSampleBtn');
    if (sBtn) sBtn.onclick = createAndOpenSamplePdf;
    return;
  }

  els.bookListEl.innerHTML = matches
    .map((book) => {
      const prog = getBookProgress(book.name);
      const isActive = state.currentBook && state.currentBook.name === book.name;
      const pct = prog.totalPages ? clamp(Math.round((prog.page / prog.totalPages) * 100), 0, 100) : 0;
      const badgeIcon = book.isRemote ? 'globe' : 'file-text';
      return `
        <div data-book-name="${encodeURIComponent(book.name)}" class="book-card rounded-2xl p-3 flex items-center gap-3 cursor-pointer active:scale-[0.99] transition" style="background-color: var(--bg-elevated); border: 1px solid ${isActive ? 'var(--accent)' : 'var(--border-subtle)'};">
          <div class="w-11 h-12 rounded-xl flex items-center justify-center shrink-0 text-white" style="background-color: ${isActive ? 'var(--accent)' : book.isRemote ? '#475569' : '#64748B'};">
            <i data-lucide="${badgeIcon}" class="lucide-icon"></i>
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold truncate">${escapeHtml(book.name)}</p>
            <div class="flex items-center gap-2 text-[11px] mt-0.5" style="color: var(--text-muted);">
              <span>${formatBytes(book.size)}</span>
              <span>•</span>
              <span>Page ${prog.page}${prog.totalPages ? ` / ${prog.totalPages}` : ''}</span>
              ${prog.totalPages && pct > 0 ? `<span>(${pct}%)</span>` : ''}
            </div>
          </div>
          <button data-book-menu="${encodeURIComponent(book.name)}" type="button" aria-label="Book options" class="touch-target flex items-center justify-center rounded-xl shrink-0 -mr-1" style="color: var(--text-muted);">
            <i data-lucide="more-vertical" class="lucide-icon-sm"></i>
          </button>
        </div>
      `;
    })
    .join('');
  refreshIcons();
}
