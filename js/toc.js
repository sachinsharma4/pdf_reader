'use strict';

// Table of contents, shown inside the left drawer
(() => {
  async function pageOf(doc, dest) {
    try {
      const target = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
      if (!target) return null;
      const ref = target[0];
      const index = Number.isInteger(ref) ? ref : await doc.getPageIndex(ref);
      return index + 1;
    } catch (_) {
      return null; // broken link inside the PDF
    }
  }

  function buildList(doc, items, depth = 0) {
    const list = document.createElement('ul');
    items.forEach((item) => {
      const li = document.createElement('li');
      const row = document.createElement('div');
      row.className = 'flex items-center';
      row.style.paddingLeft = `${Math.min(depth, 5) * 12}px`;

      const arrow = document.createElement('button');
      arrow.type = 'button';
      arrow.className = 'shrink-0 w-8 min-h-[44px] text-xs';
      arrow.textContent = item.items.length ? '▸' : '';
      arrow.disabled = !item.items.length;

      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'flex-1 min-w-0 min-h-[44px] flex items-center justify-between gap-2 text-left text-xs';
      const title = document.createElement('span');
      title.textContent = item.title;
      const number = document.createElement('span');
      number.style.color = 'var(--text-muted)';
      link.append(title, number);

      const page = pageOf(doc, item.dest);
      page.then((n) => { number.textContent = n ?? ''; });
      link.onclick = async () => {
        const n = await page;
        if (!n || doc !== state.pdfDoc) return showToast('This entry has no page link');
        document.getElementById('sheetOverlay').classList.add('hidden');
        if (typeof closeSheet === 'function') closeSheet();
        goToPage(n);
      };

      row.append(arrow, link);
      li.appendChild(row);
      if (item.items.length) {
        let children;
        arrow.setAttribute('aria-expanded', 'false');
        arrow.onclick = () => {
          if (!children) li.appendChild(children = buildList(doc, item.items, depth + 1));
          else children.hidden = !children.hidden;
          arrow.textContent = children.hidden ? '▸' : '▾';
          arrow.setAttribute('aria-expanded', String(!children.hidden));
        };
      }
      list.appendChild(li);
    });
    return list;
  }

  async function addToDrawer() {
    const overlay = document.getElementById('sheetOverlay');
    const body = document.getElementById('sheetBody');
    if (overlay.classList.contains('hidden')) return;
    body.querySelector('#tocSection')?.remove();

    const section = document.createElement('section');
    section.id = 'tocSection';
    const heading = document.createElement('h4');
    heading.className = 'text-xs font-bold py-2';
    heading.textContent = 'Table of contents';
    const note = document.createElement('p');
    note.className = 'text-xs';
    note.style.color = 'var(--text-muted)';
    section.append(heading, note);
    body.prepend(section);

    const doc = state.pdfDoc;
    if (!doc) { note.textContent = 'Open a PDF to see its contents.'; return; }
    note.textContent = 'Loading…';
    try {
      const outline = await doc.getOutline();
      if (doc !== state.pdfDoc) return;
      if (!outline?.length) { note.textContent = 'This PDF has no table of contents.'; return; }
      note.remove();
      section.appendChild(buildList(doc, outline));
    } catch (_) {
      note.textContent = 'Could not read the contents.';
    }
  }

  // Wait for the app's own handler to fill the drawer first
  document.getElementById('headerMenuBtn').addEventListener('click', () => setTimeout(addToDrawer, 0));
})();