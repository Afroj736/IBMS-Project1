/**
 * User Management (Admin only) - SaaS-style design
 */

const USERS_PER_PAGE = 10;

function getInitials(name, username) {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (parts[0][0] || '').toUpperCase();
  }
  return (username || 'U').substring(0, 2).toUpperCase();
}

function getRoleBadgeClass(role) {
  if (role === 'ADMIN') return 'users-role-admin';
  if (role === 'BILLING_USER') return 'users-role-billing';
  return 'users-role-staff';
}

async function renderUsers() {
  const allUsers = await window.ibms.getUsers(window.currentUser?.companyId);

  return `
    <div class="users-page">
      <div class="users-header">
        <div>
          <h1 class="users-title">Users</h1>
          <p class="users-subtitle">Manage your team's access and permissions.</p>
        </div>
        <button type="button" class="users-btn-add" id="btn-add-user">
          <span class="users-btn-add-icon">➕</span> Add User
        </button>
      </div>

      <div class="users-card">
        <div class="users-filter-bar">
          <div class="users-search-wrap">
            <span class="users-search-icon">🔍</span>
            <input type="text" id="users-search" class="users-search-input" placeholder="Search users...">
          </div>
          <select id="users-role-filter" class="users-filter-select">
            <option value="">All Roles</option>
            <option value="ADMIN">Admin</option>
            <option value="BILLING_USER">Billing User</option>
          </select>
          <select id="users-status-filter" class="users-filter-select">
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div class="users-table-wrap">
          <table class="users-table">
            <thead>
              <tr>
                <th>User</th>
                <th>ID</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="users-tbody">
              ${allUsers.slice(0, USERS_PER_PAGE).map(u => {
                const idVal = u.user_code || ((u.role || '').toUpperCase() === 'ADMIN' ? 'ADM-' + String(u.id).padStart(6, '0') : 'STAFF-' + String(u.id).padStart(6, '0'));
                return `
                <tr class="users-row" data-id="${u.id}">
                  <td>
                    <div class="users-user-cell">
                      <div class="users-avatar">${getInitials(u.full_name, u.username)}</div>
                      <div>
                        <div class="users-fullname">${(u.full_name || u.username || '').replace(/</g, '&lt;')}</div>
                        <div class="users-username">@${(u.username || '').replace(/</g, '&lt;')}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="users-id-value">${(idVal || '').replace(/</g, '&lt;')}</span></td>
                  <td><span class="users-role-badge ${getRoleBadgeClass(u.role)}">${(u.role === 'BILLING_USER' ? 'Billing User' : u.role || '').replace(/</g, '&lt;')}</span></td>
                  <td>
                    <label class="users-toggle-wrap">
                      <input type="checkbox" class="users-toggle" data-id="${u.id}" ${u.is_active ? 'checked' : ''}>
                      <span class="users-toggle-slider"></span>
                    </label>
                  </td>
                  <td>
                    <div class="users-actions-cell">
                      <button type="button" class="users-menu-btn" data-id="${u.id}" title="Actions">⋮</button>
                      <div class="users-dropdown hidden" id="users-menu-${u.id}">
                        <button type="button" class="users-dropdown-item users-edit" data-id="${u.id}">Edit</button>
                        <button type="button" class="users-dropdown-item users-reset-pw" data-id="${u.id}">Reset Password</button>
                        <button type="button" class="users-dropdown-item users-disable" data-id="${u.id}">${u.is_active ? 'Disable' : 'Enable'}</button>
                      </div>
                    </div>
                  </td>
                </tr>
              `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="users-pagination">
          <span class="users-pagination-info" id="users-pagination-info">Page 1 of ${Math.max(1, Math.ceil(allUsers.length / USERS_PER_PAGE))}</span>
          <div class="users-pagination-btns" id="users-pagination-btns"></div>
        </div>
      </div>
    </div>

    <div id="user-modal" class="modal user-add-modal hidden">
      <div class="modal-backdrop user-add-backdrop" id="user-modal-backdrop"></div>
      <div class="modal-content user-add-content">
        <div class="user-add-header">
          <h3 id="user-modal-title">Add New User</h3>
          <p class="user-add-subtitle">Enter user details to grant system access.</p>
        </div>
        <form id="user-form" class="user-add-form">
          <input type="hidden" id="user-id">
          <div class="user-add-photo" id="user-add-photo-wrap">
            <div id="user-photo-upload" class="user-photo-upload">
              <span class="user-photo-placeholder">📷</span>
              <span class="user-photo-text">Upload profile photo (optional)</span>
            </div>
            <div id="user-photo-preview" class="user-photo-preview hidden">
              <img id="user-photo-img" src="" alt="Preview">
              <button type="button" class="user-photo-remove" id="user-photo-remove">×</button>
            </div>
            <input type="file" id="user-photo-input" accept="image/*" class="hidden">
          </div>
          <div class="user-add-grid">
            <div class="user-add-field">
              <label class="user-add-label">Full Name <span class="required">*</span></label>
              <input type="text" id="user-fullname" class="user-add-input" placeholder="John Doe" required>
              <span class="user-add-error" id="err-fullname"></span>
            </div>
            <div class="user-add-field">
              <label class="user-add-label">Username <span class="required">*</span></label>
              <input type="text" id="user-username" class="user-add-input" placeholder="johndoe" required>
              <span class="user-add-error" id="err-username"></span>
            </div>
            <div class="user-add-field">
              <label class="user-add-label">Role <span class="required">*</span></label>
              <select id="user-role" class="user-add-input user-add-select">
                <option value="ADMIN">Admin</option>
                <option value="BILLING_USER" selected>Billing User</option>
              </select>
            </div>
            <div class="user-add-field">
              <label class="user-add-label">Phone Number</label>
              <div class="user-add-phone-wrap">
                <select id="user-phone-code" class="user-add-phone-code">
                  <option value="+91">+91</option>
                  <option value="+1">+1</option>
                  <option value="+44">+44</option>
                  <option value="+61">+61</option>
                  <option value="+81">+81</option>
                </select>
                <input type="tel" id="user-phone" class="user-add-input" placeholder="98765 43210">
              </div>
            </div>
            <div class="user-add-field user-add-field-full">
              <label class="user-add-label">Email Address</label>
              <input type="email" id="user-email" class="user-add-input" placeholder="john@example.com">
              <span class="user-add-error" id="err-email"></span>
            </div>
            <div class="user-add-field user-add-field-full">
              <label class="user-add-label">Password <span class="required">*</span></label>
              <div class="user-add-password-wrap">
                <div class="user-add-password-inner">
                  <input type="password" id="user-password" class="user-add-input" placeholder="Min 6 characters" required minlength="6">
                  <button type="button" class="user-add-eye-btn" id="user-password-eye" title="Show password">👁</button>
                </div>
                <button type="button" class="user-add-gen-btn" id="user-gen-password" title="Generate password">⟳</button>
              </div>
              <span class="user-add-error" id="err-password"></span>
            </div>
          </div>
          <div class="user-add-active" id="user-active-group">
            <label><input type="checkbox" id="user-active" checked> Active</label>
          </div>
          <div class="user-add-actions">
            <button type="button" class="user-add-btn-ghost" id="btn-close-user">Cancel</button>
            <button type="submit" class="user-add-btn-primary" id="user-submit-btn">Create User</button>
          </div>
        </form>
      </div>
    </div>

    <div id="user-reset-modal" class="modal users-modal hidden">
      <div class="modal-backdrop" id="user-reset-backdrop"></div>
      <div class="modal-content users-modal-content">
        <h3>Reset Password</h3>
        <form id="user-reset-form">
          <input type="hidden" id="user-reset-id">
          <div class="form-group"><label>New Password</label>
            <div class="user-add-password-inner user-reset-password-inner">
              <input type="password" id="user-reset-password" required minlength="6" placeholder="At least 6 characters">
              <button type="button" class="user-add-eye-btn" id="user-reset-password-eye" title="Show password">👁</button>
            </div>
          </div>
          <div class="form-group"><label>Confirm Password</label>
            <div class="user-add-password-inner user-reset-password-inner">
              <input type="password" id="user-reset-confirm" required minlength="6" placeholder="Re-enter password">
              <button type="button" class="user-add-eye-btn" id="user-reset-confirm-eye" title="Show password">👁</button>
            </div>
          </div>
          <div class="users-modal-actions">
            <button type="button" class="btn btn-secondary" id="btn-close-reset">Cancel</button>
            <button type="submit" class="btn btn-primary">Reset Password</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function initUsersEvents() {
  let _allUsers = [];
  let _filteredUsers = [];
  let _currentPage = 1;

  async function loadAndRender() {
    _allUsers = await window.ibms.getUsers(window.currentUser?.companyId);
    applyFilters();
  }

  function applyFilters() {
    const search = (document.getElementById('users-search')?.value || '').trim().toLowerCase();
    const roleFilter = document.getElementById('users-role-filter')?.value || '';
    const statusFilter = document.getElementById('users-status-filter')?.value || '';

    _filteredUsers = _allUsers.filter(u => {
      const matchSearch = !search || (u.username || '').toLowerCase().includes(search) || (u.full_name || '').toLowerCase().includes(search);
      const matchRole = !roleFilter || u.role === roleFilter;
      const matchStatus = !statusFilter || (statusFilter === 'active' && u.is_active) || (statusFilter === 'inactive' && !u.is_active);
      return matchSearch && matchRole && matchStatus;
    });

    _currentPage = 1;
    renderTable();
  }

  function renderTable() {
    const tbody = document.getElementById('users-tbody');
    if (!tbody) return;

    const start = (_currentPage - 1) * USERS_PER_PAGE;
    const pageUsers = _filteredUsers.slice(start, start + USERS_PER_PAGE);
    const totalPages = Math.max(1, Math.ceil(_filteredUsers.length / USERS_PER_PAGE));

    tbody.innerHTML = pageUsers.map(u => {
      const idVal = u.user_code || ((u.role || '').toUpperCase() === 'ADMIN' ? 'ADM-' + String(u.id).padStart(6, '0') : 'STAFF-' + String(u.id).padStart(6, '0'));
      return `
      <tr class="users-row" data-id="${u.id}">
        <td>
          <div class="users-user-cell">
            <div class="users-avatar">${getInitials(u.full_name, u.username)}</div>
            <div>
              <div class="users-fullname">${(u.full_name || u.username || '').replace(/</g, '&lt;')}</div>
              <div class="users-username">@${(u.username || '').replace(/</g, '&lt;')}</div>
            </div>
          </div>
        </td>
        <td><span class="users-id-value">${(idVal || '').replace(/</g, '&lt;')}</span></td>
        <td><span class="users-role-badge ${getRoleBadgeClass(u.role)}">${(u.role === 'BILLING_USER' ? 'Billing User' : u.role || '').replace(/</g, '&lt;')}</span></td>
        <td>
          <label class="users-toggle-wrap">
            <input type="checkbox" class="users-toggle" data-id="${u.id}" ${u.is_active ? 'checked' : ''}>
            <span class="users-toggle-slider"></span>
          </label>
        </td>
        <td>
          <div class="users-actions-cell">
            <button type="button" class="users-menu-btn" data-id="${u.id}" title="Actions">⋮</button>
            <div class="users-dropdown hidden" id="users-menu-${u.id}">
              <button type="button" class="users-dropdown-item users-edit" data-id="${u.id}">Edit</button>
              <button type="button" class="users-dropdown-item users-reset-pw" data-id="${u.id}">Reset Password</button>
              <button type="button" class="users-dropdown-item users-disable" data-id="${u.id}">${u.is_active ? 'Disable' : 'Enable'}</button>
            </div>
          </div>
        </td>
      </tr>
    `;
    }).join('');

    const infoEl = document.getElementById('users-pagination-info');
    if (infoEl) infoEl.textContent = `Page ${_currentPage} of ${totalPages} (${_filteredUsers.length} users)`;

    const btnsEl = document.getElementById('users-pagination-btns');
    if (btnsEl) {
      btnsEl.innerHTML = totalPages <= 1 ? '' : `
        <button type="button" class="users-page-btn" id="users-prev" ${_currentPage <= 1 ? 'disabled' : ''}>Previous</button>
        <button type="button" class="users-page-btn" id="users-next" ${_currentPage >= totalPages ? 'disabled' : ''}>Next</button>
      `;
      document.getElementById('users-prev')?.addEventListener('click', () => { _currentPage--; renderTable(); });
      document.getElementById('users-next')?.addEventListener('click', () => { _currentPage++; renderTable(); });
    }

    attachRowEvents();
  }

  function attachRowEvents() {
    document.querySelectorAll('.users-toggle').forEach(cb => {
      cb.addEventListener('change', async (e) => {
        const id = parseInt(e.target.dataset.id, 10);
        const u = _allUsers.find(x => x.id === id);
        if (!u) return;
        const r = await window.ibms.updateUser({ id, username: u.username, fullName: u.full_name || '', role: u.role, password: '', isActive: e.target.checked });
        if (r?.success) { await loadAndRender(); window.showSnackbar('User updated', 'success'); }
        else { e.target.checked = !e.target.checked; window.showSnackbar(r?.error || 'Failed', 'error'); }
      });
    });

    document.querySelectorAll('.users-menu-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        document.querySelectorAll('.users-dropdown').forEach(d => d.classList.add('hidden'));
        const menu = document.getElementById(`users-menu-${id}`);
        if (menu) {
          const rect = btn.getBoundingClientRect();
          const menuHeight = 120;
          const spaceBelow = window.innerHeight - rect.bottom;
          const spaceAbove = rect.top;
          if (spaceBelow >= menuHeight || spaceBelow >= spaceAbove) {
            menu.style.top = (rect.bottom + 4) + 'px';
            menu.style.bottom = 'auto';
          } else {
            menu.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
            menu.style.top = 'auto';
          }
          menu.style.left = Math.max(8, rect.right - 160) + 'px';
          menu.style.right = 'auto';
          menu.classList.toggle('hidden');
        }
      });
    });

    document.addEventListener('click', () => {
      document.querySelectorAll('.users-dropdown').forEach(d => d.classList.add('hidden'));
    });

    document.querySelectorAll('.users-edit').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        document.querySelectorAll('.users-dropdown').forEach(d => d.classList.add('hidden'));
        const id = parseInt(e.currentTarget.dataset.id, 10);
        const u = _allUsers.find(x => x.id === id);
        if (!u) return;
        openEditUserModal(u);
      });
    });

    document.querySelectorAll('.users-reset-pw').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.users-dropdown').forEach(d => d.classList.add('hidden'));
        document.getElementById('user-reset-id').value = btn.dataset.id;
        document.getElementById('user-reset-form').reset();
        document.getElementById('user-reset-modal').classList.remove('hidden');
      });
    });

    document.querySelectorAll('.users-disable').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        document.querySelectorAll('.users-dropdown').forEach(d => d.classList.add('hidden'));
        const id = parseInt(btn.dataset.id, 10);
        const u = _allUsers.find(x => x.id === id);
        if (!u) return;
        const newActive = !u.is_active;
        const r = await window.ibms.updateUser({ id, username: u.username, fullName: u.full_name || '', role: u.role, password: '', isActive: newActive });
        if (r?.success) { await loadAndRender(); window.showSnackbar(newActive ? 'User enabled' : 'User disabled', 'success'); }
        else window.showSnackbar(r?.error || 'Failed', 'error');
      });
    });
  }

  loadAndRender().then(() => attachRowEvents());

  document.getElementById('users-search')?.addEventListener('input', () => applyFilters());
  document.getElementById('users-role-filter')?.addEventListener('change', () => applyFilters());
  document.getElementById('users-status-filter')?.addEventListener('change', () => applyFilters());

  function openAddUserModal() {
    document.getElementById('user-modal-title').textContent = 'Add New User';
    document.getElementById('user-submit-btn').textContent = 'Create User';
    document.getElementById('user-form').reset();
    document.getElementById('user-id').value = '';
    document.getElementById('user-username').disabled = false;
    document.getElementById('user-password').required = true;
    document.getElementById('user-active-group').style.display = 'none';
    document.getElementById('user-add-photo-wrap').style.display = 'flex';
    clearUserFormErrors();
    resetUserPhotoPreview();
    document.getElementById('user-modal').classList.remove('hidden');
  }

  function openEditUserModal(u) {
    document.getElementById('user-modal-title').textContent = 'Edit User';
    document.getElementById('user-submit-btn').textContent = 'Save';
    document.getElementById('user-id').value = u.id;
    document.getElementById('user-fullname').value = u.full_name || '';
    document.getElementById('user-username').value = u.username;
    document.getElementById('user-username').disabled = true;
    document.getElementById('user-role').value = u.role;
    document.getElementById('user-password').value = '';
    document.getElementById('user-password').required = false;
    document.getElementById('user-active').checked = !!u.is_active;
    document.getElementById('user-active-group').style.display = 'block';
    document.getElementById('user-add-photo-wrap').style.display = 'none';
    clearUserFormErrors();
    document.getElementById('user-modal').classList.remove('hidden');
  }

  function clearUserFormErrors() {
    ['err-fullname', 'err-username', 'err-email', 'err-password'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.textContent = ''; }
    });
    document.querySelectorAll('.user-add-input.error').forEach(el => el.classList.remove('error'));
  }

  function showFieldError(fieldId, errId, msg) {
    const inp = document.getElementById(fieldId);
    const err = document.getElementById(errId);
    if (inp) inp.classList.add('error');
    if (err) err.textContent = msg;
  }

  function resetUserPhotoPreview() {
    const wrap = document.getElementById('user-add-photo-wrap');
    const upload = document.getElementById('user-photo-upload');
    const preview = document.getElementById('user-photo-preview');
    const img = document.getElementById('user-photo-img');
    if (upload) upload.classList.remove('hidden');
    if (preview) preview.classList.add('hidden');
    if (img) img.src = '';
  }

  document.getElementById('btn-add-user')?.addEventListener('click', openAddUserModal);

  document.getElementById('btn-close-user')?.addEventListener('click', () => document.getElementById('user-modal').classList.add('hidden'));
  document.getElementById('user-modal-backdrop')?.addEventListener('click', () => document.getElementById('user-modal').classList.add('hidden'));

  document.getElementById('user-password-eye')?.addEventListener('click', () => {
    const inp = document.getElementById('user-password');
    const btn = document.getElementById('user-password-eye');
    if (inp.type === 'password') { inp.type = 'text'; btn.textContent = '🙈'; btn.title = 'Hide password'; }
    else { inp.type = 'password'; btn.textContent = '👁'; btn.title = 'Show password'; }
  });

  document.getElementById('user-reset-password-eye')?.addEventListener('click', () => {
    const inp = document.getElementById('user-reset-password');
    const btn = document.getElementById('user-reset-password-eye');
    if (inp.type === 'password') { inp.type = 'text'; btn.textContent = '🙈'; btn.title = 'Hide password'; }
    else { inp.type = 'password'; btn.textContent = '👁'; btn.title = 'Show password'; }
  });

  document.getElementById('user-reset-confirm-eye')?.addEventListener('click', () => {
    const inp = document.getElementById('user-reset-confirm');
    const btn = document.getElementById('user-reset-confirm-eye');
    if (inp.type === 'password') { inp.type = 'text'; btn.textContent = '🙈'; btn.title = 'Hide password'; }
    else { inp.type = 'password'; btn.textContent = '👁'; btn.title = 'Show password'; }
  });

  document.getElementById('user-gen-password')?.addEventListener('click', () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$';
    let pw = '';
    for (let i = 0; i < 10; i++) pw += chars[Math.floor(Math.random() * chars.length)];
    document.getElementById('user-password').value = pw;
    document.getElementById('user-password').type = 'text';
    setTimeout(() => { document.getElementById('user-password').type = 'password'; }, 2000);
    window.showSnackbar('Password generated. Copy it now.', 'success');
  });

  const photoUpload = document.getElementById('user-photo-upload');
  const photoInput = document.getElementById('user-photo-input');
  const photoPreview = document.getElementById('user-photo-preview');
  const photoImg = document.getElementById('user-photo-img');
  const photoRemove = document.getElementById('user-photo-remove');

  photoUpload?.addEventListener('click', () => photoInput?.click());
  photoUpload?.addEventListener('dragover', (e) => { e.preventDefault(); photoUpload?.classList.add('dragover'); });
  photoUpload?.addEventListener('dragleave', () => photoUpload?.classList.remove('dragover'));
  photoUpload?.addEventListener('drop', (e) => {
    e.preventDefault();
    photoUpload?.classList.remove('dragover');
    const f = e.dataTransfer?.files?.[0];
    if (f?.type.startsWith('image/')) handleUserPhoto(f);
  });
  photoInput?.addEventListener('change', (e) => {
    const f = e.target?.files?.[0];
    if (f) handleUserPhoto(f);
    e.target.value = '';
  });
  photoRemove?.addEventListener('click', (e) => { e.preventDefault(); resetUserPhotoPreview(); });

  function handleUserPhoto(file) {
    const r = new FileReader();
    r.onload = () => {
      photoImg.src = r.result;
      photoUpload?.classList.add('hidden');
      photoPreview?.classList.remove('hidden');
    };
    r.readAsDataURL(file);
  }

  document.getElementById('user-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearUserFormErrors();
    const fullname = document.getElementById('user-fullname').value?.trim();
    const usernameVal = document.getElementById('user-username').value?.trim();
    const password = document.getElementById('user-password').value;
    const id = document.getElementById('user-id').value;
    const isEdit = !!id;

    let valid = true;
    if (!fullname) { showFieldError('user-fullname', 'err-fullname', 'Full name is required'); valid = false; }
    if (!usernameVal) { showFieldError('user-username', 'err-username', 'Username is required'); valid = false; }
    if (!isEdit && (!password || password.length < 6)) {
      showFieldError('user-password', 'err-password', 'Password must be at least 6 characters');
      valid = false;
    }
    const emailVal = document.getElementById('user-email').value?.trim();
    if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      showFieldError('user-email', 'err-email', 'Invalid email format');
      valid = false;
    }
    if (!valid) return;

    const user = {
      id: id ? parseInt(id) : null,
      username: usernameVal,
      fullName: fullname,
      role: document.getElementById('user-role').value,
      password: isEdit ? (password || '') : password,
      isActive: document.getElementById('user-active').checked,
      companyId: window.currentUser?.companyId
    };
    const r = isEdit ? await window.ibms.updateUser(user) : await window.ibms.createUser(user);
    if (r.success) {
      document.getElementById('user-modal').classList.add('hidden');
      await loadAndRender();
      window.showSnackbar(isEdit ? 'User updated' : 'User created', 'success');
    } else {
      window.showSnackbar(r.error || 'Error', 'error');
    }
  });

  document.getElementById('btn-close-reset')?.addEventListener('click', () => document.getElementById('user-reset-modal').classList.add('hidden'));
  document.getElementById('user-reset-backdrop')?.addEventListener('click', () => document.getElementById('user-reset-modal').classList.add('hidden'));

  document.getElementById('user-reset-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('user-reset-id').value;
    const pw = document.getElementById('user-reset-password').value;
    const confirmPw = document.getElementById('user-reset-confirm').value;
    if (pw !== confirmPw) { window.showSnackbar('Passwords do not match', 'error'); return; }
    if (pw.length < 6) { window.showSnackbar('Password must be at least 6 characters', 'error'); return; }
    const u = _allUsers.find(x => x.id === parseInt(id, 10));
    if (!u) return;
    const r = await window.ibms.updateUser({ id: u.id, username: u.username, fullName: u.full_name || '', role: u.role, password: pw, isActive: !!u.is_active });
    if (r?.success) { document.getElementById('user-reset-modal').classList.add('hidden'); window.showSnackbar('Password reset', 'success'); }
    else { window.showSnackbar(r?.error || 'Failed', 'error'); }
  });
}
