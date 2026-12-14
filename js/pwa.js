'use strict';

// =====================================================================
// PWA MANIFEST, SVG ICONS, SERVICE WORKER, INSTALL, SHARE & FILE LAUNCHER
// =====================================================================
function isRunningStandalone() {
  return (
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

function updatePwaStatusUI() {
  const online = navigator.onLine !== false;
  if (els.pwaStatusText && els.pwaStatusDot) {
    if (!online) {
      els.pwaStatusDot.className = 'w-2 h-2 rounded-full bg-amber-500 shrink-0';
      els.pwaStatusText.textContent = 'Offline Mode';
    } else if (state.swActive) {
      els.pwaStatusDot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
      els.pwaStatusText.textContent = isRunningStandalone() ? 'Installed • Offline Ready' : 'Offline Ready';
    } else if (state.swSandboxFallback) {
      els.pwaStatusDot.className = 'w-2 h-2 rounded-full bg-sky-500 shrink-0';
      els.pwaStatusText.textContent = 'Sandbox Preview';
    } else {
      els.pwaStatusDot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
      els.pwaStatusText.textContent = 'PWA Ready';
    }
  }

  const canInstall = Boolean(state.deferredInstallPrompt) && !isRunningStandalone();
  if (els.headerInstallBtn) {
    els.headerInstallBtn.classList.toggle('hidden', !canInstall);
    els.headerInstallBtn.classList.toggle('flex', canInstall);
  }
  if (els.libraryInstallBtn) {
    els.libraryInstallBtn.classList.toggle('hidden', !canInstall);
    els.libraryInstallBtn.classList.toggle('inline-flex', canInstall);
  }
}

async function triggerPwaInstallPrompt() {
  if (!state.deferredInstallPrompt) {
    openInstallGuideSheet();
    return;
  }
  try {
    state.deferredInstallPrompt.prompt();
    const choice = await state.deferredInstallPrompt.userChoice;
    if (choice && choice.outcome === 'accepted') {
      showToast('Installing FolioVault Reader…');
    }
    state.deferredInstallPrompt = null;
    updatePwaStatusUI();
  } catch (_) {
    openInstallGuideSheet();
  }
}

function openInstallGuideSheet() {
  const standalone = isRunningStandalone();
  openSheet({
    title: 'Install FolioVault Reader',
    subtitle: standalone ? 'Running in standalone app mode' : 'Add to your home screen for distraction-free offline reading',
    renderContent(body) {
      if (standalone) {
        const badge = document.createElement('div');
        badge.className = 'p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2.5';
        badge.style.backgroundColor = 'var(--accent-soft)';
        badge.style.color = 'var(--accent)';
        badge.innerHTML = `
          <i data-lucide="check-circle-2" class="lucide-icon shrink-0"></i>
          <span>FolioVault Reader is already installed and running as a standalone app.</span>
        `;
        body.appendChild(badge);
      } else if (state.deferredInstallPrompt) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-full min-h-[46px] px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition';
        btn.style.backgroundColor = 'var(--accent)';
        btn.innerHTML = `
          <i data-lucide="download" class="lucide-icon-sm"></i>
          <span>Install FolioVault App Now</span>
        `;
        btn.onclick = () => {
          closeSheet();
          triggerPwaInstallPrompt();
        };
        body.appendChild(btn);
      }

      const steps = [
        {
          icon: 'smartphone',
          platform: 'Android / Chrome / Edge',
          detail: 'Tap the browser menu (⋮) in the top-right corner and select "Install app" or "Add to Home screen".',
        },
        {
          icon: 'share',
          platform: 'iPhone / iPad (Safari)',
          detail: 'Tap the Share button at the bottom of Safari, scroll down, and tap "Add to Home Screen".',
        },
        {
          icon: 'monitor',
          platform: 'Desktop Chrome / Edge',
          detail: 'Click the Install icon in the right side of the address bar to launch FolioVault in its own window.',
        },
      ];

      steps.forEach((step) => {
        const card = document.createElement('div');
        card.className = 'p-3.5 rounded-xl flex items-start gap-3';
        card.style.backgroundColor = 'var(--bg-elevated)';
        card.style.border = '1px solid var(--border-subtle)';
        card.innerHTML = `
          <i data-lucide="${step.icon}" class="lucide-icon-sm mt-0.5 shrink-0" style="color: var(--accent);"></i>
          <div class="text-xs leading-relaxed">
            <p class="font-bold">${step.platform}</p>
            <p class="mt-0.5" style="color: var(--text-muted);">${step.detail}</p>
          </div>
        `;
        body.appendChild(card);
      });
      refreshIcons();
    },
  });
}

// ---------------------------------------------------------------------
// WEB SHARE TARGET (INCOMING)
// ---------------------------------------------------------------------
function extractSharedHttpUrl(rawUrl, rawText) {
  const candidates = [rawUrl, ...(String(rawText || '').match(/https?:\/\/[^\s]+/gi) || [])];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.href;
      }
    } catch (_) {}
  }
  return '';
}

async function consumeSharedTargetContent() {
  if (!('serviceWorker' in navigator)) return;

  const params = new URLSearchParams(window.location.search);
  const hasShareFlag = params.has('share-target');
  if (hasShareFlag) {
    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, '', cleanUrl || './');
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const sw = reg.active || navigator.serviceWorker.controller;
    if (!sw) return;

    const { payload } = await new Promise((resolve) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => resolve({ payload: null }), 4000);
      channel.port1.onmessage = (e) => {
        clearTimeout(timeout);
        resolve(e.data || { payload: null });
      };
      sw.postMessage({ type: 'CONSUME_SHARED_CONTENT' }, [channel.port2]);
    });

    if (!payload) return;

    // 1. Incoming PDF files shared from OS Share Sheet
    if (Array.isArray(payload.files) && payload.files.length > 0) {
      if (typeof handleImportedFiles === 'function') {
        await handleImportedFiles(payload.files);
      }
      return;
    }

    // 2. Incoming URL (or URL embedded in shared text, common on Android)
    const sharedUrl = extractSharedHttpUrl(payload.url, payload.text);
    if (sharedUrl) {
      if (typeof openRemotePdfDialog === 'function') {
        openRemotePdfDialog(sharedUrl);
      } else if (els.remoteUrlInput) {
        els.remoteUrlInput.value = sharedUrl;
        showToast('Shared PDF link ready to load');
      }
    }
  } catch (_) {}
}

// ---------------------------------------------------------------------
// WEB SHARE API (OUTGOING)
// ---------------------------------------------------------------------
async function shareWithWebShareApi({ title, text, url, file } = {}) {
  if (!navigator.share) {
    if (url && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      showToast('Link copied to clipboard');
      return true;
    }
    showToast('Sharing is not supported on this browser');
    return false;
  }

  try {
    const shareData = {};
    if (title) shareData.title = title;
    if (text) shareData.text = text;
    if (url) shareData.url = url;

    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      shareData.files = [file];
    }

    await navigator.share(shareData);
    return true;
  } catch (err) {
    if (err && err.name !== 'AbortError') {
      showToast('Could not complete share');
    }
    return false;
  }
}

// ---------------------------------------------------------------------
// SERVICE WORKER & LAUNCH QUEUE INITIALIZATION
// ---------------------------------------------------------------------
async function setupPwaManifestAndServiceWorker() {
  try {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) throw new Error('unsupported');
    await navigator.serviceWorker.register('../sw.js');
    state.swActive = true;
  } catch (_) {
    state.swSandboxFallback = true;
  }

  // Handle OS "Open with FolioVault" PDF file launches when installed as a PWA
  if ('launchQueue' in window && window.launchQueue && typeof window.launchQueue.setConsumer === 'function') {
    try {
      window.launchQueue.setConsumer(async (launchParams) => {
        if (!launchParams || !Array.isArray(launchParams.files) || !launchParams.files.length) return;
        const files = [];
        for (const handle of launchParams.files) {
          try {
            const file = await handle.getFile();
            if (file) files.push(file);
          } catch (_) {}
        }
        if (files.length) {
          await handleImportedFiles(files);
        }
      });
    } catch (_) {}
  }

  // Consume any incoming Web Share Target payload cached by sw.js
  if (state.swActive) {
    await consumeSharedTargetContent();
  }

  updatePwaStatusUI();
}
