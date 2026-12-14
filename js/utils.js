'use strict';

// =====================================================================
// ICON & GENERAL UTILITIES
// =====================================================================
function createLucideIconEl(name, cls = 'lucide-icon-sm') {
  const icon = document.createElement('i');
  icon.setAttribute('data-lucide', name);
  icon.className = cls;
  return icon;
}

function setIcon(id, name, color) {
  const current = document.getElementById(id);
  if (!current) return;
  const icon = createLucideIconEl(name, 'lucide-icon-sm shrink-0');
  icon.id = id;
  if (color) icon.style.color = color;
  current.replaceWith(icon);
}

function refreshIcons() {
  try {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({
        attrs: {
          'stroke-width': 2,
        },
      });
    }
  } catch (_) {}
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function isWideScreen() {
  return window.innerWidth >= 1024;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return 'Remote';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function showToast(message) {
  const host = document.getElementById('toastHost');
  if (!host) return;
  const item = document.createElement('div');
  item.className = 'px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-lg transition-all duration-200 opacity-0 -translate-y-1';
  item.style.backgroundColor = 'var(--text-primary)';
  item.style.color = 'var(--bg-surface)';
  item.textContent = message;
  host.appendChild(item);
  requestAnimationFrame(() => item.classList.remove('opacity-0', '-translate-y-1'));
  setTimeout(() => {
    item.classList.add('opacity-0', '-translate-y-1');
    setTimeout(() => item.remove(), 200);
  }, 2400);
}
