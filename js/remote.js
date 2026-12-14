'use strict';

// =====================================================================
// REMOTE URL, PROXY, CORS FALLBACK & REMOTE FOLDER
// =====================================================================
function buildAuthHeaders(user, pass) {
  if (!user && !pass) return {};
  const token = btoa(unescape(encodeURIComponent(`${user || ''}:${pass || ''}`)));
  return { Authorization: `Basic ${token}` };
}

function applyCorsProxy(rawUrl, proxyPrefix) {
  const prefix = (proxyPrefix || '').trim();
  if (!prefix) return rawUrl;
  if (prefix.includes('{url}')) {
    return prefix.replace('{url}', encodeURIComponent(rawUrl));
  }
  return `${prefix}${encodeURIComponent(rawUrl)}`;
}

function writeRemoteBooks() {
  try {
    const safe = state.savedRemoteBooks.map(({ password, ...rest }) => rest);
    localStorage.setItem('fv_remote_books', JSON.stringify(safe));
  } catch (_) {}
}

function persistRemoteBook(entry) {
  const idx = state.savedRemoteBooks.findIndex((b) => b.name === entry.name || b.url === entry.url);
  if (idx >= 0) state.savedRemoteBooks[idx] = { ...state.savedRemoteBooks[idx], ...entry };
  else state.savedRemoteBooks.unshift(entry);
  try {
    writeRemoteBooks();
  } catch (_) {}
}

function removeRemoteBook(bookName) {
  state.savedRemoteBooks = state.savedRemoteBooks.filter((b) => b.name !== bookName);
  try {
    writeRemoteBooks();
  } catch (_) {}
}

function buildCorsHelpNode(targetUrl, reason, onImportClick) {
  const wrap = document.createElement('div');
  wrap.className = 'space-y-2.5';

  const p = document.createElement('p');
  p.className = 'text-xs leading-relaxed';
  p.style.color = 'var(--text-muted)';
  p.textContent = reason;
  wrap.appendChild(p);

  const row = document.createElement('div');
  row.className = 'flex flex-col sm:flex-row gap-2';

  const a = document.createElement('a');
  a.href = targetUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.className = 'flex-1 min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5';
  a.style.backgroundColor = 'var(--accent)';
  a.appendChild(createLucideIconEl('external-link', 'lucide-icon-sm'));
  const aLabel = document.createElement('span');
  aLabel.textContent = 'Open in New Tab to Download';
  a.appendChild(aLabel);

  const imp = document.createElement('button');
  imp.type = 'button';
  imp.className = 'flex-1 min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5';
  imp.style.backgroundColor = 'var(--bg-surface)';
  imp.style.border = '1px solid var(--border-subtle)';
  imp.appendChild(createLucideIconEl('file-up', 'lucide-icon-sm'));
  const impLabel = document.createElement('span');
  impLabel.textContent = 'Import Downloaded PDF';
  imp.appendChild(impLabel);
  imp.onclick = () => {
    if (typeof onImportClick === 'function') onImportClick();
    els.pdfFileInput.click();
  };

  row.appendChild(a);
  row.appendChild(imp);
  wrap.appendChild(row);
  refreshIcons();
  return wrap;
}

function showModalCorsHelper(targetUrl, reason) {
  els.modalHelperBox.innerHTML = '';
  els.modalHelperBox.appendChild(
    buildCorsHelpNode(targetUrl, reason, () => closeModal())
  );
  els.modalHelperBox.classList.remove('hidden');
}

function showSheetCorsHelper(targetUrl, reason) {
  openSheet({
    title: 'Remote Access Blocked (CORS)',
    subtitle: targetUrl,
    renderContent(body) {
      body.appendChild(
        buildCorsHelpNode(targetUrl, reason, () => closeSheet())
      );
    },
  });
}

function parseManifestJson(jsonData, baseUrl) {
  const arr = Array.isArray(jsonData)
    ? jsonData
    : Array.isArray(jsonData?.books)
    ? jsonData.books
    : Array.isArray(jsonData?.files)
    ? jsonData.files
    : [];
  const items = [];
  for (const entry of arr) {
    if (typeof entry === 'string') {
      const full = new URL(entry, baseUrl).href;
      const fileName = decodeURIComponent(new URL(full).pathname.split('/').pop() || 'Remote.pdf');
      items.push({
        name: fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`,
        url: full,
        size: 0,
        lastModified: Date.now(),
        isRemote: true,
      });
    } else if (entry && typeof entry.url === 'string') {
      const full = new URL(entry.url, baseUrl).href;
      const fallback = decodeURIComponent(new URL(full).pathname.split('/').pop() || 'Remote.pdf');
      const label = (entry.title || entry.name || fallback).trim();
      items.push({
        name: label.toLowerCase().endsWith('.pdf') ? label : `${label}.pdf`,
        url: full,
        size: Number(entry.size) || 0,
        lastModified: Date.now(),
        isRemote: true,
      });
    }
  }
  return items;
}

async function fetchRemoteFolderList(cfg) {
  const origin = new URL(cfg.url).origin;
  const items = await scanRemoteFolder(cfg);
  return items.map((item) =>
    new URL(item.url).origin === origin ? item : { ...item, username: '', password: '' }
  );
}

async function scanRemoteFolder(cfg) {
  const headers = buildAuthHeaders(cfg.username, cfg.password);
  const fetchUrl = applyCorsProxy(cfg.url, cfg.proxyPrefix);

  if (cfg.protocol === 'webdav' || cfg.protocol === 'auto') {
    try {
      const res = await fetch(fetchUrl, {
        method: 'PROPFIND',
        headers: {
          ...headers,
          Depth: '1',
          'Content-Type': 'application/xml; charset=utf-8',
        },
      });
      if (res.ok) {
        const xmlText = await res.text();
        const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
        const responses = Array.from(doc.getElementsByTagNameNS('*', 'response'));
        const found = [];
        for (const r of responses) {
          const hrefEl = r.getElementsByTagNameNS('*', 'href')[0];
          if (!hrefEl || !hrefEl.textContent) continue;
          const full = new URL(hrefEl.textContent.trim(), cfg.url).href;
          const path = decodeURIComponent(new URL(full).pathname);
          if (!path.toLowerCase().endsWith('.pdf')) continue;
          const lenEl = r.getElementsByTagNameNS('*', 'getcontentlength')[0];
          const size = lenEl ? Number(lenEl.textContent) || 0 : 0;
          const name = path.split('/').filter(Boolean).pop() || 'Remote.pdf';
          found.push({
            name,
            url: full,
            proxyPrefix: cfg.proxyPrefix || '',
            size,
            lastModified: Date.now(),
            isRemote: true,
            username: cfg.username || '',
            password: cfg.password || '',
          });
        }
        if (found.length || cfg.protocol === 'webdav') return found;
      }
    } catch (err) {
      if (cfg.protocol === 'webdav') throw err;
    }
  }

  const resp = await fetch(fetchUrl, { method: 'GET', headers });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const ctype = resp.headers.get('content-type') || '';
  const text = await resp.text();

  if (
    cfg.protocol === 'json' ||
    ctype.includes('application/json') ||
    text.trim().startsWith('[') ||
    text.trim().startsWith('{')
  ) {
    try {
      const parsed = JSON.parse(text);
      return parseManifestJson(parsed, cfg.url).map((b) => ({
        ...b,
        proxyPrefix: cfg.proxyPrefix || '',
        username: cfg.username || '',
        password: cfg.password || '',
      }));
    } catch (_) {
      if (cfg.protocol === 'json') throw new Error('Invalid JSON manifest');
    }
  }

  const html = new DOMParser().parseFromString(text, 'text/html');
  const links = Array.from(html.querySelectorAll('a[href]'));
  const list = [];
  for (const a of links) {
    const href = a.getAttribute('href');
    if (!href) continue;
    const full = new URL(href, cfg.url).href;
    const path = decodeURIComponent(new URL(full).pathname);
    if (path.toLowerCase().endsWith('.pdf')) {
      const rawLabel = (a.textContent || path.split('/').pop() || 'Remote.pdf').trim();
      const name = rawLabel.toLowerCase().endsWith('.pdf') ? rawLabel : `${rawLabel}.pdf`;
      list.push({
        name,
        url: full,
        proxyPrefix: cfg.proxyPrefix || '',
        size: 0,
        lastModified: Date.now(),
        isRemote: true,
        username: cfg.username || '',
        password: cfg.password || '',
      });
    }
  }
  return list;
}

function openRemoteUrlDialog() {
  openModal({
    title: 'Open Remote PDF URL',
    message: 'Load a PDF from a CORS-enabled URL, optionally with Basic Auth or a CORS proxy prefix.',
    confirmLabel: 'Open PDF',
    fields: [
      { id: 'url', label: 'PDF URL', type: 'url', placeholder: 'https://example.com/book.pdf', value: '' },
      { id: 'title', label: 'Title (Optional)', type: 'text', placeholder: 'Auto-detected from filename', value: '' },
      { id: 'proxy', label: 'CORS Proxy Prefix (Optional)', type: 'text', placeholder: 'e.g. https://proxy.example.com/?url=', value: '' },
      { id: 'user', label: 'Username (Optional)', type: 'text', placeholder: 'Basic Auth user', value: '' },
      { id: 'pass', label: 'Password (Optional)', type: 'password', placeholder: 'Basic Auth password', value: '' },
    ],
    async onConfirm(vals) {
      const rawUrl = (vals.url || '').trim();
      if (!rawUrl) {
        showToast('Enter a PDF URL');
        return false;
      }
      let parsed;
      try {
        parsed = new URL(rawUrl);
      } catch (_) {
        showToast('Invalid URL');
        return false;
      }
      const pathName = decodeURIComponent(parsed.pathname.split('/').pop() || 'Remote.pdf');
      let name = (vals.title || '').trim() || pathName;
      if (!name.toLowerCase().endsWith('.pdf')) name = `${name}.pdf`;

      const entry = {
        name,
        url: parsed.href,
        proxyPrefix: (vals.proxy || '').trim(),
        username: (vals.user || '').trim(),
        password: vals.pass || '',
        size: 0,
        lastModified: Date.now(),
        isRemote: true,
      };

      persistRemoteBook(entry);
      if (!state.books.some((b) => b.name === entry.name)) {
        state.books.unshift(entry);
      }
      renderLibraryList();
      renderContinueCard();

      const opened = await openBook(entry.name);
      if (!opened) {
        showModalCorsHelper(
          entry.url,
          'Could not fetch this PDF directly in the browser (often due to missing CORS headers). Open in a new tab to download it, then import into Device Vault.'
        );
        return false;
      }
      return true;
    },
  });
}

function openRemoteFolderDialog() {
  const prev = state.remoteFolderCfg || {};
  openModal({
    title: 'Connect Remote Folder',
    message: 'Connect a WebDAV folder (PROPFIND), JSON manifest, or HTML directory index.',
    confirmLabel: 'Connect',
    fields: [
      { id: 'url', label: 'Folder / Manifest URL', type: 'url', placeholder: 'https://example.com/pdfs/', value: prev.url || '' },
      {
        id: 'protocol',
        label: 'Folder Type',
        type: 'select',
        options: [
          { value: 'auto', label: 'Auto (WebDAV → JSON → HTML)' },
          { value: 'webdav', label: 'WebDAV (PROPFIND)' },
          { value: 'json', label: 'JSON Manifest' },
        ],
        value: prev.protocol || 'auto',
      },
      { id: 'proxy', label: 'CORS Proxy Prefix (Optional)', type: 'text', placeholder: 'https://proxy.example.com/?url=', value: prev.proxyPrefix || '' },
      { id: 'user', label: 'Username (Optional)', type: 'text', placeholder: '', value: prev.username || '' },
      { id: 'pass', label: 'Password (Optional)', type: 'password', placeholder: '', value: prev.password || '' },
    ],
    async onConfirm(vals) {
      const url = (vals.url || '').trim();
      if (!url) {
        showToast('Enter a folder URL');
        return false;
      }
      try {
        new URL(url);
      } catch (_) {
        showToast('Invalid URL');
        return false;
      }
      const cfg = {
        url,
        protocol: vals.protocol || 'auto',
        proxyPrefix: (vals.proxy || '').trim(),
        username: (vals.user || '').trim(),
        password: vals.pass || '',
      };
      setStatus('Scanning remote folder…');
      try {
        const items = await fetchRemoteFolderList(cfg);
        state.remoteFolderCfg = cfg;
        state.dirHandle = null;
        state.storageMode = 'remote';
        state.books = items;
        items.forEach((b) => persistRemoteBook(b));
        updateSourceLabels();
        renderLibraryList();
        renderContinueCard();
        showToast(`Loaded ${items.length} PDF${items.length === 1 ? '' : 's'}`);
        return true;
      } catch (err) {
        showToast(err.message || 'Remote folder failed');
        showModalCorsHelper(
          url,
          'Unable to read the remote folder due to CORS or network restrictions. Open in a new tab or import PDFs manually.'
        );
        return false;
      } finally {
        hideStatus();
      }
    },
  });
}
