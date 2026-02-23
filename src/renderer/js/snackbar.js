/**
 * IBMS - Global Snackbar (Toast Notification) System
 * Enterprise-grade, reusable notification component
 * Supports: success, error, warning, info
 */

(function () {
  'use strict';

  const DEFAULTS = {
    success: 3500,
    error: 4000,
    warning: 4000,
    info: 4000
  };

  const ICONS = {
    success: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    error: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
  };

  const LABELS = {
    success: 'Success',
    error: 'Error',
    warning: 'Warning',
    info: 'Information'
  };

  let queue = [];
  let visible = [];
  let container = null;
  const MAX_VISIBLE = 3;
  const DEDUP_WINDOW = 500;
  let lastMessages = [];

  function getContainer() {
    if (container) return container;
    container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      container.setAttribute('aria-label', 'Notifications');
      document.body.appendChild(container);
    }
    return container;
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function isDuplicate(message, type) {
    const now = Date.now();
    lastMessages = lastMessages.filter(m => now - m.time < DEDUP_WINDOW);
    const dup = lastMessages.some(m => m.message === message && m.type === type);
    if (!dup) lastMessages.push({ message, type, time: now });
    return dup;
  }

  function createToast(opts) {
    const id = 'toast-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const type = opts.type || 'info';
    const message = opts.message || '';
    const duration = opts.duration ?? DEFAULTS[type] ?? 4000;
    const action = opts.action;

    const el = document.createElement('div');
    el.id = id;
    el.className = `toast toast-${type}`;
    el.setAttribute('role', 'alert');
    el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    el.setAttribute('aria-label', `${LABELS[type]}: ${message}`);

    const icon = ICONS[type] || ICONS.info;

    el.innerHTML = `
      <div class="toast-icon" aria-hidden="true">${icon}</div>
      <div class="toast-content">
        <p class="toast-message">${escapeHtml(message)}</p>
        ${action ? `<button type="button" class="toast-action" data-action="${escapeHtml(action.label)}">${escapeHtml(action.label)}</button>` : ''}
      </div>
      <button type="button" class="toast-close" aria-label="Dismiss notification" tabindex="0">×</button>
    `;

    let timer = null;

    function dismiss() {
      if (timer) clearTimeout(timer);
      el.classList.add('toast-exit');
      const onEnd = () => {
        el.remove();
        visible = visible.filter(t => t.id !== id);
        processQueue();
      };
      if (prefersReducedMotion()) {
        onEnd();
      } else {
        el.addEventListener('animationend', onEnd, { once: true });
        setTimeout(onEnd, 280);
      }
    }

    el.querySelector('.toast-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      dismiss();
    });

    el.querySelector('.toast-action')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (action?.onClick) action.onClick();
      dismiss();
    });

    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      }
    });

    timer = setTimeout(dismiss, duration);

    return { id, el, dismiss };
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function processQueue() {
    const cont = getContainer();
    while (queue.length > 0) {
      if (visible.length >= MAX_VISIBLE) {
        const oldest = visible[0];
        if (oldest.dismiss) oldest.dismiss();
        break;
      }
      const opts = queue.shift();
      if (isDuplicate(opts.message, opts.type)) continue;
      const toast = createToast(opts);
      visible.push({ id: toast.el.id, opts, dismiss: toast.dismiss });
      cont.appendChild(toast.el);
      requestAnimationFrame(() => toast.el.classList.add('toast-enter'));
    }
  }

  function show(optsOrMessage, typeOrUndef, durationMs) {
    let options;
    if (arguments.length >= 2 && typeof typeOrUndef === 'string') {
      options = { message: String(optsOrMessage || ''), type: typeOrUndef };
      if (durationMs != null) options.duration = durationMs;
    } else if (typeof optsOrMessage === 'string') {
      options = { message: optsOrMessage, type: 'info' };
    } else if (typeof optsOrMessage === 'object' && optsOrMessage !== null) {
      options = { ...optsOrMessage };
    } else {
      options = { message: String(optsOrMessage || ''), type: 'info' };
    }
    const type = ['success', 'error', 'warning', 'info'].includes(options.type) ? options.type : 'info';
    const message = (options.message || '').trim();
    if (!message) return;
    queue.push({ ...options, type, message });
    processQueue();
  }

  function humanizeError(err) {
    if (!err) return 'Something went wrong. Please try again.';
    const msg = typeof err === 'string' ? err : (err.message || err.error || String(err));
    const s = msg.toLowerCase();
    if (s.includes('network') || s.includes('fetch') || s.includes('connection')) return 'Network error. Check your connection.';
    if (s.includes('401') || s.includes('unauthorized')) return 'Session expired. Please log in again.';
    if (s.includes('403') || s.includes('forbidden')) return 'You don\'t have permission for this action.';
    if (s.includes('500') || s.includes('internal server')) return 'We\'re having trouble processing this. Please try again.';
    if (s.includes('timeout')) return 'Request timed out. Please try again.';
    if (msg.length > 120) return 'Something went wrong. Please try again.';
    return msg;
  }

  window.showSnackbar = show;
  window.AppToast = { show, humanizeError };
})();
