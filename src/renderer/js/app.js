/**
 * IBMS - Main Application Controller
 * Handles login, routing, and page navigation
 */

let currentUser = null;

/**
 * Common delete confirmation modal - returns Promise<boolean>
 * @param {Object} options - { title?, message, confirmLabel?, cancelLabel? }
 * @returns {Promise<boolean>} true if confirmed, false if cancelled
 */
window.showDeleteConfirm = function(options = {}) {
  const modal = document.getElementById('delete-confirm-modal');
  const titleEl = document.getElementById('delete-confirm-title');
  const messageEl = document.getElementById('delete-confirm-message');
  const cancelBtn = document.getElementById('delete-confirm-cancel');
  const deleteBtn = document.getElementById('delete-confirm-delete');
  const backdrop = document.querySelector('.delete-confirm-backdrop');
  if (!modal || !titleEl || !messageEl || !cancelBtn || !deleteBtn) return Promise.resolve(false);

  titleEl.textContent = options.title || 'Confirm Deletion';
  messageEl.textContent = options.message || 'Are you sure? This action cannot be undone.';
  cancelBtn.textContent = options.cancelLabel || 'Cancel';
  deleteBtn.textContent = options.confirmLabel || 'Delete';

  modal.classList.remove('hidden');

  return new Promise((resolve) => {
    const finish = (result) => {
      modal.classList.add('hidden');
      cancelBtn.removeEventListener('click', onCancel);
      deleteBtn.removeEventListener('click', onConfirm);
      backdrop?.removeEventListener('click', onCancel);
      resolve(result);
    };
    const onCancel = () => finish(false);
    const onConfirm = () => finish(true);
    cancelBtn.addEventListener('click', onCancel);
    deleteBtn.addEventListener('click', onConfirm);
    backdrop?.addEventListener('click', onCancel);
  });
};
let currentToken = null;
window.currentUser = null; // Expose for billing/cancel etc.

// Initialize app - always require login; only show app if valid session exists
document.addEventListener('DOMContentLoaded', async () => {
  let session = null;
  try {
    session = await window.ibms.getSession();
  } catch (_) {}
  if (session && session.id && session.token) {
    currentUser = { id: session.id, username: session.username, role: session.role, fullName: session.full_name, companyId: session.companyId };
    window.currentUser = currentUser;
    currentToken = session.token;
    showApp();
  } else {
    // After installation: no session → require login first. Show Login if users exist, else Create Account.
    const hasUsers = window.ibms ? await window.ibms.hasUsers().catch(() => false) : false;
    if (hasUsers) {
      showLogin();
    } else {
      showCreateAccount();
    }
  }

  // Create account form - two-step: account → company setup → create
  document.getElementById('btn-company-setup')?.addEventListener('click', handleCompanySetupClick);
  document.getElementById('btn-back-to-account')?.addEventListener('click', showCreateAccountFields);
  document.getElementById('create-account-form')?.addEventListener('submit', handleCreateAccount);
  // Login form
  document.getElementById('login-form')?.addEventListener('submit', handleLogin);
  // Switch between Create Account, Login, and Reset Password
  document.getElementById('show-login-link')?.addEventListener('click', (e) => { e.preventDefault(); showLogin(); });
  document.getElementById('show-create-link')?.addEventListener('click', (e) => { e.preventDefault(); showCreateAccount(); });
  document.getElementById('show-reset-link')?.addEventListener('click', (e) => { e.preventDefault(); showResetPassword(); });
  document.getElementById('show-login-from-reset')?.addEventListener('click', (e) => { e.preventDefault(); showLogin(); });
  document.getElementById('reset-form')?.addEventListener('submit', handleResetPassword);
  initAuthEnhancements();
  document.getElementById('menu-toggle')?.addEventListener('click', toggleSidebar);
  initHeaderSearch();
  initHeaderAvatarMenu();
  initHeaderScrollShadow();
  initBackupCloseModal();

  // Navigation - sidebar nav items
  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const page = link.dataset.page;
      if (page) navigateTo(page);
    });
  });

  // Event delegation for dashboard cards and links (dashboard Quick Actions, etc.)
  document.addEventListener('keydown', (e) => {
    const card = e.target.closest('.dashboard-card[data-page]');
    if (card && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      window.openReportType = card.dataset.reportType || null;
      window.openBillingFilter = card.dataset.billingFilter || null;
      navigateTo(card.dataset.page);
    }
  });
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-page]');
    if (link) {
      e.preventDefault();
      if (link.dataset.openAddParty === 'true') window.openAddPartyModalOnLoad = true;
      if (link.dataset.openAddItem === 'true') window.openAddItemModalOnLoad = true;
      window.openReportType = link.dataset.reportType || null;
      window.openBillingFilter = link.dataset.billingFilter || null;
      navigateTo(link.dataset.page);
    }
  });

  // Event delegation for delete brand/category buttons
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.btn-delete-brand, .btn-delete-category');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const type = btn.classList.contains('btn-delete-brand') ? 'brand' : 'category';
    const id = btn.getAttribute('data-id');
    if (!id) return;
    if (typeof window.deleteInventoryItem === 'function') {
      await window.deleteInventoryItem(type, id);
    }
  });

  // Event delegation for Parties Filter button (works even when content is dynamically replaced)
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#btn-filter-parties')) return;
    if (!document.getElementById('parties-tbody')) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof window._partiesClearFilters === 'function') {
      window._partiesClearFilters();
    }
  });

  // Year validation for date inputs - restrict to 4 digits (1000-9999)
  document.addEventListener('change', (e) => {
    const input = e.target;
    if (input?.type !== 'date' || !input.value) return;
    const year = parseInt(input.value.substring(0, 4), 10);
    if (isNaN(year) || year < 1000 || year > 9999) {
      window.showSnackbar('Year must be 4 digits (1000–9999)', 'error');
      const today = new Date().toISOString().split('T')[0];
      input.value = today;
    }
  });
  document.addEventListener('blur', (e) => {
    const input = e.target;
    if (input?.type !== 'date' || !input.value) return;
    const year = parseInt(input.value.substring(0, 4), 10);
    if (isNaN(year) || year < 1000 || year > 9999) {
      window.showSnackbar('Year must be 4 digits (1000–9999)', 'error');
      const today = new Date().toISOString().split('T')[0];
      input.value = today;
    }
  }, true);

});

// Global function for delete buttons (called from onclick - works reliably in Electron)
window.deleteInventoryItem = async function(type, id) {
  try {
    if (!window.ibms) {
      window.showSnackbar('App not ready. Please try again.', 'error');
      return;
    }
    const label = type === 'brand' ? 'brand' : 'category';
    const confirmed = await window.showDeleteConfirm({
      title: `Delete ${label.charAt(0).toUpperCase() + label.slice(1)}`,
      message: `Are you sure you want to delete this ${label}? This action cannot be undone.`
    });
    if (!confirmed) return;
    const cid = window.currentUser?.companyId;
    const r = type === 'brand' ? await window.ibms.deleteBrand(String(id), cid) : await window.ibms.deleteCategory(String(id), cid);
    if (r && r.success) {
      if (typeof window.navigateTo === 'function') window.navigateTo('inventory');
      else location.reload();
    } else {
      window.showSnackbar(r?.error || 'Delete failed', 'error');
    }
  } catch (err) {
    window.showSnackbar('Error: ' + (err?.message || err || 'Failed to delete'), 'error');
  }
};

async function handleCompanySetupClick() {
  const fullName = document.getElementById('create-fullname').value.trim();
  const username = document.getElementById('create-username').value.trim();
  const password = document.getElementById('create-password').value;
  const passwordConfirm = document.getElementById('create-password-confirm').value;
  if (!fullName || !username || !password) {
    window.showSnackbar('Please fill in Full Name, Username and Password', 'error');
    return;
  }
  if (password.length < 6) {
    window.showSnackbar('Password must be at least 6 characters', 'error');
    return;
  }
  if (password !== passwordConfirm) {
    window.showSnackbar('Passwords do not match', 'error');
    return;
  }
  const check = await window.ibms.checkUsername(username);
  if (!check.available) {
    window.showSnackbar('Username already exists. Please choose a different username.', 'error');
    document.getElementById('create-username')?.focus();
    return;
  }
  document.getElementById('create-account-fields').classList.add('hidden');
  document.getElementById('create-company-fields').classList.remove('hidden');
  document.getElementById('create-account-switch')?.classList.add('hidden');
  window._updateAuthInputs?.();
}

function showCreateAccountFields() {
  document.getElementById('create-account-fields').classList.remove('hidden');
  document.getElementById('create-company-fields').classList.add('hidden');
  document.getElementById('create-account-switch')?.classList.remove('hidden');
  window._updateAuthInputs?.();
}

function validateGSTIN(gstin) {
  const s = (gstin || '').trim().toUpperCase();
  if (!s) return { valid: true };
  if (s.length !== 15) return { valid: false, message: 'GSTIN must be 15 characters' };
  const regex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!regex.test(s)) return { valid: false, message: 'Invalid GSTIN format. Example: 22AAAAA0000A1Z5' };
  return { valid: true };
}

async function handleCreateAccount(e) {
  e.preventDefault();
  const companyFields = document.getElementById('create-company-fields');
  if (!companyFields || companyFields.classList.contains('hidden')) return;
  const fullName = document.getElementById('create-fullname').value.trim();
  const username = document.getElementById('create-username').value.trim();
  const password = document.getElementById('create-password').value;
  const companyName = document.getElementById('create-company-name').value.trim();
  const gstinVal = document.getElementById('create-company-gstin').value.trim();
  if (!companyName) {
    window.showSnackbar('Company name is required', 'error');
    return;
  }
  if (gstinVal) {
    const gstCheck = validateGSTIN(gstinVal);
    if (!gstCheck.valid) {
      window.showSnackbar(gstCheck.message, 'error');
      document.getElementById('create-company-gstin')?.focus();
      return;
    }
  }
  const check = await window.ibms.checkUsername(username);
  if (!check.available) {
    window.showSnackbar('Username already exists. Please choose a different username.', 'error');
    return;
  }
  const userData = { fullName, username, password };
  const companyData = {
    name: companyName,
    gstin: gstinVal ? gstinVal.toUpperCase() : '',
    phone: document.getElementById('create-company-phone').value.trim(),
    email: document.getElementById('create-company-email').value.trim()
  };
  const btn = document.getElementById('create-account-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Creating...'; }
  const result = await window.ibms.createWithCompany(userData, companyData);
  if (btn) { btn.disabled = false; btn.textContent = 'Create'; }
  if (result.success) {
    currentUser = result.user;
    window.currentUser = currentUser;
    currentToken = result.token;
    if (result.companyCode) {
      try {
        window.ibms.saveLastCompanyCode(result.companyCode);
      } catch (_) {}
      window.showSnackbar(`Account created! Your Company ID is: ${result.companyCode}. Save it for login.`, 'success', 8000);
    }
    showApp();
  } else {
    window.showSnackbar(result.error || 'Failed to create account', 'error');
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const companyIdEl = document.getElementById('login-company-id');
  const usernameEl = document.getElementById('username');
  const passwordEl = document.getElementById('password');
  const companyCode = companyIdEl?.value.trim() || '';
  const username = usernameEl?.value.trim() || '';
  const password = passwordEl?.value || '';
  const loginBtn = document.getElementById('login-btn');

  if (!companyCode || !username || !password) {
    const missing = [];
    if (!companyCode) missing.push('Company ID');
    if (!username) missing.push('Username');
    if (!password) missing.push('Password');
    window.showSnackbar('Please enter: ' + missing.join(', '), 'error');
    if (!companyCode) companyIdEl?.closest('.auth-input-wrap')?.classList.add('has-error');
    if (!username) usernameEl?.closest('.auth-input-wrap')?.classList.add('has-error');
    if (!password) passwordEl?.closest('.auth-input-wrap')?.classList.add('has-error');
    setTimeout(() => document.querySelectorAll('#login-section .auth-input-wrap.has-error').forEach(w => w.classList.remove('has-error')), 3000);
    return;
  }

  if (loginBtn) {
    loginBtn.classList.add('loading');
    loginBtn.disabled = true;
    const origText = loginBtn.innerHTML;
    loginBtn.innerHTML = '<span class="auth-spinner"></span> Signing in...';
  }

  let result;
  try {
    result = await window.ibms.login(username, password, companyCode.trim());
  } catch (err) {
    result = { success: false, error: err?.message || 'Login failed', invalidFields: [] };
  }

  if (loginBtn) {
    loginBtn.classList.remove('loading');
    loginBtn.disabled = false;
    loginBtn.textContent = 'Login';
  }

  if (result && result.success) {
    currentUser = result.user;
    window.currentUser = currentUser;
    currentToken = result.token;
    try {
      window.ibms.saveLastCompanyCode(companyCode);
    } catch (_) {}
    const rememberEl = document.getElementById('remember-me');
    if (rememberEl?.checked) {
      try {
        localStorage.setItem('ibms_remember_username', username);
        localStorage.setItem('ibms_remember_company_id', companyCode);
      } catch (_) {}
    } else {
      try {
        localStorage.removeItem('ibms_remember_username');
        localStorage.removeItem('ibms_remember_company_id');
      } catch (_) {}
    }
    showApp();
  } else {
    window.showSnackbar(result.error || 'Login failed', 'error');
    const fields = result.invalidFields || [];
    document.querySelectorAll('#login-section .auth-input-wrap').forEach(w => w.classList.remove('has-error'));
    if (fields.includes('companyId')) companyIdEl?.closest('.auth-input-wrap')?.classList.add('has-error');
    if (fields.includes('username')) usernameEl?.closest('.auth-input-wrap')?.classList.add('has-error');
    if (fields.includes('password')) passwordEl?.closest('.auth-input-wrap')?.classList.add('has-error');
    setTimeout(() => document.querySelectorAll('#login-section .auth-input-wrap.has-error').forEach(w => w.classList.remove('has-error')), 3000);
  }
}

async function handleLogout() {
  if (currentToken) await window.ibms.logout(currentToken);
  currentUser = null;
  window.currentUser = null;
  currentToken = null;
  try {
    localStorage.removeItem('ibms_remember_username');
  } catch (_) {}
  showLogin();
}

async function showCreateAccount() {
  document.getElementById('auth-view').classList.remove('hidden');
  document.getElementById('app-view').classList.add('hidden');
  document.getElementById('create-account-section')?.classList.remove('hidden');
  document.getElementById('login-section')?.classList.add('hidden');
  document.getElementById('reset-section')?.classList.add('hidden');
  showCreateAccountFields();
  window._updateAuthInputs?.();
}

async function showLogin() {
  document.getElementById('auth-view').classList.remove('hidden');
  document.getElementById('app-view').classList.add('hidden');
  document.getElementById('create-account-section')?.classList.add('hidden');
  document.getElementById('login-section')?.classList.remove('hidden');
  document.getElementById('reset-section')?.classList.add('hidden');
  const companyIdEl = document.getElementById('login-company-id');
  const usernameEl = document.getElementById('username');
  const passwordEl = document.getElementById('password');
  try {
    let companyCode = null;
    try {
      companyCode = await window.ibms.getLastCompanyCode();
    } catch (_) {}
    if (!companyCode) companyCode = localStorage.getItem('ibms_remember_company_id');
    const rememberedUsername = localStorage.getItem('ibms_remember_username');
    if (companyIdEl) {
      companyIdEl.value = companyCode || '';
      companyIdEl.closest('.auth-input-wrap')?.classList.toggle('has-value', !!(companyCode || companyIdEl.value));
    }
    if (usernameEl) {
      usernameEl.value = rememberedUsername || '';
      usernameEl.closest('.auth-input-wrap')?.classList.toggle('has-value', !!(rememberedUsername || usernameEl.value));
    }
    if (passwordEl) passwordEl.value = '';
  } catch (_) {}
  window._updateAuthInputs?.();
}

function showResetPassword() {
  document.getElementById('auth-view').classList.remove('hidden');
  document.getElementById('app-view').classList.add('hidden');
  document.getElementById('create-account-section')?.classList.add('hidden');
  document.getElementById('login-section')?.classList.add('hidden');
  document.getElementById('reset-section')?.classList.remove('hidden');
  window._updateAuthInputs?.();
}

function initAuthEnhancements() {
  const toggle = document.getElementById('login-password-toggle');
  const passwordInput = document.getElementById('password');
  const eyeOpen = toggle?.querySelector('.auth-eye-open');
  const eyeClosed = toggle?.querySelector('.auth-eye-closed');
  if (toggle && passwordInput && eyeOpen && eyeClosed) {
    toggle.addEventListener('click', () => {
      const isPass = passwordInput.type === 'password';
      passwordInput.type = isPass ? 'text' : 'password';
      eyeOpen.classList.toggle('hidden', !isPass);
      eyeClosed.classList.toggle('hidden', isPass);
      toggle.setAttribute('aria-label', isPass ? 'Hide password' : 'Show password');
    });
  }

  function updateAuthInputWrap(el) {
    const wrap = el?.closest('.auth-input-wrap');
    if (!wrap) return;
    const val = (el.value || '').trim();
    wrap.classList.toggle('has-value', val.length > 0);
  }

  document.querySelectorAll('.auth-input-wrap input').forEach(input => {
    updateAuthInputWrap(input);
    input.addEventListener('input', () => {
      updateAuthInputWrap(input);
      input.closest('.auth-input-wrap')?.classList.remove('has-error');
    });
    input.addEventListener('change', () => updateAuthInputWrap(input));
    input.addEventListener('blur', () => updateAuthInputWrap(input));
  });

  const gstinEl = document.getElementById('create-company-gstin');
  if (gstinEl) {
    gstinEl.addEventListener('blur', () => {
      const val = (gstinEl.value || '').trim();
      if (!val) return;
      const check = validateGSTIN(val);
      if (!check.valid) window.showSnackbar(check.message, 'error');
    });
  }

  window._updateAuthInputs = () => document.querySelectorAll('.auth-input-wrap input').forEach(updateAuthInputWrap);
}

async function handleResetPassword(e) {
  e.preventDefault();
  const username = document.getElementById('reset-username').value.trim();
  const newPassword = document.getElementById('reset-new-password').value;
  const confirmPassword = document.getElementById('reset-confirm-password').value;
  if (!username) { window.showSnackbar('Please enter your username', 'error'); return; }
  if (!newPassword || newPassword.length < 6) { window.showSnackbar('Password must be at least 6 characters', 'error'); return; }
  if (newPassword !== confirmPassword) { window.showSnackbar('Passwords do not match', 'error'); return; }
  try {
    const result = await window.ibms.resetPassword(username, newPassword);
    if (result.success) {
      window.showSnackbar(result.message || 'Password reset! You can now login.', 'success');
      document.getElementById('reset-form').reset();
      setTimeout(() => showLogin(), 2000);
    } else {
      window.showSnackbar(result.error || 'Reset failed', 'error');
    }
  } catch (err) {
    window.showSnackbar(err?.message || 'Reset failed', 'error');
  }
}

async function updateHeaderAvatar() {
  const avatar = document.getElementById('header-avatar');
  if (!avatar) return;
  let logoData = null;
  const company = await window.ibms.getCompany(currentUser?.companyId);
  if (company?.logo_path) {
    logoData = company.logo_path.startsWith('data:')
      ? company.logo_path
      : await window.ibms.getLogoAsBase64(company.logo_path);
  }
  if (logoData) {
    avatar.style.backgroundImage = `url(${logoData})`;
    avatar.style.backgroundSize = 'cover';
    avatar.style.backgroundPosition = 'center';
    avatar.textContent = '';
  } else {
    avatar.style.backgroundImage = '';
    avatar.style.backgroundSize = '';
    avatar.style.backgroundPosition = '';
    avatar.textContent = '🏢';
  }
}

window.refreshHeaderAvatar = updateHeaderAvatar;

async function updateHeaderCompanyName() {
  const el = document.getElementById('header-company-name');
  if (!el) return;
  const company = await window.ibms.getCompany(window.currentUser?.companyId);
  el.textContent = (company?.name || '').trim() || 'Company';
}

window.refreshHeaderCompanyName = updateHeaderCompanyName;

async function showApp() {
  document.getElementById('auth-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');
  await Promise.all([updateHeaderAvatar(), updateHeaderCompanyName()]);

  const isAdmin = (currentUser.role || '').toUpperCase() === 'ADMIN';
  const isStaffOnly = ['STAFF', 'staff', 'BILLING_USER'].includes(currentUser.role || '');
  document.querySelectorAll('.admin-only').forEach(el => {
    el.style.display = isAdmin ? '' : 'none';
  });
  document.querySelectorAll('.staff-only').forEach(el => {
    el.style.display = isAdmin ? 'none' : '';
  });
  const billingOnlyPages = ['inventory', 'parties', 'reports', 'company', 'users'];
  document.querySelectorAll('.nav-item').forEach(el => {
    const page = el.dataset.page;
    if (isStaffOnly && billingOnlyPages.includes(page)) {
      el.style.display = 'none';
    } else if (el.classList.contains('staff-only') && isAdmin) {
      el.style.display = 'none';
    } else if (page) {
      el.style.display = '';
    }
  });

  navigateTo('dashboard');
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('collapsed');
}

let _searchDebounce = null;
function initHeaderSearch() {
  const input = document.getElementById('header-search');
  const dropdown = document.getElementById('header-search-dropdown');
  if (!input || !dropdown) return;

  input.addEventListener('input', () => {
    clearTimeout(_searchDebounce);
    const q = (input.value || '').trim();
    if (!q || q.length < 2) {
      dropdown.classList.add('hidden');
      dropdown.innerHTML = '';
      return;
    }
    _searchDebounce = setTimeout(() => performSearch(q, dropdown), 250);
  });
  input.addEventListener('focus', () => {
    const q = (input.value || '').trim();
    if (q.length >= 2 && dropdown.innerHTML) dropdown.classList.remove('hidden');
  });
  input.addEventListener('blur', () => {
    setTimeout(() => dropdown.classList.add('hidden'), 150);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { input.blur(); dropdown.classList.add('hidden'); }
  });
}

function initHeaderAvatarMenu() {
  const avatar = document.getElementById('header-avatar');
  const menu = document.getElementById('header-avatar-menu');
  const logoutBtn = document.getElementById('header-logout');
  if (!avatar || !menu) return;

  function closeMenu() {
    menu.classList.add('hidden');
    avatar.setAttribute('aria-expanded', 'false');
  }

  avatar.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !menu.classList.contains('hidden');
    if (isOpen) {
      closeMenu();
    } else {
      menu.classList.remove('hidden');
      avatar.setAttribute('aria-expanded', 'true');
    }
  });

  document.addEventListener('click', (e) => {
    if (!menu.classList.contains('hidden') && !avatar.contains(e.target) && !menu.contains(e.target)) {
      closeMenu();
    }
  });

  menu.querySelectorAll('.header-menu-item[data-page]').forEach(item => {
    item.addEventListener('click', () => closeMenu());
  });

  logoutBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    closeMenu();
    handleLogout();
  });
}

function initBackupCloseModal() {
  const modal = document.getElementById('backup-close-modal');
  const btnUpdate = document.getElementById('backup-close-update');
  const btnSkip = document.getElementById('backup-close-skip');
  const btnCancel = document.getElementById('backup-close-cancel');
  const backdrop = modal?.querySelector('.backup-close-backdrop');
  if (!modal || !btnUpdate || !btnSkip || !btnCancel) return;

  function hideModal() {
    modal?.classList.add('hidden');
  }

  window.ibms.onCloseRequested(() => {
    const appView = document.getElementById('app-view');
    const isLoggedIn = appView && !appView.classList.contains('hidden');
    if (!isLoggedIn) {
      window.ibms.confirmClose(false);
      return;
    }
    modal?.classList.remove('hidden');
  });

  window.ibms.onBackupFailed((msg) => {
    hideModal();
    window.showSnackbar(msg || 'Backup failed', 'error');
  });

  btnUpdate.addEventListener('click', async () => {
    hideModal();
    const result = await window.ibms.confirmClose(true, window.currentUser?.companyId);
    if (result?.success && result?.path) {
      window.showSnackbar('Backup updated successfully (' + result.path + ')', 'success', 2000);
      setTimeout(() => window.ibms.closeNow(), 2000);
    }
  });

  btnSkip.addEventListener('click', () => {
    hideModal();
    window.ibms.confirmClose(false);
  });

  btnCancel.addEventListener('click', hideModal);
  backdrop?.addEventListener('click', hideModal);
}

function initHeaderScrollShadow() {
  const header = document.getElementById('app-header');
  const mainContent = document.querySelector('.main-content');
  if (!header || !mainContent) return;

  const onScroll = () => {
    const scrollTop = mainContent.scrollTop || 0;
    header.classList.toggle('scrolled', scrollTop > 4);
  };

  mainContent.addEventListener('scroll', onScroll, { passive: true });
}

async function performSearch(q, dropdown) {
  const qLower = q.toLowerCase();
  const results = [];
  try {
    const cid = window.currentUser?.companyId;
    const [parties, invoices, items] = await Promise.all([
      window.ibms.getParties(null, cid),
      window.ibms.getInvoices({ companyId: cid }),
      window.ibms.getItems(null, cid)
    ]);
    (parties || []).filter(p => (p.name || '').toLowerCase().includes(qLower) || (p.gstin || '').toLowerCase().includes(qLower))
      .slice(0, 5).forEach(p => results.push({ type: 'party', id: p.id, label: p.name, sub: p.party_type }));
    (invoices || []).filter(i => (i.invoice_no || '').toLowerCase().includes(qLower) || (i.party_name || '').toLowerCase().includes(qLower))
      .slice(0, 5).forEach(i => results.push({ type: 'invoice', id: i.id, label: i.invoice_no, sub: i.party_name + ' · ₹' + (i.total_amount || 0).toFixed(2) }));
    (items || []).filter(it => (it.name || '').toLowerCase().includes(qLower) || (it.item_code || '').toLowerCase().includes(qLower) || (it.barcode || '').toLowerCase().includes(qLower))
      .slice(0, 5).forEach(it => results.push({ type: 'item', id: it.id, label: it.name || it.item_code, sub: it.item_code + ' · Stock: ' + (it.current_stock ?? 0) }));
  } catch (_) {}
  if (results.length === 0) {
    dropdown.innerHTML = '<div class="header-search-option no-match">No results found</div>';
  } else {
    dropdown.innerHTML = results.map(r => {
      const typeLabel = r.type === 'party' ? 'Party' : r.type === 'invoice' ? 'Invoice' : 'Item';
      const esc = s => (s || '').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      return `<div class="header-search-option" data-type="${r.type}" data-id="${r.id}">
        <span class="header-search-option-type">${typeLabel}</span>
        <span>${esc(r.label)}</span>
        ${r.sub ? `<span style="color:var(--text-muted);font-size:0.8rem;">${esc(r.sub)}</span>` : ''}
      </div>`;
    }).join('');
    dropdown.querySelectorAll('.header-search-option:not(.no-match)').forEach(el => {
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const type = el.dataset.type;
        const id = parseInt(el.dataset.id, 10);
        document.getElementById('header-search').value = '';
        dropdown.classList.add('hidden');
        dropdown.innerHTML = '';
        if (type === 'invoice') {
          window._searchOpenInvoiceId = id;
          window.navigateTo('billing-list');
        } else if (type === 'party') {
          window._searchOpenLedgerPartyId = id;
          window.navigateTo('ledger');
        } else if (type === 'item') {
          window.navigateTo('inventory');
        }
      });
    });
  }
  dropdown.classList.remove('hidden');
}

function navigateTo(page) {
  const isAdmin = (currentUser?.role || '').toUpperCase() === 'ADMIN';
  const isStaffOnly = ['STAFF', 'staff', 'BILLING_USER'].includes(currentUser?.role || '');
  const billingOnlyPages = ['inventory', 'parties', 'reports', 'company', 'users'];
  if (isStaffOnly && billingOnlyPages.includes(page)) {
    page = 'dashboard';
  }
  if (isAdmin && page === 'profile') {
    page = 'dashboard';
  }
  document.querySelectorAll('.nav-item').forEach(l => l.classList.remove('active'));
  document.querySelector(`[data-page="${page}"]`)?.classList.add('active');

  const content = document.getElementById('page-content');
  content.innerHTML = '<div class="loading">Loading...</div>';

  const pages = {
    dashboard: () => renderDashboard(),
    billing: () => (typeof window.renderBilling === 'function' ? window.renderBilling() : Promise.resolve('<p class="error">Billing failed to load. Please refresh the app.</p>')),
    'billing-list': () => (typeof window.renderBillingList === 'function' ? window.renderBillingList() : Promise.resolve('<p class="error">Billing List failed to load. Please refresh the app.</p>')),
    quotations: () => (typeof window.renderQuotations === 'function' ? window.renderQuotations() : Promise.resolve('<p class="error">Quotations failed to load. Please refresh the app.</p>')),
    inventory: () => (typeof renderInventory === 'function' ? renderInventory() : Promise.resolve('')),
    parties: () => (typeof renderParties === 'function' ? renderParties() : Promise.resolve('')),
    ledger: () => (typeof renderLedger === 'function' ? renderLedger() : Promise.resolve('')),
    reports: () => (typeof renderReports === 'function' ? renderReports() : Promise.resolve('')),
    complaints: () => (typeof window.renderComplaints === 'function' ? window.renderComplaints() : Promise.resolve('<p class="error">Complaints failed to load.</p>')),
    company: () => (typeof renderCompany === 'function' ? renderCompany() : Promise.resolve('')),
    profile: () => (typeof renderProfile === 'function' ? renderProfile() : Promise.resolve('<p class="error">Profile failed to load.</p>')),
    users: () => (typeof renderUsers === 'function' ? renderUsers() : Promise.resolve('')),
    backup: () => (typeof renderBackup === 'function' ? renderBackup() : Promise.resolve(''))
  };

  const render = pages[page] || pages.dashboard;
  content.classList.toggle('dashboard-view', page === 'dashboard');
  content.classList.toggle('billing-view', page === 'billing');
  content.classList.toggle('company-view', page === 'company');
  content.classList.toggle('profile-view', page === 'profile');
  content.classList.toggle('users-view', page === 'users');
  content.classList.toggle('backup-view', page === 'backup');
  content.classList.toggle('parties-view', page === 'parties');
  content.classList.toggle('inventory-view', page === 'inventory');
  content.classList.toggle('ledger-view', page === 'ledger');
  content.classList.toggle('reports-view', page === 'reports');
  content.classList.toggle('complaints-view', page === 'complaints');
  content.classList.toggle('billing-list-view', page === 'billing-list');
  content.classList.toggle('quotations-view', page === 'quotations');
  render().then(html => {
    content.innerHTML = html || '<p>Page not found</p>';
    if (page === 'dashboard') {
      const salesCard = content.querySelector('.sales-overview-card');
      if (salesCard) initSalesOverviewChart(salesCard);
      const invoiceCard = content.querySelector('.invoice-summary-card');
      if (invoiceCard) initInvoiceSummaryWidget(invoiceCard);
    }
    if (page === 'billing' && typeof window.initBillingEvents === 'function') window.initBillingEvents();
    if (page === 'billing-list' && typeof window.initBillingListEvents === 'function') window.initBillingListEvents();
    if (page === 'quotations' && typeof window.initQuotationsEvents === 'function') window.initQuotationsEvents();
    if (page === 'inventory' && typeof initInventoryEvents === 'function') initInventoryEvents();
    if (page === 'parties' && typeof initPartiesEvents === 'function') initPartiesEvents();
    if (page === 'ledger' && typeof initLedgerEvents === 'function') initLedgerEvents();
    if (page === 'reports' && typeof initReportsEvents === 'function') initReportsEvents();
    if (page === 'complaints' && typeof window.initComplaintsEvents === 'function') window.initComplaintsEvents();
    if (page === 'company' && typeof initCompanyEvents === 'function') initCompanyEvents();
    if (page === 'profile' && typeof initProfileEvents === 'function') initProfileEvents();
    if (page === 'users' && typeof initUsersEvents === 'function') initUsersEvents();
    if (page === 'backup' && typeof initBackupEvents === 'function') initBackupEvents();
  }).catch(err => {
    content.innerHTML = `<div class="error">Error: ${err.message}</div>`;
    window.showSnackbar(window.AppToast?.humanizeError?.(err) || 'Failed to load page', 'error');
  });
}

window.navigateTo = navigateTo;

window.dashboardSalesDateRange = window.dashboardSalesDateRange || 'last7';
window.dashboardInvoiceSummaryRange = window.dashboardInvoiceSummaryRange || 'thisMonth';

/**
 * Reusable Sales Overview Chart - computes data for date range
 * @param {Array} invoices - invoice list
 * @param {string} dateRange - 'today' | 'last7' | 'last30' | 'thisMonth'
 * @param {string} currency - e.g. '₹'
 * @returns {{ data: Array, total: number, comparisonPercentage: number, label: string }}
 */
function computeSalesOverviewData(invoices, dateRange, currency = '₹') {
  const toDateStr = d => d.toISOString().split('T')[0];
  const getDayInvoices = (dateStr) => invoices.filter(inv => inv.invoice_date === dateStr);
  const getTotal = (invList) => invList.reduce((s, inv) => s + (inv.total_amount || 0), 0);

  let data = [];
  let total = 0;
  let previousTotal = 0;
  const now = new Date();

  if (dateRange === 'today') {
    const todayStr = toDateStr(now);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = toDateStr(yesterday);
    const todayInv = getDayInvoices(todayStr);
    const yesterdayInv = getDayInvoices(yesterdayStr);
    data = [{ date: todayStr, total: getTotal(todayInv), count: todayInv.length, label: 'Today' }];
    total = getTotal(todayInv);
    previousTotal = getTotal(yesterdayInv);
  } else if (dateRange === 'last7') {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = toDateStr(d);
      const dayInv = getDayInvoices(dateStr);
      const t = getTotal(dayInv);
      data.push({ date: dateStr, total: t, count: dayInv.length, label: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()] });
      total += t;
    }
    for (let i = 13; i >= 7; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      previousTotal += getTotal(getDayInvoices(toDateStr(d)));
    }
  } else if (dateRange === 'last6Months') {
    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    for (let m = 5; m >= 0; m--) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const monthKey = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      const daysInMonth = nextMonth.getDate();
      let monthTotal = 0;
      let monthCount = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        const dayDate = new Date(d.getFullYear(), d.getMonth(), day);
        const dateStr = toDateStr(dayDate);
        const dayInv = getDayInvoices(dateStr);
        monthTotal += getTotal(dayInv);
        monthCount += dayInv.length;
      }
      const yearShort = String(d.getFullYear()).slice(-2);
      data.push({ date: monthKey, total: monthTotal, count: monthCount, label: monthNames[d.getMonth()] + " '" + yearShort });
      total += monthTotal;
    }
    for (let m = 11; m >= 6; m--) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      for (let day = 1; day <= nextMonth.getDate(); day++) {
        const dayDate = new Date(d.getFullYear(), d.getMonth(), day);
        previousTotal += getTotal(getDayInvoices(toDateStr(dayDate)));
      }
    }
  } else if (dateRange === 'thisMonth') {
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const daysInPeriod = now.getDate();
    for (let i = 0; i < daysInPeriod; i++) {
      const d = new Date(firstOfMonth);
      d.setDate(d.getDate() + i);
      const dateStr = toDateStr(d);
      const dayInv = getDayInvoices(dateStr);
      const t = getTotal(dayInv);
      data.push({ date: dateStr, total: t, count: dayInv.length, label: (i + 1).toString() });
      total += t;
    }
    const prevFirst = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevLast = new Date(now.getFullYear(), now.getMonth(), 0);
    const prevDays = Math.min(daysInPeriod, prevLast.getDate());
    for (let i = 0; i < prevDays; i++) {
      const d = new Date(prevFirst);
      d.setDate(d.getDate() + i);
      previousTotal += getTotal(getDayInvoices(toDateStr(d)));
    }
  }

  const comparisonPercentage = previousTotal > 0 ? ((total - previousTotal) / previousTotal) * 100 : (total > 0 ? 100 : 0);
  const rangeLabels = { today: 'Today', last7: 'Last 7 Days', last6Months: 'Last 6 Months', thisMonth: 'This Month' };
  return { data, total, comparisonPercentage, label: rangeLabels[dateRange] || dateRange };
}

/**
 * Get bar fill color: lowest=red, highest=orange, others=blue
 * Applied when multiple bars (last7, last6Months, thisMonth)
 */
function getBarFillColor(total, data, useColorCoding) {
  if (!useColorCoding || data.length === 0) return null;
  const totals = data.map(d => d.total);
  const minT = Math.min(...totals);
  const maxT = Math.max(...totals);
  if (minT === maxT) return '#94a3b8';
  if (total === minT) return '#dc2626';
  if (total === maxT) return '#ea580c';
  return '#60A5FA';
}

/**
 * Build Sales Overview Chart HTML (reusable component)
 */
function buildSalesOverviewChart(props) {
  const { data, total, comparisonPercentage, dateRange, currency = '₹', gradientId = 'salesBarGrad' } = props;
  const maxSales = Math.max(...data.map(s => s.total), 1);
  const chartPad = { left: 48, right: 36, top: 24, bottom: 40 };
  const chartW = 400 - chartPad.left - chartPad.right;
  const chartH = 200 - chartPad.top - chartPad.bottom;
  const barCount = Math.max(data.length, 1);
  const barGap = 12;
  const barWidth = Math.max(10, Math.min(36, (chartW - (barCount - 1) * barGap) / barCount));
  const useColorCoding = ['last7', 'last6Months', 'thisMonth'].includes(dateRange) && data.length > 1;
  const barBars = data.map((s, i) => {
    const x = chartPad.left + i * (barWidth + barGap);
    const h = maxSales > 0 ? (s.total / maxSales) * chartH : 0;
    const y = chartPad.top + chartH - h;
    const fill = getBarFillColor(s.total, data, useColorCoding);
    return { x, y, w: barWidth, h, fill, ...s };
  });

  const fmt = (n) => currency + ' ' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const pctText = comparisonPercentage >= 0 ? `↑ ${comparisonPercentage.toFixed(1)}%` : `↓ ${Math.abs(comparisonPercentage).toFixed(1)}%`;

  return `
    <div class="sales-overview-card">
      <div class="sales-overview-header">
        <div class="sales-overview-header-left">
          <h3 class="sales-overview-title">Sales Overview</h3>
          <div class="sales-overview-stats">
            <span class="sales-overview-total">${fmt(total)}</span>
            <span class="sales-overview-trend sales-overview-trend-${comparisonPercentage >= 0 ? 'up' : 'down'}">${pctText} vs previous period</span>
          </div>
        </div>
        <div class="sales-overview-header-right">
          <select id="sales-overview-range" class="sales-overview-select" data-range="${dateRange}">
            <option value="today" ${dateRange === 'today' ? 'selected' : ''}>Today</option>
            <option value="last7" ${dateRange === 'last7' ? 'selected' : ''}>Last 7 Days</option>
            <option value="last6Months" ${dateRange === 'last6Months' ? 'selected' : ''}>Last 6 Months</option>
            <option value="thisMonth" ${dateRange === 'thisMonth' ? 'selected' : ''}>This Month</option>
          </select>
        </div>
      </div>
      <div class="sales-overview-chart-wrap">
        <svg viewBox="0 0 400 240" class="sales-overview-chart" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="${gradientId}" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stop-color="#2563EB"/>
              <stop offset="100%" stop-color="#60A5FA"/>
            </linearGradient>
          </defs>
          ${Array.from({ length: 5 }, (_, i) => {
            const y = chartPad.top + (chartH / 4) * i;
            return `<line x1="${chartPad.left}" y1="${y}" x2="${chartPad.left + chartW}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>`;
          }).join('')}
          ${barBars.map((b, i) => {
            const fill = b.fill || `url(#${gradientId})`;
            return `
            <g class="sales-overview-bar" data-index="${i}" data-total="${b.total}" data-count="${b.count}" data-label="${(b.label || '').replace(/"/g, '&quot;')}">
              <rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="7" ry="7" fill="${fill}" class="sales-bar-rect" style="transform-origin: center bottom; animation: salesBarRise 0.4s ease-out ${i * 0.05}s forwards"/>
            </g>
          `;
          }).join('')}
          ${barBars.map((b, i) => {
            const x = chartPad.left + i * (barWidth + barGap) + barWidth / 2;
            const lbl = (b.label || '').length > 8 ? (b.label || '').substring(0, 8) : (b.label || '');
            return `<text x="${x}" y="230" font-size="11" fill="#64748B" text-anchor="middle">${lbl}</text>`;
          }).join('')}
          <text x="${chartPad.left - 8}" y="${chartPad.top + chartH / 2}" font-size="10" fill="#64748B" text-anchor="end" transform="rotate(-90 ${chartPad.left - 8} ${chartPad.top + chartH / 2})">${currency}</text>
        </svg>
      </div>
      <div id="sales-overview-tooltip" class="sales-overview-tooltip hidden"></div>
    </div>
  `;
}

function filterInvoicesByRange(invoices, range) {
  const now = new Date();
  const toDateStr = d => d.toISOString().split('T')[0];
  if (range === 'today') {
    const today = toDateStr(now);
    return invoices.filter(i => i.invoice_date === today);
  }
  if (range === 'last7') {
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffStr = toDateStr(cutoff);
    return invoices.filter(i => (i.invoice_date || '') >= cutoffStr);
  }
  if (range === 'last6Months') {
    const cutoff = new Date(now.getFullYear(), now.getMonth() - 6, 1);
    const cutoffStr = toDateStr(cutoff);
    return invoices.filter(i => (i.invoice_date || '') >= cutoffStr);
  }
  if (range === 'thisMonth') {
    const first = toDateStr(new Date(now.getFullYear(), now.getMonth(), 1));
    const last = toDateStr(now);
    return invoices.filter(i => (i.invoice_date || '') >= first && (i.invoice_date || '') <= last);
  }
  return invoices;
}

function buildInvoiceSummaryWidget(props) {
  const { totalAmount, gstPct, retailPct, gstCount, retailCount, dateRange } = props;
  const gradientId = 'invSummaryGrad-' + Date.now();
  const circumference = 2 * Math.PI * 72;
  const strokeWidth = 28;
  const r = 72;
  const gstLen = (gstPct / 100) * circumference;
  const retailLen = (retailPct / 100) * circumference;
  const fmt = (n) => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const rangeLabels = { today: 'Today', last7: 'Last 7 Days', last6Months: 'Last 6 Months', thisMonth: 'This Month' };
  const rangeLabel = rangeLabels[dateRange] || 'This Month';

  return `
    <div class="invoice-summary-card">
      <div class="invoice-summary-header">
        <h3 class="invoice-summary-title">Invoice Summary</h3>
        <select id="invoice-summary-range" class="invoice-summary-select" data-range="${dateRange}">
          <option value="today" ${dateRange === 'today' ? 'selected' : ''}>Today</option>
          <option value="last7" ${dateRange === 'last7' ? 'selected' : ''}>Last 7 Days</option>
          <option value="last6Months" ${dateRange === 'last6Months' ? 'selected' : ''}>Last 6 Months</option>
          <option value="thisMonth" ${dateRange === 'thisMonth' ? 'selected' : ''}>This Month</option>
        </select>
      </div>
      <div class="invoice-summary-body">
        <div class="invoice-summary-donut-wrap">
          <svg viewBox="0 0 200 200" class="invoice-summary-donut" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="${gradientId}-gst" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stop-color="#1C56F2"/>
                <stop offset="100%" stop-color="#4F8CFF"/>
              </linearGradient>
              <linearGradient id="${gradientId}-retail" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stop-color="#5B3DF5"/>
                <stop offset="100%" stop-color="#7B61FF"/>
              </linearGradient>
              <filter id="${gradientId}-shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity="0.15"/>
              </filter>
            </defs>
            <circle cx="100" cy="100" r="${r}" fill="none" stroke="#E8ECF4" stroke-width="${strokeWidth}" class="invoice-donut-bg"/>
            <circle cx="100" cy="100" r="${r}" fill="none" stroke="url(#${gradientId}-retail)" stroke-width="${strokeWidth}" stroke-dasharray="${retailLen} ${circumference}" stroke-dashoffset="0" transform="rotate(-90 100 100)" class="invoice-donut-segment invoice-donut-retail" data-segment="retail"/>
            <circle cx="100" cy="100" r="${r}" fill="none" stroke="url(#${gradientId}-gst)" stroke-width="${strokeWidth}" stroke-dasharray="${gstLen} ${circumference}" stroke-dashoffset="${-retailLen}" transform="rotate(-90 100 100)" class="invoice-donut-segment invoice-donut-gst" data-segment="gst"/>
            <g class="invoice-donut-center">
              <text x="100" y="88" font-size="18" font-weight="700" fill="#0F172A" text-anchor="middle" class="invoice-donut-amount">${fmt(totalAmount)}</text>
              <text x="100" y="106" font-size="11" fill="#64748B" text-anchor="middle">Total Invoices</text>
              <text x="100" y="128" font-size="10" fill="#64748B" text-anchor="middle">GST: ${gstPct}% · Retail: ${retailPct}%</text>
            </g>
          </svg>
        </div>
        <div class="invoice-summary-legend">
          <div class="invoice-summary-pill invoice-summary-pill-gst">
            <span class="invoice-summary-pill-dot"></span>
            <span>GST — ${gstCount} invoice${gstCount !== 1 ? 's' : ''}</span>
          </div>
          <div class="invoice-summary-pill invoice-summary-pill-retail">
            <span class="invoice-summary-pill-dot"></span>
            <span>Retail — ${retailCount} invoice${retailCount !== 1 ? 's' : ''}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function initInvoiceSummaryWidget(cardEl) {
  if (!cardEl) return;
  const select = cardEl.querySelector('#invoice-summary-range');
  select?.addEventListener('change', () => {
    window.dashboardInvoiceSummaryRange = select.value;
    window.navigateTo('dashboard');
  });
  const segments = cardEl.querySelectorAll('.invoice-donut-segment');
  segments.forEach(seg => {
    seg.addEventListener('mouseenter', () => seg.classList.add('invoice-donut-hover'));
    seg.addEventListener('mouseleave', () => seg.classList.remove('invoice-donut-hover'));
  });
}

function initSalesOverviewChart(cardEl) {
  if (!cardEl) return;
  const tooltip = cardEl.querySelector('#sales-overview-tooltip');
  const bars = cardEl.querySelectorAll('.sales-overview-bar');

  bars.forEach((g) => {
    const rect = g.querySelector('rect');
    if (!g || !rect || !tooltip) return;
    const fmt = (n) => '₹ ' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 0 });
    const total = parseFloat(g.dataset.total || 0);
    const count = parseInt(g.dataset.count || 0, 10);
    const label = g.dataset.label || '';

    g.addEventListener('mouseenter', () => {
      rect.classList.add('sales-bar-hover');
      tooltip.innerHTML = `<strong>${label}</strong><br>${fmt(total)}${count > 0 ? `<br>${count} invoice${count !== 1 ? 's' : ''}` : ''}`;
      tooltip.classList.remove('hidden');
      const r = rect.getBoundingClientRect();
      const left = r.left + r.width / 2;
      const top = r.top;
      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
    });
    g.addEventListener('mouseleave', () => {
      rect.classList.remove('sales-bar-hover');
      tooltip.classList.add('hidden');
    });
  });

  const select = cardEl.querySelector('#sales-overview-range');
  select?.addEventListener('change', () => {
    window.dashboardSalesDateRange = select.value;
    window.navigateTo('dashboard');
  });
}

async function renderDashboard() {
  const cid = window.currentUser?.companyId;
  const parties = await window.ibms.getParties('Customer', cid);
  const invoices = await window.ibms.getInvoices({ companyId: cid });
  const outstanding = await window.ibms.getOutstandingBalances(cid);
  const today = new Date().toISOString().split('T')[0];
  const todayInvoices = invoices.filter(i => i.invoice_date === today);
  const gstInvoices = invoices.filter(i => i.invoice_type === 'GST');
  const retailInvoices = invoices.filter(i => i.invoice_type === 'Retail');
  const outstandingTotal = outstanding.reduce((s, o) => s + o.balance, 0);

  const dateRange = window.dashboardSalesDateRange || 'last7';
  const salesOverview = computeSalesOverviewData(invoices, dateRange, '₹');
  const gradientId = 'salesBarGrad-' + Date.now();
  const salesOverviewHtml = buildSalesOverviewChart({
    data: salesOverview.data,
    total: salesOverview.total,
    comparisonPercentage: salesOverview.comparisonPercentage,
    dateRange,
    currency: '₹',
    gradientId
  });

  const invoiceSummaryRange = window.dashboardInvoiceSummaryRange || 'thisMonth';
  const filteredInvoices = filterInvoicesByRange(invoices, invoiceSummaryRange);
  const gstFiltered = filteredInvoices.filter(i => i.invoice_type === 'GST');
  const retailFiltered = filteredInvoices.filter(i => i.invoice_type === 'Retail');
  const gstPct = filteredInvoices.length ? Math.round((gstFiltered.length / filteredInvoices.length) * 100) : 0;
  const retailPct = filteredInvoices.length ? Math.round((retailFiltered.length / filteredInvoices.length) * 100) : 0;
  const totalAmount = filteredInvoices.reduce((s, i) => s + (i.total_amount || 0), 0);
  const invoiceSummaryHtml = buildInvoiceSummaryWidget({
    totalAmount,
    gstPct,
    retailPct,
    gstCount: gstFiltered.length,
    retailCount: retailFiltered.length,
    dateRange: invoiceSummaryRange
  });

  return `
    <div class="dashboard-page dashboard-new">
      <h1 class="dashboard-title">Dashboard</h1>
      <p class="dashboard-subtitle">Welcome, ${currentUser.fullName || currentUser.username}</p>

      <div class="dashboard-kpi-grid">
        <div class="dashboard-kpi-card dashboard-card" data-page="parties" role="button" tabindex="0">
          <div class="dashboard-kpi-icon dashboard-kpi-icon-blue">👥</div>
          <div class="dashboard-kpi-label">Total Customers</div>
          <div class="dashboard-kpi-value">${parties.length}</div>
          <div class="dashboard-kpi-trend">View all customers</div>
        </div>
        <div class="dashboard-kpi-card dashboard-card" data-page="billing-list" role="button" tabindex="0">
          <div class="dashboard-kpi-icon dashboard-kpi-icon-green">🧾</div>
          <div class="dashboard-kpi-label">Today's Invoices</div>
          <div class="dashboard-kpi-value">${todayInvoices.length}</div>
          <div class="dashboard-kpi-trend">View billing list</div>
        </div>
        <div class="dashboard-kpi-card dashboard-card" data-page="billing-list" role="button" tabindex="0">
          <div class="dashboard-kpi-icon dashboard-kpi-icon-purple">📋</div>
          <div class="dashboard-kpi-label">Total Invoices</div>
          <div class="dashboard-kpi-value">${invoices.length}</div>
          <div class="dashboard-kpi-trend">View all invoices</div>
        </div>
        <div class="dashboard-kpi-card dashboard-card" data-page="reports" data-report-type="outstanding" role="button" tabindex="0">
          <div class="dashboard-kpi-icon dashboard-kpi-icon-amber">💰</div>
          <div class="dashboard-kpi-label">Outstanding Amount</div>
          <div class="dashboard-kpi-value">₹ ${outstandingTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="dashboard-kpi-trend">View outstanding report</div>
        </div>
      </div>

      <div class="dashboard-charts-grid">
        ${salesOverviewHtml}
        ${invoiceSummaryHtml}
      </div>

      <div class="dashboard-quick-section">
        <h3 class="dashboard-quick-title">Quick Actions</h3>
        <div class="dashboard-quick-grid">
          <a href="#" data-page="billing" class="dashboard-action-card">
            <div class="dashboard-action-icon">➕</div>
            <span class="dashboard-action-label">New Invoice</span>
          </a>
          <a href="#" data-page="billing-list" class="dashboard-action-card">
            <div class="dashboard-action-icon">📋</div>
            <span class="dashboard-action-label">Billing List</span>
          </a>
          <a href="#" data-page="parties" data-open-add-party="true" class="dashboard-action-card">
            <div class="dashboard-action-icon">👤</div>
            <span class="dashboard-action-label">Add Party</span>
          </a>
          <a href="#" data-page="inventory" data-open-add-item="true" class="dashboard-action-card">
            <div class="dashboard-action-icon">📦</div>
            <span class="dashboard-action-label">Add Item</span>
          </a>
          <a href="#" data-page="reports" class="dashboard-action-card">
            <div class="dashboard-action-icon">📈</div>
            <span class="dashboard-action-label">Reports</span>
          </a>
        </div>
      </div>
    </div>
  `;
}
