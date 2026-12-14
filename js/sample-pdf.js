'use strict';

// =====================================================================
// PURE JS SAMPLE TEXTBOOK PDF GENERATOR
// =====================================================================
function generateSamplePdfArrayBuffer() {
  const pagesText = [
    [
      'FolioVault Textbook Sample - Chapter 1',
      'Swipe Left/Right Enabled By Default + 2D Zoom',
      'Swipe left for next page or right for previous page at fit zoom.',
      'Zoom in with +, double-tap, or pinch, then pan left/right/up/down.',
    ],
    [
      'FolioVault Textbook Sample - Chapter 2',
      'E-Ink, Black & White, Sepia, Night & Paper Modes',
      'Switch display modes anytime from Display or the header sun icon.',
      'When zoomed in, horizontal swipes scroll smoothly instead of flipping.',
    ],
    [
      'FolioVault Textbook Sample - Chapter 3',
      'Bookmarks, Reading Memory & Gesture Fullscreen',
      '3-finger tap or 2-finger double-tap toggles Gesture Fullscreen.',
      'Bookmarks and reading progress persist automatically per document.',
    ],
  ];

  const rawObjects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [5 0 R 7 0 R 9 0 R] /Count 3 >>\nendobj\n',
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  pagesText.forEach((lines, idx) => {
    const contentObjNum = 5 + idx * 2;
    const pageObjNum = 6 + idx * 2;
    const safe = (s) => s.replace(/[()\\]/g, '');
    const stream = [
      'BT',
      '/F1 18 Tf',
      '54 720 Td',
      `(${safe(lines[0])}) Tj`,
      '/F1 14 Tf',
      '0 -32 Td',
      `(${safe(lines[1])}) Tj`,
      '/F2 12 Tf',
      '0 -28 Td',
      `(${safe(lines[2])}) Tj`,
      '0 -20 Td',
      `(${safe(lines[3])}) Tj`,
      'ET',
    ].join('\n');

    rawObjects.push(
      `${contentObjNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
    rawObjects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
    );
  });

  let pdfStr = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of rawObjects) {
    offsets.push(pdfStr.length);
    pdfStr += obj;
  }
  const xrefStart = pdfStr.length;
  pdfStr += `xref\n0 ${rawObjects.length + 1}\n`;
  pdfStr += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdfStr += `trailer\n<< /Size ${rawObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new TextEncoder().encode(pdfStr).buffer;
}

async function createAndOpenSamplePdf() {
  try {
    const buffer = generateSamplePdfArrayBuffer();
    const name = 'Sample-Textbook-FolioVault.pdf';
    if (state.storageMode === 'remote') {
      state.storageMode = 'vault';
      state.remoteFolderCfg = null;
      updateSourceLabels();
    }
    if (state.storageMode === 'vault') {
      await dbPutPdf(name, buffer, Date.now());
    } else {
      const idx = state.books.findIndex((b) => b.name === name);
      const item = { name, size: buffer.byteLength, lastModified: Date.now(), isRemote: false, _buf: buffer };
      if (idx >= 0) state.books[idx] = item;
      else state.books.unshift(item);
    }
    await refreshLibrary();
    showToast('Created sample textbook PDF');
    await openBook(name);
  } catch (err) {
    showToast(`Sample PDF failed: ${err.message || err}`);
  }
}
