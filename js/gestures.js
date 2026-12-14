'use strict';

// =====================================================================
// SWIPE PAGE FLIP (DEFAULT ON AT FIT ZOOM), 2D SCROLL, PINCH & FULLSCREEN GESTURES
// =====================================================================
function bindViewportInteractions() {
  const vp = els.scrollViewport;

  let touchStartX = 0;
  let touchStartY = 0;
  let lastTouchX = 0;
  let lastTouchY = 0;
  let touchStartTime = 0;
  let didPan = false;
  let lastTapTime = 0;

  // Multi-finger gesture tracking (3-finger tap, 2-finger double-tap, 2-finger swipe down)
  let multiTouchActive = false;
  let maxTouchCount = 0;
  let multiStartTime = 0;
  let multiStartMidY = 0;
  let multiMoved = false;
  let twoFingerSwipeDownTriggered = false;
  let lastTwoFingerTapTime = 0;

  // Long-press on blank margin to enter Gesture Fullscreen
  let longPressTimer = null;
  let longPressStartX = 0;
  let longPressStartY = 0;

  let initialPinchDist = 0;
  let mousePanning = false;
  let mouseLastX = 0;
  let mouseLastY = 0;

  function clearLongPressTimer() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  function distBetween(a, b) {
    return Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
  }

  function updateLivePinchVisual() {
    const previewZoom = clamp(state.zoom * state.pinchFactor, 0.85, MAX_ZOOM);
    const ratio = previewZoom / Math.max(0.1, state.zoom);
    const curW = Math.max(1, state.renderedW || state.basePageW * state.fitScale * state.zoom);
    const curH = Math.max(1, state.renderedH || state.basePageH * state.fitScale * state.zoom);

    els.canvasFrame.style.transform = `scale(${ratio.toFixed(4)})`;

    const vpRect = vp.getBoundingClientRect();
    const focalLocalX = state.pinchFocalClientX - vpRect.left;
    const focalLocalY = state.pinchFocalClientY - vpRect.top;
    const spacerLeftInVp = els.pageSpacer.offsetLeft - vp.scrollLeft;
    const spacerTopInVp = els.pageSpacer.offsetTop - vp.scrollTop;

    const docPointX = state.pinchNormX * curW * ratio;
    const docPointY = state.pinchNormY * curH * ratio;

    const desiredLeft = spacerLeftInVp + vp.scrollLeft + docPointX - focalLocalX;
    const desiredTop = spacerTopInVp + vp.scrollTop + docPointY - focalLocalY;
    const maxLeft = Math.max(0, vp.scrollWidth - vp.clientWidth);
    const maxTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
    vp.scrollLeft = clamp(desiredLeft, 0, maxLeft);
    vp.scrollTop = clamp(desiredTop, 0, maxTop);

    if (els.pinchBadgeText) {
      els.pinchBadgeText.textContent = `${Math.round(clamp(previewZoom, MIN_ZOOM, MAX_ZOOM) * 100)}%`;
    } else {
      els.pinchBadge.textContent = `${Math.round(clamp(previewZoom, MIN_ZOOM, MAX_ZOOM) * 100)}%`;
    }
    els.pinchBadge.classList.remove('hidden');
    syncZoomEdgeBar();
  }

  vp.addEventListener(
    'touchstart',
    (e) => {
      if (!state.pdfDoc) return;

      if (e.touches.length >= 2) {
        clearLongPressTimer();
        multiTouchActive = true;
        maxTouchCount = Math.max(maxTouchCount, e.touches.length);
        if (!multiStartTime) {
          multiStartTime = Date.now();
          multiMoved = false;
          twoFingerSwipeDownTriggered = false;
        }
        let sumY = 0;
        for (let i = 0; i < e.touches.length; i++) {
          sumY += e.touches[i].clientY;
        }
        multiStartMidY = sumY / e.touches.length;
      }

      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        initialPinchDist = Math.max(10, distBetween(t1, t2));
        state.pinching = true;
        state.pinchFactor = 1.0;
        didPan = true;

        const midX = (t1.clientX + t2.clientX) / 2;
        const midY = (t1.clientY + t2.clientY) / 2;
        state.pinchFocalClientX = midX;
        state.pinchFocalClientY = midY;

        const vpRect = vp.getBoundingClientRect();
        const spacerRect = els.pageSpacer.getBoundingClientRect();
        const curW = Math.max(1, state.renderedW || spacerRect.width);
        const curH = Math.max(1, state.renderedH || spacerRect.height);

        const localXInSpacer = vp.scrollLeft + (midX - vpRect.left) - (spacerRect.left - vpRect.left + vp.scrollLeft);
        const localYInSpacer = vp.scrollTop + (midY - vpRect.top) - (spacerRect.top - vpRect.top + vp.scrollTop);

        state.pinchNormX = clamp(localXInSpacer / curW, 0, 1);
        state.pinchNormY = clamp(localYInSpacer / curH, 0, 1);

        updateLivePinchVisual();
        return;
      }

      if (e.touches.length === 1 && !multiTouchActive && !state.pinching) {
        const t = e.touches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        touchStartTime = Date.now();
        didPan = false;

        if (!e.target.closest('#canvasFrame') && !state.gestureFullscreen) {
          longPressStartX = t.clientX;
          longPressStartY = t.clientY;
          clearLongPressTimer();
          longPressTimer = setTimeout(() => {
            longPressTimer = null;
            didPan = true;
            setGestureFullscreen(true);
          }, 550);
        }
      }
    },
    { passive: true }
  );

  vp.addEventListener(
    'touchmove',
    (e) => {
      if (!state.pdfDoc) return;

      if (longPressTimer && e.touches.length === 1) {
        const t0 = e.touches[0];
        if (Math.hypot(t0.clientX - longPressStartX, t0.clientY - longPressStartY) > 10) {
          clearLongPressTimer();
        }
      }

      if (multiTouchActive && e.touches.length >= 2) {
        maxTouchCount = Math.max(maxTouchCount, e.touches.length);
        let sumY = 0;
        for (let i = 0; i < e.touches.length; i++) {
          sumY += e.touches[i].clientY;
        }
        const curMidY = sumY / e.touches.length;
        const deltaFromStartY = curMidY - multiStartMidY;
        if (Math.abs(deltaFromStartY) > 14) {
          multiMoved = true;
        }

        // Two-finger swipe down exits Gesture Fullscreen
        if (
          state.gestureFullscreen &&
          e.touches.length === 2 &&
          !twoFingerSwipeDownTriggered &&
          deltaFromStartY > 95 &&
          Math.abs(state.pinchFactor - 1.0) < 0.25
        ) {
          twoFingerSwipeDownTriggered = true;
          state.pinching = false;
          state.pinchFactor = 1.0;
          els.pinchBadge.classList.add('hidden');
          els.canvasFrame.style.transform = '';
          setGestureFullscreen(false);
          return;
        }
      }

      if (e.touches.length === 2 && state.pinching) {
        if (e.cancelable) e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const curDist = Math.max(10, distBetween(t1, t2));
        const step = curDist / initialPinchDist;
        initialPinchDist = curDist;

        state.pinchFocalClientX = (t1.clientX + t2.clientX) / 2;
        state.pinchFocalClientY = (t1.clientY + t2.clientY) / 2;

        const minFactor = 0.85 / Math.max(1, state.zoom);
        const maxFactor = MAX_ZOOM / Math.max(1, state.zoom);
        state.pinchFactor = clamp(state.pinchFactor * step, minFactor, maxFactor);
        updateLivePinchVisual();
        return;
      }

      if (e.touches.length === 1 && !state.pinching) {
        if (e.cancelable) e.preventDefault();
        const t = e.touches[0];
        const dx = t.clientX - lastTouchX;
        const dy = t.clientY - lastTouchY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;

        if (Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY) > 6) {
          didPan = true;
        }

        const maxLeft = Math.max(0, vp.scrollWidth - vp.clientWidth);
        const maxTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
        vp.scrollLeft = clamp(vp.scrollLeft - dx, 0, maxLeft);
        vp.scrollTop = clamp(vp.scrollTop - dy, 0, maxTop);
        syncZoomEdgeBar();
      }
    },
    { passive: false }
  );

  vp.addEventListener(
    'touchend',
    async (e) => {
      if (!state.pdfDoc) return;
      clearLongPressTimer();

      if (multiTouchActive) {
        if (e.touches.length === 0) {
          const elapsedMulti = Date.now() - multiStartTime;
          const count = maxTouchCount;
          const wasStationary = !multiMoved && Math.abs(state.pinchFactor - 1.0) < 0.14;

          state.pinching = false;
          state.pinchFactor = 1.0;
          els.pinchBadge.classList.add('hidden');
          els.canvasFrame.style.transform = '';

          multiTouchActive = false;
          maxTouchCount = 0;
          multiStartTime = 0;

          if (twoFingerSwipeDownTriggered) {
            twoFingerSwipeDownTriggered = false;
            return;
          }

          // Three-finger tap toggles Gesture Fullscreen
          if (count >= 3 && wasStationary && elapsedMulti < 420) {
            await toggleGestureFullscreen();
            return;
          }

          // Two-finger double-tap toggles Gesture Fullscreen
          if (count === 2 && wasStationary && elapsedMulti < 340) {
            const now = Date.now();
            if (now - lastTwoFingerTapTime < 340) {
              lastTwoFingerTapTime = 0;
              await toggleGestureFullscreen();
              return;
            }
            lastTwoFingerTapTime = now;
          }

          if (state.zoom <= 1.04) {
            await resetToFitWidth();
          } else {
            await renderActivePage({ preserveScroll: true });
          }
          return;
        }

        if (e.touches.length === 1 && state.pinching) {
          const targetZoom = clamp(+(state.zoom * state.pinchFactor).toFixed(2), MIN_ZOOM, MAX_ZOOM);
          const fx = state.pinchFocalClientX;
          const fy = state.pinchFocalClientY;
          state.pinching = false;
          state.pinchFactor = 1.0;
          els.pinchBadge.classList.add('hidden');
          els.canvasFrame.style.transform = '';
          if (targetZoom <= 1.04) {
            await resetToFitWidth();
          } else {
            await setZoomLevel(targetZoom, fx, fy);
          }
        }
        return;
      }

      if (state.pinching || e.changedTouches.length !== 1) return;

      const endTouch = e.changedTouches[0];
      const totalDx = endTouch.clientX - touchStartX;
      const totalDy = endTouch.clientY - touchStartY;
      const elapsed = Date.now() - touchStartTime;

      // Swipe left/right to turn page (enabled BY DEFAULT when at/near fit zoom and not horizontally overflowing)
      const hasHorizontalOverflow = vp.scrollWidth > vp.clientWidth + 4;
      if (
        state.swipeToTurn &&
        state.zoom <= 1.04 &&
        !hasHorizontalOverflow &&
        elapsed < 600 &&
        Math.abs(totalDx) > 56 &&
        Math.abs(totalDx) > Math.abs(totalDy) * 1.45
      ) {
        if (totalDx < 0 && state.currentPage < state.totalPages) {
          goToPage(state.currentPage + 1, 'next');
          return;
        }
        if (totalDx > 0 && state.currentPage > 1) {
          goToPage(state.currentPage - 1, 'prev');
          return;
        }
      }

      // Double-tap zoom toggle
      if (!didPan && Math.abs(totalDx) < 12 && Math.abs(totalDy) < 12 && elapsed < 260) {
        const now = Date.now();
        if (now - lastTapTime < 300) {
          lastTapTime = 0;
          if (state.zoom > 1.04) {
            await resetToFitWidth();
          } else {
            await setZoomLevel(2.0, endTouch.clientX, endTouch.clientY);
          }
          return;
        }
        lastTapTime = now;

        // Single tap in center zone temporarily peeks the Gesture Fullscreen HUD
        if (state.gestureFullscreen) {
          const rect = vp.getBoundingClientRect();
          const relX = (endTouch.clientX - rect.left) / Math.max(1, rect.width);
          const relY = (endTouch.clientY - rect.top) / Math.max(1, rect.height);
          if (relX > 0.25 && relX < 0.75 && relY > 0.25 && relY < 0.75) {
            setTimeout(() => {
              if (lastTapTime === now && state.gestureFullscreen) {
                showGesturePeekHud(2800);
              }
            }, 310);
          }
        }
      }
    },
    { passive: true }
  );

  // Mouse drag 2D panning when zoomed or overflowing
  vp.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !state.pdfDoc) return;
    const overflowing = vp.scrollWidth > vp.clientWidth + 2 || vp.scrollHeight > vp.clientHeight + 2;
    if (!overflowing && state.zoom <= 1.01) return;
    mousePanning = true;
    mouseLastX = e.clientX;
    mouseLastY = e.clientY;
    vp.style.cursor = 'grabbing';
  });

  window.addEventListener('mousemove', (e) => {
    if (!mousePanning) return;
    const dx = e.clientX - mouseLastX;
    const dy = e.clientY - mouseLastY;
    mouseLastX = e.clientX;
    mouseLastY = e.clientY;
    const maxLeft = Math.max(0, vp.scrollWidth - vp.clientWidth);
    const maxTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
    vp.scrollLeft = clamp(vp.scrollLeft - dx, 0, maxLeft);
    vp.scrollTop = clamp(vp.scrollTop - dy, 0, maxTop);
    syncZoomEdgeBar();
  });

  window.addEventListener('mouseup', () => {
    if (!mousePanning) return;
    mousePanning = false;
    vp.style.cursor = '';
  });

  // Ctrl/Cmd + wheel zoom & Shift+wheel horizontal pan
  vp.addEventListener(
    'wheel',
    (e) => {
      if (!state.pdfDoc) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const step = e.deltaY < 0 ? 0.25 : -0.25;
        setZoomLevel(state.zoom + step, e.clientX, e.clientY);
        return;
      }
      if (e.shiftKey && Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
        e.preventDefault();
        const maxLeft = Math.max(0, vp.scrollWidth - vp.clientWidth);
        vp.scrollLeft = clamp(vp.scrollLeft + e.deltaY, 0, maxLeft);
        syncZoomEdgeBar();
      }
    },
    { passive: false }
  );

  vp.addEventListener('scroll', syncZoomEdgeBar, { passive: true });
}
