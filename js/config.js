'use strict';

// Configure PDF.js worker cleanly
if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

const THEMES = ['paper', 'sepia', 'night', 'eink', 'bw'];
const THEME_LABELS = {
  paper: 'Paper',
  sepia: 'Warm Sepia',
  night: 'Night',
  eink: 'E-Ink',
  bw: 'Black & White',
};

const THEME_ICONS = {
  paper: 'sun',
  sepia: 'coffee',
  night: 'moon',
  eink: 'book-open',
  bw: 'contrast',
};

const THEME_META_COLORS = {
  paper: '#ffffff',
  sepia: '#f6eedc',
  night: '#0b1120',
  eink: '#f4f1ea',
  bw: '#ffffff',
};

const TRANSITIONS = ['instant', 'slide', 'flip'];
const TRANSITION_LABELS = {
  instant: 'Instant (Large PDF)',
  slide: 'Smooth Slide',
  flip: 'Page Flip (3D)',
};

const TRANSITION_ICONS = {
  instant: 'zap',
  slide: 'arrow-right-left',
  flip: 'book-open-check',
};

const DB_NAME = 'FolioVaultReader_v3';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';

const MIN_ZOOM = 1.0;
const MAX_ZOOM = 4.0;
const VIEWPORT_PADDING = 16;

const state = {
  activeTab: 'library',
  storageMode: 'vault', // 'vault' | 'os' | 'remote'
  dirHandle: null,
  remoteFolderCfg: null,
  books: [],
  savedRemoteBooks: [],
  currentBook: null,
  pdfDoc: null,
  currentPage: 1,
  totalPages: 0,
  fitScale: 1.0,
  zoom: 1.0,
  basePageW: 0,
  basePageH: 0,
  renderedW: 0,
  renderedH: 0,
  theme: 'paper',
  transition: 'flip',
  einkFlash: true,
  swipeToTurn: true,
  gestureFullscreen: false,
  renderTask: null,
  isTurning: false,
  pinching: false,
  pinchFactor: 1.0,
  pinchFocalClientX: 0,
  pinchFocalClientY: 0,
  pinchNormX: 0.5,
  pinchNormY: 0.5,
  db: null,
  onModalConfirm: null,
  // PWA state
  deferredInstallPrompt: null,
  swActive: false,
  swSandboxFallback: false,
  manifestBlobUrl: null,
  swBlobUrl: null,
};

const els = {
  pwaThemeColorMeta: document.getElementById('pwaThemeColorMeta'),
  pwaManifestLink: document.getElementById('pwaManifestLink'),
  pwaAppleIconLink: document.getElementById('pwaAppleIconLink'),
  pwaFaviconLink: document.getElementById('pwaFaviconLink'),
  headerInstallBtn: document.getElementById('headerInstallBtn'),
  pwaStatusBadge: document.getElementById('pwaStatusBadge'),
  pwaStatusDot: document.getElementById('pwaStatusDot'),
  pwaStatusText: document.getElementById('pwaStatusText'),
  libraryInstallBtn: document.getElementById('libraryInstallBtn'),
  installGuideBtn: document.getElementById('installGuideBtn'),

  headerBackBtn: document.getElementById('headerBackBtn'),
  headerBrandBlock: document.getElementById('headerBrandBlock'),
  headerThemeSub: document.getElementById('headerThemeSub'),
  headerBookBlock: document.getElementById('headerBookBlock'),
  headerBookTitle: document.getElementById('headerBookTitle'),
  headerBookMeta: document.getElementById('headerBookMeta'),
  headerPageControls: document.getElementById('headerPageControls'),
  headerPrevBtn: document.getElementById('headerPrevBtn'),
  headerJumpBtn: document.getElementById('headerJumpBtn'),
  headerPageLabel: document.getElementById('headerPageLabel'),
  headerNextBtn: document.getElementById('headerNextBtn'),
  headerBookmarkBtn: document.getElementById('headerBookmarkBtn'),
  headerBookmarkIcon: document.getElementById('headerBookmarkIcon'),
  headerDisplayBtn: document.getElementById('headerDisplayBtn'),
  headerSourceBtn: document.getElementById('headerSourceBtn'),
  headerMenuBtn: document.getElementById('headerMenuBtn'),
  sourceModeIcon: document.getElementById('sourceModeIcon'),
  sourcePillLabel: document.getElementById('sourcePillLabel'),

  libraryPanel: document.getElementById('libraryPanel'),
  readerPanel: document.getElementById('readerPanel'),
  pdfFileInput: document.getElementById('pdfFileInput'),
  addLocalPdfBtn: document.getElementById('addLocalPdfBtn'),
  samplePdfBtn: document.getElementById('samplePdfBtn'),
  remoteUrlBtn: document.getElementById('remoteUrlBtn'),
  folderSourceBtn: document.getElementById('folderSourceBtn'),
  folderActionLabel: document.getElementById('folderActionLabel'),
  librarySearchInput: document.getElementById('librarySearchInput'),
  continueReadingCardWrap: document.getElementById('continueReadingCardWrap'),
  continueReadingBtn: document.getElementById('continueReadingBtn'),
  continueBookTitle: document.getElementById('continueBookTitle'),
  continueBookSub: document.getElementById('continueBookSub'),
  continueProgressFill: document.getElementById('continueProgressFill'),
  bookListEl: document.getElementById('bookListEl'),

  readerEmptyEl: document.getElementById('readerEmptyEl'),
  emptyAddBtn: document.getElementById('emptyAddBtn'),
  emptySampleBtn: document.getElementById('emptySampleBtn'),
  emptyUrlBtn: document.getElementById('emptyUrlBtn'),
  scrollViewport: document.getElementById('scrollViewport'),
  pageSpacer: document.getElementById('pageSpacer'),
  canvasFrame: document.getElementById('canvasFrame'),
  pdfCanvas: document.getElementById('pdfCanvas'),
  statusBadge: document.getElementById('statusBadge'),
  statusBadgeText: document.getElementById('statusBadgeText'),
  gesturePeekHud: document.getElementById('gesturePeekHud'),
  exitGestureFullscreenBtn: document.getElementById('exitGestureFullscreenBtn'),
  pinchBadge: document.getElementById('pinchBadge'),
  pinchBadgeText: document.getElementById('pinchBadgeText'),
  zoomEdgeBar: document.getElementById('zoomEdgeBar'),
  zoomPercentLabel: document.getElementById('zoomPercentLabel'),
  edgeLeftBtn: document.getElementById('edgeLeftBtn'),
  edgeCenterBtn: document.getElementById('edgeCenterBtn'),
  edgeFitBtn: document.getElementById('edgeFitBtn'),

  floatingReaderBar: document.getElementById('floatingReaderBar'),
  prevPageBtn: document.getElementById('prevPageBtn'),
  jumpPageBtn: document.getElementById('jumpPageBtn'),
  pageCounterLabel: document.getElementById('pageCounterLabel'),
  nextPageBtn: document.getElementById('nextPageBtn'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  fitWidthBtn: document.getElementById('fitWidthBtn'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  barBookmarksBtn: document.getElementById('barBookmarksBtn'),
  bookmarkDot: document.getElementById('bookmarkDot'),

  tabLibraryBtn: document.getElementById('tabLibraryBtn'),
  tabReaderBtn: document.getElementById('tabReaderBtn'),
  tabBookmarksBtn: document.getElementById('tabBookmarksBtn'),
  tabDisplayBtn: document.getElementById('tabDisplayBtn'),

  sheetOverlay: document.getElementById('sheetOverlay'),
  sheetTitle: document.getElementById('sheetTitle'),
  sheetSubtitle: document.getElementById('sheetSubtitle'),
  sheetBody: document.getElementById('sheetBody'),
  sheetCloseBtn: document.getElementById('sheetCloseBtn'),

  modalOverlay: document.getElementById('modalOverlay'),
  modalTitle: document.getElementById('modalTitle'),
  modalMessage: document.getElementById('modalMessage'),
  modalFields: document.getElementById('modalFields'),
  modalHelperBox: document.getElementById('modalHelperBox'),
  modalCancelBtn: document.getElementById('modalCancelBtn'),
  modalConfirmBtn: document.getElementById('modalConfirmBtn'),
  modalConfirmLabelText: document.getElementById('modalConfirmLabelText'),
};
