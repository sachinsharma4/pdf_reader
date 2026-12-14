'use strict';

// =====================================================================
// WIRING ALL CONTROLS & GLOBAL ERROR HANDLERS
// =====================================================================
function wireEvents() {
  els.headerInstallBtn.onclick = triggerPwaInstallPrompt;
  els.libraryInstallBtn.onclick = triggerPwaInstallPrompt;
  els.installGuideBtn.onclick = openInstallGuideSheet;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    updatePwaStatusUI();
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    updatePwaStatusUI();
    showToast('FolioVault Reader installed!');
  });

  window.addEventListener('online', () => {
    updatePwaStatusUI();
    showToast('Back online');
  });

  window.addEventListener('offline', () => {
    updatePwaStatusUI();
    showToast('Offline mode — Device Vault PDFs remain available');
  });

  els.tabLibraryBtn.onclick = () => setActiveTab('library');
  els.tabReaderBtn.onclick = () => setActiveTab('reader');
  els.tabBookmarksBtn.onclick = () => {
    state.activeTab = 'bookmarks';
    syncTabVisuals();
    openBookmarksSheet();
  };
  els.tabDisplayBtn.onclick = () => {
    state.activeTab = 'display';
    syncTabVisuals();
    openDisplaySheet();
  };

  els.headerBackBtn.onclick = () => {
    if (state.gestureFullscreen) {
      setGestureFullscreen(false);
    } else {
      setActiveTab('library');
    }
  };
  els.exitGestureFullscreenBtn.onclick = () => setGestureFullscreen(false);
  els.headerPrevBtn.onclick = () => goToPage(state.currentPage - 1, 'prev');
  els.headerNextBtn.onclick = () => goToPage(state.currentPage + 1, 'next');
  els.headerJumpBtn.onclick = openJumpDialog;
  els.headerBookmarkBtn.onclick = handleBookmarkButton;
  els.headerMenuBtn.onclick = () => {
    state.activeTab = 'display';
    syncTabVisuals();
    openDisplaySheet();
  };
  els.headerDisplayBtn?.addEventListener('click', (e) => {
  e.preventDefault();
  cycleTheme();
});

  els.headerSourceBtn.onclick = () => {
    openSheet({
      title: 'Library Source',
      subtitle: 'Switch between Device Vault, OS Folder, or Remote Folder',
      renderContent(body) {
        const makeOption = (iconName, label, onClick, isAccent = false) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'w-full min-h-[48px] px-4 rounded-xl text-left text-sm font-semibold flex items-center gap-2.5';
          btn.style.backgroundColor = isAccent ? 'var(--accent-soft)' : 'var(--bg-elevated)';
          if (isAccent) btn.style.color = 'var(--accent)';
          btn.appendChild(createLucideIconEl(iconName, 'lucide-icon-sm'));
          const span = document.createElement('span');
          span.textContent = label;
          btn.appendChild(span);
          btn.onclick = onClick;
          return btn;
        };

        const vaultBtn = makeOption('hard-drive', 'Device Vault (IndexedDB)', async () => {
          closeSheet();
          state.storageMode = 'vault';
          state.dirHandle = null;
          state.remoteFolderCfg = null;
          updateSourceLabels();
          await refreshLibrary();
          showToast('Switched to Device Vault');
        });

        const osBtn = makeOption('folder-open', 'Local OS Folder (showDirectoryPicker)', () => {
          closeSheet();
          connectLocalOsFolder();
        });

        const remBtn = makeOption('globe', 'Remote Folder (WebDAV / JSON / HTML)', () => {
          closeSheet();
          openRemoteFolderDialog();
        });

        body.appendChild(vaultBtn);
        body.appendChild(osBtn);
        body.appendChild(remBtn);

        if (state.storageMode !== 'vault') {
          const refBtn = makeOption('refresh-cw', 'Refresh Current Folder', async () => {
            closeSheet();
            await refreshLibrary();
            showToast('Refreshed');
          }, true);
          body.appendChild(refBtn);
        }
        refreshIcons();
      },
    });
  };

  // Library actions
  els.addLocalPdfBtn.onclick = () => els.pdfFileInput.click();
  els.emptyAddBtn.onclick = () => els.pdfFileInput.click();
  els.samplePdfBtn.onclick = createAndOpenSamplePdf;
  els.emptySampleBtn.onclick = createAndOpenSamplePdf;
  els.remoteUrlBtn.onclick = openRemoteUrlDialog;
  els.emptyUrlBtn.onclick = openRemoteUrlDialog;

  els.folderSourceBtn.onclick = () => {
    openSheet({
      title: 'Connect Folder',
      subtitle: 'Choose a local directory or a remote server folder',
      renderContent(body) {
        const osBtn = document.createElement('button');
        osBtn.type = 'button';
        osBtn.className = 'w-full min-h-[48px] px-4 rounded-xl text-left text-sm font-semibold flex items-center gap-2.5';
        osBtn.style.backgroundColor = 'var(--bg-elevated)';
        osBtn.appendChild(createLucideIconEl('folder-open', 'lucide-icon-sm'));
        const osTxt = document.createElement('span');
        osTxt.textContent = 'Local OS Folder';
        osBtn.appendChild(osTxt);
        osBtn.onclick = () => {
          closeSheet();
          connectLocalOsFolder();
        };

        const remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'w-full min-h-[48px] px-4 rounded-xl text-left text-sm font-semibold flex items-center gap-2.5';
        remBtn.style.backgroundColor = 'var(--bg-elevated)';
        remBtn.appendChild(createLucideIconEl('globe', 'lucide-icon-sm'));
        const remTxt = document.createElement('span');
        remTxt.textContent = 'Remote Folder (WebDAV / JSON / HTML)';
        remBtn.appendChild(remTxt);
        remBtn.onclick = () => {
          closeSheet();
          openRemoteFolderDialog();
        };

        body.appendChild(osBtn);
        body.appendChild(remBtn);
        refreshIcons();
      },
    });
  };

  els.pdfFileInput.onchange = (e) => {
    if (e.target.files?.length) {
      handleImportedFiles(e.target.files);
      e.target.value = '';
    }
  };

  els.librarySearchInput.oninput = renderLibraryList;

  els.continueReadingBtn.onclick = () => {
    const last = getLastOpenedName();
    if (last) openBook(last);
  };

  // Book row click & book context menu
  els.bookListEl.onclick = async (e) => {
    const menuBtn = e.target.closest('button[data-book-menu]');
    const card = e.target.closest('.book-card');
    if (!card) return;
    const bookName = decodeURIComponent(card.dataset.bookName);
    const bookObj =
      state.books.find((b) => b.name === bookName) ||
      state.savedRemoteBooks.find((b) => b.name === bookName);

    if (menuBtn) {
      e.stopPropagation();
      openSheet({
        title: bookName,
        subtitle: bookObj?.isRemote ? bookObj.url : 'PDF Actions',
        renderContent(body) {
          const addMenuBtn = (iconName, label, onClick, danger = false) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `w-full min-h-[48px] px-4 rounded-xl text-left text-sm font-semibold flex items-center gap-2.5 ${danger ? 'text-rose-500' : ''}`;
            btn.style.backgroundColor = 'var(--bg-elevated)';
            btn.appendChild(createLucideIconEl(iconName, 'lucide-icon-sm'));
            const span = document.createElement('span');
            span.textContent = label;
            btn.appendChild(span);
            btn.onclick = onClick;
            return btn;
          };

          const openItem = addMenuBtn('book-open', 'Open Book', () => {
            closeSheet();
            openBook(bookName);
          });

          const exportItem = addMenuBtn('download', 'Download / Export PDF', async () => {
            closeSheet();
            if (bookObj) await exportBookFile(bookObj);
          });

          const resetItem = addMenuBtn('rotate-ccw', 'Reset Progress to Page 1', () => {
            closeSheet();
            saveBookProgress(bookName, { page: 1 });
            renderLibraryList();
            renderContinueCard();
            showToast('Progress reset to page 1');
          });

          body.appendChild(openItem);
          body.appendChild(exportItem);
          body.appendChild(resetItem);

          if (!bookObj?.isRemote && state.storageMode === 'vault') {
            const renameItem = addMenuBtn('pencil', 'Rename PDF', () => {
              closeSheet();
              openModal({
                title: 'Rename PDF',
                message: 'Choose a new file name.',
                confirmLabel: 'Rename',
                fields: [{ id: 'newName', label: 'File Name', type: 'text', value: bookName }],
                async onConfirm(vals) {
                  let nextName = (vals.newName || '').trim();
                  if (!nextName) {
                    showToast('Enter a file name');
                    return false;
                  }
                  if (!nextName.toLowerCase().endsWith('.pdf')) nextName = `${nextName}.pdf`;
                  if (nextName === bookName) return true;
                  const ok = await dbRenamePdf(bookName, nextName);
                  if (!ok) {
                    showToast('Rename failed');
                    return false;
                  }
                  if (state.currentBook && state.currentBook.name === bookName) {
                    state.currentBook.name = nextName;
                    els.headerBookTitle.textContent = nextName;
                  }
                  await refreshLibrary();
                  showToast(`Renamed to ${nextName}`);
                  return true;
                },
              });
            });
            body.appendChild(renameItem);

            const delItem = addMenuBtn('trash-2', 'Delete from Device Vault', async () => {
              closeSheet();
              await dbDeletePdf(bookName);
              if (state.currentBook && state.currentBook.name === bookName) {
                state.currentBook = null;
                await teardownPdf();
                els.readerEmptyEl.classList.remove('hidden');
                els.scrollViewport.classList.add('hidden');
                els.floatingReaderBar.classList.add('hidden');
                els.zoomEdgeBar.classList.add('hidden');
                syncBookmarkUI([]);
                syncHeaderMode();
              }
              await refreshLibrary();
              showToast('Deleted PDF');
            }, true);
            body.appendChild(delItem);
          } else if (bookObj?.isRemote) {
            const remItem = addMenuBtn('trash-2', 'Remove Saved Remote URL', async () => {
              closeSheet();
              removeRemoteBook(bookName);
              await refreshLibrary();
              showToast('Removed remote entry');
            }, true);
            body.appendChild(remItem);
          }
          refreshIcons();
        },
      });
      return;
    }

    await openBook(bookName);
  };

  // Reader & Zoom controls
  els.prevPageBtn.onclick = () => goToPage(state.currentPage - 1, 'prev');
  els.nextPageBtn.onclick = () => goToPage(state.currentPage + 1, 'next');
  els.jumpPageBtn.onclick = openJumpDialog;
  els.zoomInBtn.onclick = () => setZoomLevel(state.zoom + 0.25);
  els.zoomOutBtn.onclick = () => setZoomLevel(state.zoom - 0.25);
  els.fitWidthBtn.onclick = resetToFitWidth;
  els.barBookmarksBtn.onclick = openBookmarksSheet;

  els.edgeLeftBtn.onclick = () => {
    scrollToLeftEdge();
    showToast('Left edge (0px)');
  };
  els.edgeCenterBtn.onclick = () => {
    scrollToCenter();
    showToast('Centered');
  };
  els.edgeFitBtn.onclick = resetToFitWidth;

  // Sheet & Modal controls
  els.sheetCloseBtn.onclick = closeSheet;
  els.sheetOverlay.onclick = (e) => {
    if (e.target === els.sheetOverlay) closeSheet();
  };

  els.modalCancelBtn.onclick = closeModal;
  els.modalOverlay.onclick = (e) => {
    if (e.target === els.modalOverlay) closeModal();
  };
  els.modalConfirmBtn.onclick = () => {
    if (typeof state.onModalConfirm === 'function') state.onModalConfirm();
  };

  // Resize & Keyboard
  window.addEventListener('resize', () => {
    setActiveTab(state.activeTab);
    if (state.pdfDoc) {
      renderActivePage({ preserveScroll: true });
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.modalOverlay.classList.contains('hidden')) {
        closeModal();
        return;
      }
      if (!els.sheetOverlay.classList.contains('hidden')) {
        closeSheet();
        return;
      }
      if (state.gestureFullscreen) {
        setGestureFullscreen(false);
        return;
      }
    }
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (!state.pdfDoc) return;
    if (e.key === 'ArrowRight') goToPage(state.currentPage + 1, 'next');
    if (e.key === 'ArrowLeft') goToPage(state.currentPage - 1, 'prev');
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.gestureFullscreen) {
      setGestureFullscreen(false, { announce: false });
    }
  });

  window.addEventListener('error', (event) => {
    if (event?.message) showToast(`Error: ${event.message}`);
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason?.message || event?.reason || 'Unhandled error';
    showToast(`Error: ${reason}`);
  });
}

// =====================================================================
// STARTUP
// =====================================================================
window.addEventListener('DOMContentLoaded', async () => {
  loadSavedPrefs();
  applyTheme(state.theme);
  if (state.gestureFullscreen) {
    document.documentElement.classList.add('gesture-fullscreen');
  }
  await initDB();
  wireEvents();
  bindViewportInteractions();
  await setupPwaManifestAndServiceWorker();
  refreshIcons();
  await refreshLibrary();
  setActiveTab(state.gestureFullscreen ? 'reader' : 'library');
});
