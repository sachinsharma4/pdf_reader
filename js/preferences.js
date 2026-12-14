'use strict';

// =====================================================================
// DISPLAY THEMES & PAGE TRANSITIONS
// =====================================================================

function updateDisplayToggleIcon(themeKey) {
  const btn = els.headerDisplayBtn || document.getElementById('headerDisplayBtn');
  if (!btn) return;

  const iconName = THEME_ICONS[themeKey] || 'sun-medium';
  btn.setAttribute('title', `Theme: ${themeKey} (tap to cycle)`);
  btn.setAttribute('aria-label', `Theme: ${themeKey}. Tap to switch theme`);

  // Supports both Lucide SVG replacement and fresh <i data-lucide="..."> elements
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    btn.innerHTML = `<i data-lucide="${iconName}" class="lucide-icon-sm"></i>`;
    window.lucide.createIcons({ root: btn });
  } else {
    const iconEl = btn.querySelector('i, svg');
    if (iconEl) iconEl.setAttribute('data-lucide', iconName);
  }
}

function cycleTheme() {
  const list = Array.isArray(THEMES) && THEMES.length ? THEMES : ['paper', 'sepia', 'night'];
  const currentIdx = list.indexOf(state.theme);
  const nextTheme = list[(currentIdx + 1) % list.length];
  applyTheme(nextTheme);
  if (typeof showToast === 'function') {
    showToast(`Theme: ${nextTheme}`);
  }
}

function applyTheme(themeKey) {
  state.theme = THEMES.includes(themeKey) ? themeKey : 'paper';
  document.documentElement.setAttribute('data-theme', state.theme);
  if (els.pwaThemeColorMeta) {
    els.pwaThemeColorMeta.setAttribute('content', THEME_META_COLORS[state.theme] || '#ffffff');
  }
  updateDisplayToggleIcon(state.theme);
  try {
    localStorage.setItem('fv_theme', state.theme);
  } catch (_) {}
  updateSourceLabels();
}

function loadSavedPrefs() {
  try {
    const savedTheme = localStorage.getItem('fv_theme');
    if (THEMES.includes(savedTheme)) state.theme = savedTheme;

    const rawPrefs = localStorage.getItem('fv_prefs');
    if (rawPrefs) {
      const p = JSON.parse(rawPrefs);
      if (TRANSITIONS.includes(p.transition)) state.transition = p.transition;
      if (typeof p.einkFlash === 'boolean') state.einkFlash = p.einkFlash;
      if (typeof p.swipeToTurn === 'boolean') state.swipeToTurn = p.swipeToTurn;
      if (typeof p.gestureFullscreen === 'boolean') state.gestureFullscreen = p.gestureFullscreen;
    }

    const rawRemote = localStorage.getItem('fv_remote_books');
    state.savedRemoteBooks = rawRemote ? JSON.parse(rawRemote) : [];
    // Scrub passwords saved by earlier versions
    if (rawRemote) {
      localStorage.setItem('fv_remote_books', JSON.stringify(state.savedRemoteBooks.map(({ password, ...rest }) => rest)));
    }
  } catch (_) {}
}

function persistPrefs() {
  try {
    localStorage.setItem(
      'fv_prefs',
      JSON.stringify({
        transition: state.transition,
        einkFlash: state.einkFlash,
        swipeToTurn: state.swipeToTurn,
        gestureFullscreen: state.gestureFullscreen,
      })
    );
  } catch (_) {}
}

// =====================================================================
// GESTURE FULLSCREEN CONTROLLER
// =====================================================================
let gesturePeekTimer = null;

function showGesturePeekHud(durationMs = 2800) {
  if (!state.gestureFullscreen || !els.gesturePeekHud) return;
  els.gesturePeekHud.classList.remove('hidden');
  if (gesturePeekTimer) clearTimeout(gesturePeekTimer);
  gesturePeekTimer = setTimeout(() => {
    els.gesturePeekHud.classList.add('hidden');
  }, durationMs);
}

function hideGesturePeekHud() {
  if (gesturePeekTimer) {
    clearTimeout(gesturePeekTimer);
    gesturePeekTimer = null;
  }
  if (els.gesturePeekHud) {
    els.gesturePeekHud.classList.add('hidden');
  }
}

async function setGestureFullscreen(enabled, opts = {}) {
  const next = Boolean(enabled);
  if (next && !state.pdfDoc) {
    showToast('Open a book first for Gesture Fullscreen');
    return;
  }

  state.gestureFullscreen = next;
  persistPrefs();
  document.documentElement.classList.toggle('gesture-fullscreen', next);

  if (next) {
    setActiveTab('reader');
    if (!document.fullscreenElement && els.readerPanel?.requestFullscreen) {
      try {
        await els.readerPanel.requestFullscreen();
      } catch (_) {}
    }
    if (opts.announce !== false) {
      showToast('Gesture Fullscreen: 3-finger tap or 2-finger swipe down to exit');
    }
    showGesturePeekHud(2600);
  } else {
    hideGesturePeekHud();
    if (document.fullscreenElement && document.exitFullscreen) {
      try {
        await document.exitFullscreen();
      } catch (_) {}
    }
    setActiveTab('reader');
    if (opts.announce !== false) {
      showToast('Exited Gesture Fullscreen');
    }
  }

  if (state.pdfDoc) {
    requestAnimationFrame(() => renderActivePage({ preserveScroll: true }));
  }
}

function toggleGestureFullscreen(opts = {}) {
  return setGestureFullscreen(!state.gestureFullscreen, opts);
}

function openDisplaySheet() {
  openSheet({
    title: 'Display & Page Flip',
    subtitle: 'Reading modes, swipe flip, fullscreen & transitions',
    renderContent(body) {
      const modeLabel = document.createElement('p');
      modeLabel.className = 'text-xs font-bold uppercase tracking-wider';
      modeLabel.style.color = 'var(--text-muted)';
      modeLabel.textContent = 'Reading Mode';
      body.appendChild(modeLabel);

      const grid = document.createElement('div');
      grid.className = 'grid grid-cols-2 gap-2';
      THEMES.forEach((t) => {
        const selected = state.theme === t;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'min-h-[46px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-1.5 transition';
        btn.style.backgroundColor = selected ? 'var(--accent)' : 'var(--bg-elevated)';
        btn.style.color = selected ? '#FFFFFF' : 'var(--text-primary)';
        btn.style.border = `1px solid ${selected ? 'var(--accent)' : 'var(--border-subtle)'}`;
        btn.innerHTML = `
          <span class="inline-flex items-center gap-1.5 min-w-0">
            <i data-lucide="${THEME_ICONS[t] || 'sun-medium'}" class="lucide-icon-sm shrink-0"></i>
            <span class="truncate">${THEME_LABELS[t]}</span>
          </span>
          ${selected ? '<i data-lucide="check" class="lucide-icon-sm shrink-0"></i>' : ''}
        `;
        btn.onclick = () => {
          applyTheme(t);
          openDisplaySheet();
        };
        grid.appendChild(btn);
      });
      body.appendChild(grid);

      const swipeBtn = document.createElement('button');
      swipeBtn.type = 'button';
      swipeBtn.className = 'w-full min-h-[46px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition';
      swipeBtn.style.backgroundColor = state.swipeToTurn ? 'var(--accent-soft)' : 'var(--bg-elevated)';
      swipeBtn.style.border = '1px solid var(--border-subtle)';
      swipeBtn.innerHTML = `
        <span class="inline-flex items-start gap-2 text-left min-w-0">
          <i data-lucide="arrow-left-right" class="lucide-icon-sm mt-0.5 shrink-0" style="color: var(--accent);"></i>
          <span class="min-w-0">
            <span class="block">Swipe Left/Right to Flip Page</span>
            <span class="text-[11px] font-normal block" style="color: var(--text-muted);">Active at fit zoom (100%); paused while zoomed</span>
          </span>
        </span>
        <span class="px-2 py-0.5 rounded-md text-[11px] shrink-0" style="background-color: var(--bg-surface);">${state.swipeToTurn ? 'ON' : 'OFF'}</span>
      `;
      swipeBtn.onclick = () => {
        state.swipeToTurn = !state.swipeToTurn;
        persistPrefs();
        openDisplaySheet();
        showToast(state.swipeToTurn ? 'Swipe page flip ON' : 'Swipe page flip OFF');
      };
      body.appendChild(swipeBtn);

      const flashBtn = document.createElement('button');
      flashBtn.type = 'button';
      flashBtn.className = 'w-full min-h-[46px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition';
      flashBtn.style.backgroundColor = 'var(--bg-elevated)';
      flashBtn.style.border = '1px solid var(--border-subtle)';
      flashBtn.innerHTML = `
        <span class="inline-flex items-center gap-2 min-w-0">
          <i data-lucide="refresh-cw" class="lucide-icon-sm shrink-0"></i>
          <span class="truncate">E-Ink Ghosting Flash on Turn</span>
        </span>
        <span class="px-2 py-0.5 rounded-md text-[11px] shrink-0" style="background-color: var(--bg-surface);">${state.einkFlash ? 'ON' : 'OFF'}</span>
      `;
      flashBtn.onclick = () => {
        state.einkFlash = !state.einkFlash;
        persistPrefs();
        openDisplaySheet();
      };
      body.appendChild(flashBtn);

      const gfBtn = document.createElement('button');
      gfBtn.type = 'button';
      gfBtn.className = 'w-full min-h-[46px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition';
      gfBtn.style.backgroundColor = state.gestureFullscreen ? 'var(--accent-soft)' : 'var(--bg-elevated)';
      gfBtn.style.border = '1px solid var(--border-subtle)';
      gfBtn.innerHTML = `
        <span class="inline-flex items-start gap-2 text-left min-w-0">
          <i data-lucide="maximize-2" class="lucide-icon-sm mt-0.5 shrink-0" style="color: var(--accent);"></i>
          <span class="min-w-0">
            <span class="block">Gesture Fullscreen Mode</span>
            <span class="text-[11px] font-normal block" style="color: var(--text-muted);">3-finger tap, 2-finger double-tap/swipe-down, or long-press margin</span>
          </span>
        </span>
        <span class="px-2 py-0.5 rounded-md text-[11px] shrink-0" style="background-color: var(--bg-surface);">${state.gestureFullscreen ? 'ON' : 'OFF'}</span>
      `;
      gfBtn.onclick = async () => {
        closeSheet();
        await toggleGestureFullscreen();
      };
      body.appendChild(gfBtn);

      const installRowBtn = document.createElement('button');
      installRowBtn.type = 'button';
      installRowBtn.className = 'w-full min-h-[46px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition';
      installRowBtn.style.backgroundColor = 'var(--bg-elevated)';
      installRowBtn.style.border = '1px solid var(--border-subtle)';
      installRowBtn.innerHTML = `
        <span class="inline-flex items-center gap-2 min-w-0">
          <i data-lucide="smartphone" class="lucide-icon-sm shrink-0" style="color: var(--accent);"></i>
          <span class="truncate">${state.deferredInstallPrompt ? 'Install FolioVault App' : 'Install App / Home Screen Guide'}</span>
        </span>
        <span class="px-2 py-0.5 rounded-md text-[11px] shrink-0" style="background-color: var(--bg-surface);">${isRunningStandalone() ? 'Installed' : 'PWA'}</span>
      `;
      installRowBtn.onclick = () => {
        closeSheet();
        if (state.deferredInstallPrompt) {
          triggerPwaInstallPrompt();
        } else {
          openInstallGuideSheet();
        }
      };
      body.appendChild(installRowBtn);

      body.appendChild(annotToggleButton());

      const transLabel = document.createElement('p');
      transLabel.className = 'text-xs font-bold uppercase tracking-wider pt-1';
      transLabel.style.color = 'var(--text-muted)';
      transLabel.textContent = 'Page Transition';
      body.appendChild(transLabel);

      TRANSITIONS.forEach((tr) => {
        const selected = state.transition === tr;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-full min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition';
        btn.style.backgroundColor = selected ? 'var(--accent)' : 'var(--bg-elevated)';
        btn.style.color = selected ? '#FFFFFF' : 'var(--text-primary)';
        btn.style.border = `1px solid ${selected ? 'var(--accent)' : 'var(--border-subtle)'}`;
        btn.innerHTML = `
          <span class="inline-flex items-center gap-2 min-w-0">
            <i data-lucide="${TRANSITION_ICONS[tr] || 'zap'}" class="lucide-icon-sm shrink-0"></i>
            <span class="truncate">${TRANSITION_LABELS[tr]}</span>
          </span>
          ${selected ? '<i data-lucide="check" class="lucide-icon-sm shrink-0"></i>' : ''}
        `;
        btn.onclick = () => {
          state.transition = tr;
          persistPrefs();
          openDisplaySheet();
          showToast(`Transition: ${TRANSITION_LABELS[tr]}`);
        };
        body.appendChild(btn);
      });
      refreshIcons();
    },
  });
}
