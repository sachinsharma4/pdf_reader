'use strict';

// =====================================================================
// SHEET & MODAL CONTROLLERS
// =====================================================================
function openSheet({ title, subtitle = '', renderContent }) {
  els.sheetTitle.textContent = title;
  els.sheetSubtitle.textContent = subtitle;
  els.sheetBody.innerHTML = '';
  renderContent(els.sheetBody);
  refreshIcons();
  els.sheetOverlay.classList.remove('hidden');
}

function closeSheet() {
  els.sheetOverlay.classList.add('hidden');
  if (!isWideScreen()) {
    state.activeTab = state.currentBook && !els.readerPanel.classList.contains('hidden') ? 'reader' : 'library';
    syncTabVisuals();
  } else {
    state.activeTab = state.currentBook ? 'reader' : 'library';
    syncTabVisuals();
  }
}

function openModal({ title, message, confirmLabel = 'Confirm', fields = [], onConfirm }) {
  els.modalTitle.textContent = title;
  els.modalMessage.textContent = message;
  if (els.modalConfirmLabelText) {
    els.modalConfirmLabelText.textContent = confirmLabel;
  } else {
    els.modalConfirmBtn.textContent = confirmLabel;
  }
  els.modalFields.innerHTML = '';
  els.modalHelperBox.innerHTML = '';
  els.modalHelperBox.classList.add('hidden');

  const inputs = {};
  fields.forEach((f) => {
    const group = document.createElement('div');
    group.className = 'space-y-1';

    const lbl = document.createElement('label');
    lbl.className = 'block text-xs font-semibold';
    lbl.style.color = 'var(--text-muted)';
    lbl.textContent = f.label;
    group.appendChild(lbl);

    let fieldEl;
    if (f.type === 'select') {
      fieldEl = document.createElement('select');
      fieldEl.className = 'w-full h-11 px-3 text-sm rounded-xl focus:outline-none';
      (f.options || []).forEach((opt) => {
        const option = document.createElement('option');
        option.value = opt.value;
        option.textContent = opt.label;
        if (opt.value === f.value) option.selected = true;
        fieldEl.appendChild(option);
      });
    } else {
      fieldEl = document.createElement('input');
      fieldEl.type = f.type || 'text';
      fieldEl.placeholder = f.placeholder || '';
      fieldEl.value = f.value ?? '';
      if (f.min !== undefined) fieldEl.min = f.min;
      if (f.max !== undefined) fieldEl.max = f.max;
      fieldEl.className = 'w-full h-11 px-3.5 text-sm rounded-xl focus:outline-none select-text';
    }
    fieldEl.style.backgroundColor = 'var(--bg-elevated)';
    fieldEl.style.color = 'var(--text-primary)';
    fieldEl.style.border = '1px solid var(--border-subtle)';
    inputs[f.id] = fieldEl;
    group.appendChild(fieldEl);
    els.modalFields.appendChild(group);
  });

  state.onModalConfirm = async () => {
    const payload = {};
    Object.keys(inputs).forEach((key) => {
      payload[key] = inputs[key].value;
    });
    if (typeof onConfirm === 'function') {
      const ok = await onConfirm(payload);
      if (ok !== false) closeModal();
    } else {
      closeModal();
    }
  };

  els.modalOverlay.classList.remove('hidden');
  refreshIcons();
  const firstInput = els.modalFields.querySelector('input, select');
  if (firstInput) setTimeout(() => firstInput.focus(), 50);
}

function closeModal() {
  state.onModalConfirm = null;
  els.modalOverlay.classList.add('hidden');
}
