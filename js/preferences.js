:root {
  --sat: env(safe-area-inset-top, 0px);
  --sab: env(safe-area-inset-bottom, 0px);

  --bg-app: #F1F5F9;
  --bg-surface: #FFFFFF;
  --bg-elevated: #F8FAFC;
  --text-primary: #0F172A;
  --text-muted: #64748B;
  --border-subtle: #E2E8F0;
  --accent: #2563EB;
  --accent-soft: #EFF6FF;
  --canvas-filter: none;
  --canvas-bg: #FFFFFF;
}

html[data-theme="paper"] {
  --bg-app: #F1F5F9;
  --bg-surface: #FFFFFF;
  --bg-elevated: #F8FAFC;
  --text-primary: #0F172A;
  --text-muted: #64748B;
  --border-subtle: #E2E8F0;
  --accent: #2563EB;
  --accent-soft: #EFF6FF;
  --canvas-filter: none;
  --canvas-bg: #FFFFFF;
}

html[data-theme="sepia"] {
  --bg-app: #F4EFE6;
  --bg-surface: #FAF6EE;
  --bg-elevated: #EAE2D3;
  --text-primary: #2C241B;
  --text-muted: #6E5F4F;
  --border-subtle: #DFD5C3;
  --accent: #9A5B13;
  --accent-soft: #F7EBDC;
  --canvas-filter: sepia(0.22) contrast(0.97) brightness(0.98);
  --canvas-bg: #FCF9F2;
}

html[data-theme="night"] {
  --bg-app: #0B0F17;
  --bg-surface: #111827;
  --bg-elevated: #1E293B;
  --text-primary: #F1F5F9;
  --text-muted: #94A3B8;
  --border-subtle: #1F2937;
  --accent: #60A5FA;
  --accent-soft: rgba(96, 165, 250, 0.14);
  --canvas-filter: invert(0.88) hue-rotate(180deg) contrast(0.94);
  --canvas-bg: #FFFFFF;
}

html[data-theme="eink"] {
  --bg-app: #E8E8E4;
  --bg-surface: #F6F5F0;
  --bg-elevated: #ECEAE3;
  --text-primary: #141414;
  --text-muted: #4A4A46;
  --border-subtle: #C8C5BC;
  --accent: #18181B;
  --accent-soft: #E2E0D8;
  --canvas-filter: grayscale(1) contrast(1.12) brightness(0.98);
  --canvas-bg: #F6F5F0;
}

html[data-theme="bw"] {
  --bg-app: #E5E5E5;
  --bg-surface: #FFFFFF;
  --bg-elevated: #F5F5F5;
  --text-primary: #000000;
  --text-muted: #404040;
  --border-subtle: #000000;
  --accent: #000000;
  --accent-soft: #E5E5E5;
  --canvas-filter: grayscale(1) contrast(1.22);
  --canvas-bg: #FFFFFF;
}

html, body {
  height: 100dvh;
  max-height: 100dvh;
  overflow: hidden;
  overscroll-behavior: none;
  -webkit-tap-highlight-color: transparent;
  background-color: var(--bg-app);
  color: var(--text-primary);
}

.safe-top {
  padding-top: var(--sat);
}

.safe-bottom {
  padding-bottom: var(--sab);
}

.touch-target {
  min-width: 44px;
  min-height: 44px;
}

.lucide-icon {
  width: 18px;
  height: 18px;
  stroke-width: 2;
  flex-shrink: 0;
  display: inline-block;
  vertical-align: middle;
}

.lucide-icon-sm {
  width: 15px;
  height: 15px;
  stroke-width: 2;
  flex-shrink: 0;
  display: inline-block;
  vertical-align: middle;
}

.lucide-icon-lg {
  width: 28px;
  height: 28px;
  stroke-width: 1.85;
  flex-shrink: 0;
  display: inline-block;
  vertical-align: middle;
}

::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.45);
  border-radius: 9999px;
}

@media (hover: none) and (pointer: coarse) {
  ::-webkit-scrollbar {
    display: none;
  }
}

.page-sheet-shadow {
  box-shadow: 0 12px 30px -8px rgba(2, 6, 23, 0.18), 0 4px 12px -2px rgba(2, 6, 23, 0.08);
}

#scrollViewport {
  display: block;
  text-align: center;
  overflow: auto;
  position: relative;
  width: 100%;
  height: 100%;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  touch-action: none;
  perspective: 1400px;
}

#pageSpacer {
  position: relative;
  display: inline-block;
  text-align: left;
  box-sizing: border-box;
  margin: 0;
}

#canvasFrame {
  width: 100%;
  height: 100%;
  position: relative;
  transform-origin: 0 0;
  transform-style: preserve-3d;
  backface-visibility: hidden;
  will-change: transform, opacity;
}

#pdfCanvas {
  display: block;
  width: 100%;
  height: 100%;
  background-color: var(--canvas-bg);
  filter: var(--canvas-filter);
  user-select: none;
  -webkit-user-select: none;
}

@keyframes flipOutForward {
  0% { transform: rotateY(0deg) scale(1); opacity: 1; }
  100% { transform: rotateY(-76deg) scale(0.97); opacity: 0.15; }
}

@keyframes flipInForward {
  0% { transform: rotateY(42deg) scale(0.98); opacity: 0.25; }
  100% { transform: rotateY(0deg) scale(1); opacity: 1; }
}

@keyframes flipOutBackward {
  0% { transform: rotateY(0deg) scale(1); opacity: 1; }
  100% { transform: rotateY(76deg) scale(0.97); opacity: 0.15; }
}

@keyframes flipInBackward {
  0% { transform: rotateY(-42deg) scale(0.98); opacity: 0.25; }
  100% { transform: rotateY(0deg) scale(1); opacity: 1; }
}

@keyframes slideOutLeft {
  0% { transform: translateX(0); opacity: 1; }
  100% { transform: translateX(-28px); opacity: 0.12; }
}

@keyframes slideInRight {
  0% { transform: translateX(28px); opacity: 0.15; }
  100% { transform: translateX(0); opacity: 1; }
}

@keyframes slideOutRight {
  0% { transform: translateX(0); opacity: 1; }
  100% { transform: translateX(28px); opacity: 0.12; }
}

@keyframes slideInLeft {
  0% { transform: translateX(-28px); opacity: 0.15; }
  100% { transform: translateX(0); opacity: 1; }
}

.anim-flip-out-next { animation: flipOutForward 0.2s cubic-bezier(0.32, 0, 0.67, 1) forwards; }
.anim-flip-in-next { animation: flipInForward 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.anim-flip-out-prev { animation: flipOutBackward 0.2s cubic-bezier(0.32, 0, 0.67, 1) forwards; }
.anim-flip-in-prev { animation: flipInBackward 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

.anim-slide-out-next { animation: slideOutLeft 0.15s ease-out forwards; }
.anim-slide-in-next { animation: slideInRight 0.19s ease-out forwards; }
.anim-slide-out-prev { animation: slideOutRight 0.15s ease-out forwards; }
.anim-slide-in-prev { animation: slideInLeft 0.19s ease-out forwards; }

html.gesture-fullscreen #appHeader,
html.gesture-fullscreen #mobileBottomNav,
html.gesture-fullscreen #floatingReaderBar,
html.gesture-fullscreen #zoomEdgeBar {
  display: none !important;
}

html.gesture-fullscreen #libraryPanel {
  display: none !important;
}

html.gesture-fullscreen #readerPanel {
  display: flex !important;
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  z-index: 40;
}

html.gesture-fullscreen #scrollViewport {
  padding-top: var(--sat);
  padding-bottom: var(--sab);
}

@keyframes drawerSlideLeft {
  from { transform: translateX(-100%); }
  to { transform: translateX(0); }
}
.animate-drawer-left {
  animation: drawerSlideLeft 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

/* Annotations & WYSIWYG Notes */
html:not(.annot-on) .annot-only { display: none !important; }
.textLayer, .markLayer { position: absolute; inset: 0; overflow: hidden; }
.textLayer { line-height: 1; pointer-events: none; z-index: 2; user-select: none; -webkit-user-select: none; }
.textLayer span, .textLayer br { position: absolute; white-space: pre; color: transparent; transform-origin: 0 0; }
.annot-selecting .textLayer { pointer-events: auto; user-select: text; -webkit-user-select: text; cursor: text; }
.textLayer ::selection { background: rgba(37, 99, 235, 0.35); }
.markLayer { pointer-events: none; z-index: 1; }
.markLayer div { position: absolute; }

/* Compact Single-Row Floating Annotation Bar */
#annotBar {
  position: fixed;
  bottom: calc(8.5rem + var(--sab));
  left: 50%;
  transform: translateX(-50%);
  z-index: 25;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px 5px;
  max-width: calc(100vw - 0.75rem);
  overflow-x: auto;
  border-radius: 13px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  box-shadow: 0 8px 20px -4px rgba(2, 6, 23, 0.16), 0 2px 6px -2px rgba(2, 6, 23, 0.08);
}

@media (min-width: 1024px) {
  #annotBar {
    bottom: calc(4.5rem + var(--sab));
  }
}

html:has(#scrollViewport.hidden) #annotBar,
html:has(#readerPanel.hidden) #annotBar,
html:has(#scrollViewport.hidden) #annotColorPopover,
html:has(#readerPanel.hidden) #annotColorPopover {
  display: none !important;
}

#annotBar button {
  min-width: 36px;
  min-height: 36px;
  padding: 0 7px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--text-primary);
  background: transparent;
  transition: background-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

#annotBar button:active {
  transform: scale(0.94);
}

.annot-sep {
  width: 1px;
  height: 18px;
  margin: 0 2px;
  background: var(--border-subtle);
  flex-shrink: 0;
}

.annot-selecting #annotBar [data-a="select"],
.annot-boxing #annotBar [data-a="box"],
#annotBar #annotColorTrigger.is-open {
  background: var(--accent);
  color: #ffffff;
}

.annot-color-dot {
  width: 18px;
  height: 18px;
  border-radius: 9999px;
  border: 2px solid var(--bg-surface);
  box-shadow: 0 0 0 1.5px var(--text-primary);
  display: block;
}

/* Floating Color & Hex Picker Popover */
#annotColorPopover {
  position: fixed;
  bottom: calc(11.35rem + var(--sab));
  left: 50%;
  transform: translateX(-50%);
  z-index: 26;
  padding: 8px 10px;
  border-radius: 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  box-shadow: 0 12px 28px -6px rgba(2, 6, 23, 0.22);
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: max-content;
  max-width: calc(100vw - 1rem);
}

@media (min-width: 1024px) {
  #annotColorPopover {
    bottom: calc(7.35rem + var(--sab));
  }
}

#annotColorPopover[hidden] {
  display: none;
}

.annot-hex-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.annot-wheel-btn {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-subtle);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.annot-wheel-btn input[type="color"] {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

#annotHexInput {
  width: 96px;
  height: 34px;
  padding: 0 8px;
  border-radius: 9px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  background: var(--bg-elevated);
  color: var(--text-primary);
  border: 1px solid var(--border-subtle);
  outline: none;
}

#annotHexInput:focus {
  border-color: var(--accent);
}

.annot-preset-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.annot-preset-row .swatch-btn {
  width: 24px;
  height: 24px;
  border-radius: 9999px;
  background: var(--swatch);
  border: 2px solid transparent;
  cursor: pointer;
  transition: transform 0.12s ease;
}

.annot-preset-row .swatch-btn.is-selected {
  border-color: var(--text-primary);
  box-shadow: 0 0 0 1.5px var(--bg-surface);
  transform: scale(1.12);
}

/* Box Capture Overlay */
.boxLayer { position: absolute; inset: 0; z-index: 3; display: none; touch-action: none; cursor: crosshair; }
.annot-boxing .boxLayer { display: block; }
.boxLayer div { position: absolute; display: none; border: 2px dashed var(--accent); background: rgba(37, 99, 235, 0.14); border-radius: 4px; }

/* Full-Height Mobile WYSIWYG Notes Sheet */
#annotPanel {
  position: fixed;
  inset: 0;
  z-index: 45;
  display: flex;
  flex-direction: column;
  padding-top: var(--sat);
  padding-bottom: var(--sab);
  background: var(--bg-app);
}
#annotPanel[hidden] { display: none; }

.annot-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.annot-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  overflow-x: auto;
  flex-shrink: 0;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
}

.annot-row button {
  min-height: 40px;
  min-width: 40px;
  padding: 0 10px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  background: var(--bg-elevated);
  border: 1px solid var(--border-subtle);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex-shrink: 0;
}

.annot-row button.is-active,
.annot-row button:active {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: var(--accent);
}

.annot-workspace {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 10px;
  gap: 10px;
  overflow: hidden;
}

#annotEditor,
#annotPreview {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  border: 1px solid var(--border-subtle);
  border-radius: 16px;
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 16px;
  line-height: 1.65;
  outline: none;
  box-shadow: 0 2px 10px -4px rgba(2, 6, 23, 0.08);
  -webkit-overflow-scrolling: touch;
}

#annotEditor:empty::before {
  content: attr(data-placeholder);
  color: var(--text-muted);
  pointer-events: none;
}

#annotEditor h1, #annotPreview h1 { font-size: 1.35rem; font-weight: 800; margin: 0.75em 0 0.35em; line-height: 1.25; }
#annotEditor h2, #annotPreview h2 { font-size: 1.15rem; font-weight: 700; margin: 0.7em 0 0.3em; line-height: 1.3; }
#annotEditor h3, #annotPreview h3 { font-size: 1.02rem; font-weight: 700; margin: 0.6em 0 0.25em; }
#annotEditor p, #annotPreview p { margin: 0 0 0.65em; }
#annotEditor ul, #annotPreview ul { list-style: disc; padding-left: 1.35rem; margin: 0.4em 0 0.75em; }
#annotEditor ol, #annotPreview ol { list-style: decimal; padding-left: 1.35rem; margin: 0.4em 0 0.75em; }
#annotEditor li, #annotPreview li { margin: 0.2em 0; }
#annotEditor blockquote, #annotPreview blockquote {
  border-left: 3px solid var(--accent);
  background: var(--accent-soft);
  padding: 8px 12px;
  margin: 0.6em 0;
  border-radius: 0 10px 10px 0;
  color: var(--text-primary);
}
#annotEditor mark, #annotPreview mark {
  background: rgba(250, 204, 21, 0.42);
  color: inherit;
  padding: 1px 4px;
  border-radius: 4px;
}
#annotEditor code, #annotPreview code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.88em;
  background: var(--bg-elevated);
  padding: 2px 5px;
  border-radius: 6px;
}
#annotEditor img, #annotPreview img {
  max-width: 100%;
  border-radius: 10px;
  margin: 8px 0;
  border: 1px solid var(--border-subtle);
}
