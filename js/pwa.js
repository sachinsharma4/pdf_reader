// ---------------------------------------------------------------------
// SERVICE WORKER & LAUNCH QUEUE INITIALIZATION
// ---------------------------------------------------------------------
async function setupPwaManifestAndServiceWorker() {
  try {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) throw new Error('unsupported');
    // Resolve relative to index.html (Baseurl/repo_name/sw.js), NOT js/pwa.js
    const swUrl = new URL('./sw.js', document.baseURI).href;
    const swScope = new URL('./', document.baseURI).href;
    await navigator.serviceWorker.register(swUrl, { scope: swScope });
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
