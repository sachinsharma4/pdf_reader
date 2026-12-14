'use strict';

// =====================================================================
// INDEXEDDB VAULT
// =====================================================================
function initDB() {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'name' });
        }
      };
      req.onsuccess = (e) => {
        state.db = e.target.result;
        resolve(state.db);
      };
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

function dbPutPdf(name, buffer, lastModified = Date.now()) {
  return new Promise((resolve, reject) => {
    if (!state.db) {
      resolve();
      return;
    }
    try {
      const tx = state.db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        name,
        size: buffer.byteLength,
        lastModified,
        buffer,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

function dbGetPdfBuffer(name) {
  return new Promise((resolve) => {
    if (!state.db) {
      resolve(null);
      return;
    }
    try {
      const tx = state.db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(name);
      req.onsuccess = () => resolve(req.result ? req.result.buffer : null);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

function dbListPdfs() {
  return new Promise((resolve) => {
    if (!state.db) {
      resolve([]);
      return;
    }
    try {
      const tx = state.db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        resolve(
          (req.result || []).map((row) => ({
            name: row.name,
            size: row.size || (row.buffer ? row.buffer.byteLength : 0),
            lastModified: row.lastModified || Date.now(),
            isRemote: false,
          }))
        );
      };
      req.onerror = () => resolve([]);
    } catch (_) {
      resolve([]);
    }
  });
}

function dbDeletePdf(name) {
  return new Promise((resolve) => {
    if (!state.db) {
      resolve();
      return;
    }
    try {
      const tx = state.db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(name);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (_) {
      resolve();
    }
  });
}

async function dbRenamePdf(oldName, newName) {
  const buf = await dbGetPdfBuffer(oldName);
  if (!buf) return false;
  await dbPutPdf(newName, buf, Date.now());
  await dbDeletePdf(oldName);
  const prevMeta = getBookProgress(oldName);
  saveBookProgress(newName, prevMeta);
  if (getLastOpenedName() === oldName) {
    try {
      localStorage.setItem('fv_last_opened', newName);
    } catch (_) {}
  }
  return true;
}

// =====================================================================
// READING POSITION & BOOKMARKS (localStorage)
// =====================================================================
function progressStorageKey(bookName) {
  return `fv_prog_${encodeURIComponent(bookName)}`;
}

function normalizeBookmarks(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      if (typeof item === 'number') return { page: item, label: `Page ${item}` };
      if (item && typeof item.page === 'number') {
        return { page: item.page, label: (item.label || `Page ${item.page}`).trim() };
      }
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => a.page - b.page);
}

function getBookProgress(bookName) {
  try {
    const raw = localStorage.getItem(progressStorageKey(bookName));
    if (!raw) return { page: 1, totalPages: 0, bookmarks: [], updatedAt: 0 };
    const parsed = JSON.parse(raw);
    return {
      page: Math.max(1, Number(parsed.page) || 1),
      totalPages: Number(parsed.totalPages) || 0,
      bookmarks: normalizeBookmarks(parsed.bookmarks),
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch (_) {
    return { page: 1, totalPages: 0, bookmarks: [], updatedAt: 0 };
  }
}

function saveBookProgress(bookName, patch = {}) {
  const prev = getBookProgress(bookName);
  const next = {
    page: patch.page !== undefined ? patch.page : prev.page,
    totalPages: patch.totalPages !== undefined ? patch.totalPages : prev.totalPages,
    bookmarks: patch.bookmarks !== undefined ? normalizeBookmarks(patch.bookmarks) : prev.bookmarks,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(progressStorageKey(bookName), JSON.stringify(next));
    localStorage.setItem('fv_last_opened', bookName);
  } catch (_) {}
  return next;
}

function getLastOpenedName() {
  try {
    return localStorage.getItem('fv_last_opened') || '';
  } catch (_) {
    return '';
  }
}

function syncBookmarkUI(bookmarks = []) {
  const list = normalizeBookmarks(bookmarks);
  if (!state.currentBook) {
    els.headerBookmarkBtn.classList.add('hidden');
    els.headerBookmarkBtn.classList.remove('flex');
    els.bookmarkDot.classList.add('hidden');
    return;
  }
  els.headerBookmarkBtn.classList.remove('hidden');
  els.headerBookmarkBtn.classList.add('flex');

  const activeHere = list.some((b) => b.page === state.currentPage);
  els.headerBookmarkBtn.style.color = activeHere ? 'var(--accent)' : 'var(--text-primary)';
  setIcon('headerBookmarkIcon', activeHere ? 'bookmark-check' : 'bookmark');
  if (list.length > 0) {
    els.bookmarkDot.classList.remove('hidden');
  } else {
    els.bookmarkDot.classList.add('hidden');
  }
  refreshIcons();
}

function promptAddBookmark(defaultPage, onDone) {
  const bookName = state.currentBook.name;
  openModal({
    title: `Bookmark Page ${defaultPage}`,
    message: 'Optional short label for quick chapter or table recall.',
    confirmLabel: 'Save Bookmark',
    fields: [
      {
        id: 'bmLabel',
        label: 'Label',
        type: 'text',
        placeholder: `Page ${defaultPage}`,
        value: `Page ${defaultPage}`,
      },
    ],
    onConfirm(vals) {
      const label = (vals.bmLabel || '').trim() || `Page ${defaultPage}`;
      const cur = getBookProgress(bookName);
      const updated = normalizeBookmarks([
        ...cur.bookmarks.filter((b) => b.page !== defaultPage),
        { page: defaultPage, label },
      ]);
      saveBookProgress(bookName, { bookmarks: updated });
      syncBookmarkUI(updated);
      showToast(`Saved "${label}"`);
      if (typeof onDone === 'function') onDone(updated);
      return true;
    },
  });
}

function handleBookmarkButton() {
  if (!state.currentBook) {
    showToast('Open a book first');
    return;
  }
  const meta = getBookProgress(state.currentBook.name);
  const existing = meta.bookmarks.find((b) => b.page === state.currentPage);
  if (existing) {
    const next = meta.bookmarks.filter((b) => b.page !== state.currentPage);
    saveBookProgress(state.currentBook.name, { bookmarks: next });
    syncBookmarkUI(next);
    showToast(`Removed bookmark on page ${state.currentPage}`);
  } else {
    promptAddBookmark(state.currentPage);
  }
}

function openBookmarksSheet() {
  if (!state.currentBook) {
    showToast('Open a book to manage bookmarks');
    return;
  }
  const bookName = state.currentBook.name;
  openSheet({
    title: 'Bookmarks',
    subtitle: `${bookName} • Page ${state.currentPage} of ${state.totalPages}`,
    renderContent(body) {
      const meta = getBookProgress(bookName);
      const list = normalizeBookmarks(meta.bookmarks);

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'w-full min-h-[46px] px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition';
      addBtn.style.backgroundColor = 'var(--accent)';
      addBtn.textContent = `Bookmark Current Page (${state.currentPage})`;
      addBtn.onclick = () => {
        closeSheet();
        promptAddBookmark(state.currentPage, () => openBookmarksSheet());
      };
      body.appendChild(addBtn);

      if (!list.length) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-center py-4';
        empty.style.color = 'var(--text-muted)';
        empty.textContent = 'No bookmarks saved yet.';
        body.appendChild(empty);
        return;
      }

      list.forEach((bm) => {
        const card = document.createElement('div');
        card.className = 'min-h-[48px] px-3.5 py-2 rounded-xl flex items-center justify-between gap-2';
        card.style.backgroundColor = 'var(--bg-elevated)';
        card.style.border = '1px solid var(--border-subtle)';

        const goBtn = document.createElement('button');
        goBtn.type = 'button';
        goBtn.className = 'flex-1 text-left py-1 min-w-0 flex items-center gap-2.5';
        goBtn.innerHTML = `
          <i data-lucide="bookmark" class="lucide-icon-sm shrink-0" style="color: var(--accent);"></i>
          <span class="min-w-0 flex-1">
            <span class="text-xs font-semibold block truncate">${escapeHtml(bm.label)}</span>
            <span class="text-[11px] block" style="color: var(--text-muted);">Page ${bm.page}</span>
          </span>
        `;
        goBtn.onclick = () => {
          closeSheet();
          setActiveTab('reader');
          goToPage(bm.page);
        };

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.setAttribute('aria-label', `Delete bookmark on page ${bm.page}`);
        delBtn.className = 'min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-rose-500 inline-flex items-center gap-1 shrink-0';
        delBtn.appendChild(createLucideIconEl('trash-2', 'lucide-icon-sm'));
        const delSpan = document.createElement('span');
        delSpan.textContent = 'Delete';
        delBtn.appendChild(delSpan);
        delBtn.onclick = () => {
          const latest = getBookProgress(bookName);
          const next = latest.bookmarks.filter((item) => item.page !== bm.page);
          saveBookProgress(bookName, { bookmarks: next });
          if (state.currentBook && state.currentBook.name === bookName) {
            syncBookmarkUI(next);
          }
          openBookmarksSheet();
          showToast('Bookmark deleted');
        };

        card.appendChild(goBtn);
        card.appendChild(delBtn);
        body.appendChild(card);
      });
      refreshIcons();
    },
  });
}
