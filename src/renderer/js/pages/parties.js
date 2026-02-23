/**
 * Party Master - Customers & Suppliers (SaaS-style)
 */

const INDIAN_STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Puducherry', 'Chandigarh'];

function isValidGSTIN(gstin) {
  if (!gstin || gstin.trim() === '') return true;
  const s = gstin.trim().toUpperCase().replace(/\s/g, '');
  if (s.length !== 15) return false;
  return /^\d{2}[A-Z0-9]{10}\d[Z][A-Z0-9]$/.test(s);
}

function escapeHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function truncate(str, len) {
  if (!str) return '';
  const s = String(str);
  return s.length <= len ? s : s.slice(0, len) + '…';
}

function getTypeBadgeClass(type) {
  return type === 'Customer' ? 'parties-type-customer' : 'parties-type-supplier';
}

function getTypeLabel(type) {
  return type === 'Vendor' ? 'Supplier' : (type || 'Customer');
}

async function renderParties() {
  const cid = window.currentUser?.companyId;
  const parties = await window.ibms.getParties(null, cid);
  const states = [...new Set(parties.map(p => p.state).filter(Boolean))].sort();

  return `
    <div class="parties-page">
      <div class="parties-header">
        <div>
          <h1 class="parties-title">Parties</h1>
          <p class="parties-subtitle">Manage customers and suppliers</p>
        </div>
        <div class="parties-header-actions">
          <button type="button" class="parties-btn-secondary" id="btn-filter-parties" title="Filter">Filter</button>
          <button type="button" class="parties-btn-secondary" id="btn-export-parties">Export</button>
          <button type="button" class="parties-btn-primary" id="btn-add-party">+ Add Party</button>
        </div>
      </div>

      <div class="parties-card">
        <div class="parties-filter-bar">
          <div class="parties-search-wrap">
            <span class="parties-search-icon">🔍</span>
            <input type="text" id="parties-search" class="parties-search-input" placeholder="Search parties by name or GSTIN">
          </div>
          <select id="parties-type-filter" class="parties-filter-select">
            <option value="">All Types</option>
            <option value="Customer">Customer</option>
            <option value="Vendor">Supplier</option>
          </select>
          <select id="parties-state-filter" class="parties-filter-select">
            <option value="">All States</option>
            ${states.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
          </select>
        </div>

        <div class="parties-table-wrap">
          <table class="parties-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>GSTIN</th>
                <th>State</th>
                <th>Phone</th>
                <th>Address</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="parties-tbody">
              ${parties.length === 0
                ? '<tr><td colspan="7" class="parties-empty-cell">No parties yet. Add your first customer or supplier.</td></tr>'
                : parties.map(p => `
                <tr class="parties-row" data-id="${p.id}">
                  <td><span class="parties-name" title="${escapeHtml(p.name)}">${escapeHtml(truncate(p.name, 35))}</span></td>
                  <td><span class="parties-type-badge ${getTypeBadgeClass(p.party_type)}">${escapeHtml(getTypeLabel(p.party_type))}</span></td>
                  <td><span class="parties-gstin">${p.gstin ? escapeHtml(p.gstin) : '-'}</span></td>
                  <td>${p.state ? escapeHtml(p.state) : '—'}</td>
                  <td>${p.phone ? escapeHtml(p.phone) : '—'}</td>
                  <td><span class="parties-address" title="${escapeHtml(p.address || '')}">${escapeHtml(truncate(p.address || '—', 30))}</span></td>
                  <td>
                    <div class="parties-actions">
                      <button type="button" class="parties-action-btn" data-id="${p.id}" data-action="view" title="View Ledger">👁</button>
                      <button type="button" class="parties-action-btn" data-id="${p.id}" data-action="edit" title="Edit">✎</button>
                      <button type="button" class="parties-action-btn parties-action-delete" data-id="${p.id}" data-action="delete" title="Delete">🗑</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div id="party-modal" class="modal form-modal hidden">
      <div class="modal-backdrop party-modal-backdrop"></div>
      <div class="modal-content form-modal-content">
        <div class="form-modal-header form-modal-header-with-close">
          <div>
            <h3 id="party-modal-title">Add Party</h3>
            <p class="form-modal-subtitle" id="party-form-subtitle">Create a customer or supplier profile</p>
          </div>
          <button type="button" class="form-modal-close" id="btn-close-party" title="Close">×</button>
        </div>
        <form id="party-form" class="party-form" style="display: flex; flex-direction: column; flex: 1; min-height: 0;">
          <input type="hidden" id="party-id">
          <div class="form-modal-body">
            <section class="form-modal-section">
              <h4 class="form-modal-section-title">Basic Information</h4>
              <div class="form-modal-row-2">
                <div class="form-modal-group">
                  <label>Name <span class="required">*</span></label>
                  <input type="text" id="party-name" placeholder="Enter party name" required>
                </div>
                <div class="form-modal-group">
                  <label>Type</label>
                  <select id="party-type">
                    <option value="Customer">Customer</option>
                    <option value="Vendor">Supplier</option>
                  </select>
                </div>
              </div>
            </section>
            <section class="form-modal-section">
              <h4 class="form-modal-section-title">Tax & Contact</h4>
              <div class="form-modal-group-full">
                <label>GSTIN</label>
                <input type="text" id="party-gstin" placeholder="15 characters (e.g. 22AAAAA0000A1Z5)" maxlength="15" style="text-transform: uppercase;">
                <span class="form-modal-helper" style="display: block; margin-top: 0.35rem;">15-character GST identification number</span>
              </div>
              <div class="form-modal-row-2">
                <div class="form-modal-group">
                  <label>Phone</label>
                  <input type="text" id="party-phone" placeholder="Phone number">
                </div>
                <div class="form-modal-group">
                  <label>Email</label>
                  <input type="email" id="party-email" placeholder="email@example.com">
                </div>
              </div>
            </section>
            <section class="form-modal-section">
              <h4 class="form-modal-section-title">Address</h4>
              <div class="form-modal-group-full">
                <label>Address</label>
                <textarea id="party-address" rows="3" placeholder="Street address, locality"></textarea>
              </div>
              <div class="form-modal-row-3">
                <div class="form-modal-group">
                  <label>City</label>
                  <input type="text" id="party-city" placeholder="City">
                </div>
                <div class="form-modal-group">
                  <label>State</label>
                  <select id="party-state">
                    <option value="">Select state</option>
                    ${INDIAN_STATES.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-modal-group">
                  <label>Pincode</label>
                  <input type="text" id="party-pincode" placeholder="Pincode">
                </div>
              </div>
            </section>
            <section class="form-modal-section" id="party-ob-row">
              <div class="form-modal-section-header">
                <h4 class="form-modal-section-title" style="margin: 0;">Opening Balance</h4>
                <span class="form-modal-helper-inline">Optional</span>
              </div>
              <div class="form-modal-row-2">
                <div class="form-modal-group">
                  <label>Opening Balance</label>
                  <input type="number" id="party-ob" value="0" step="0.01" placeholder="0.00">
                </div>
                <div class="form-modal-group">
                  <label>Balance Type</label>
                  <select id="party-ob-type">
                    <option value="">None</option>
                    <option value="Debit">Debit</option>
                    <option value="Credit">Credit</option>
                  </select>
                </div>
              </div>
            </section>
          </div>
          <div class="form-modal-footer form-modal-footer-centered">
            <button type="submit" class="form-modal-btn-primary" id="party-submit-btn">Save Party</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function initPartiesEvents() {
  let _allParties = [];

  async function loadParties() {
    _allParties = await window.ibms.getParties(null, window.currentUser?.companyId);
  }

  function clearFiltersAndApply() {
    const typeFilter = document.getElementById('parties-type-filter');
    const stateFilter = document.getElementById('parties-state-filter');
    const search = document.getElementById('parties-search');
    if (typeFilter) typeFilter.value = '';
    if (stateFilter) stateFilter.value = '';
    if (search) search.value = '';
    applyFilters();
  }

  async function loadAndRender() {
    _allParties = await window.ibms.getParties(null, window.currentUser?.companyId);
    const content = await renderParties();
    const page = document.getElementById('page-content');
    if (page) page.innerHTML = content;
    initPartiesEvents();
  }

  function applyFilters() {
    const search = (document.getElementById('parties-search')?.value || '').trim().toLowerCase();
    const typeFilter = document.getElementById('parties-type-filter')?.value || '';
    const stateFilter = document.getElementById('parties-state-filter')?.value || '';

    const filtered = _allParties.filter(p => {
      const matchSearch = !search ||
        (p.name || '').toLowerCase().includes(search) ||
        (p.gstin || '').toLowerCase().includes(search);
      const matchType = !typeFilter || p.party_type === typeFilter;
      const matchState = !stateFilter || (p.state || '') === stateFilter;
      return matchSearch && matchType && matchState;
    });

    const tbody = document.getElementById('parties-tbody');
    if (!tbody) return;

    const emptyMsg = _allParties.length === 0
      ? 'No parties yet. Add your first customer or supplier.'
      : 'No matching parties. Try adjusting your search or filters.';
    tbody.innerHTML = filtered.length === 0
      ? `<tr><td colspan="7" class="parties-empty-cell">${emptyMsg}</td></tr>`
      : filtered.map(p => `
      <tr class="parties-row" data-id="${p.id}">
        <td><span class="parties-name" title="${escapeHtml(p.name)}">${escapeHtml(truncate(p.name, 35))}</span></td>
        <td><span class="parties-type-badge ${getTypeBadgeClass(p.party_type)}">${escapeHtml(getTypeLabel(p.party_type))}</span></td>
        <td><span class="parties-gstin">${p.gstin ? escapeHtml(p.gstin) : '-'}</span></td>
        <td>${p.state ? escapeHtml(p.state) : '—'}</td>
        <td>${p.phone ? escapeHtml(p.phone) : '—'}</td>
        <td><span class="parties-address" title="${escapeHtml(p.address || '')}">${escapeHtml(truncate(p.address || '—', 30))}</span></td>
        <td>
          <div class="parties-actions">
            <button type="button" class="parties-action-btn" data-id="${p.id}" data-action="view" title="View Ledger">👁</button>
            <button type="button" class="parties-action-btn" data-id="${p.id}" data-action="edit" title="Edit">✎</button>
            <button type="button" class="parties-action-btn parties-action-delete" data-id="${p.id}" data-action="delete" title="Delete">🗑</button>
          </div>
        </td>
      </tr>
    `).join('');

    if (filtered.length > 0) attachRowEvents();
  }

  function attachRowEvents() {
    document.querySelectorAll('.parties-action-btn[data-action="view"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = btn.dataset.id;
        window._searchOpenLedgerPartyId = parseInt(id);
        navigateTo('ledger');
      });
    });

    document.querySelectorAll('.parties-action-btn[data-action="edit"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(btn.dataset.id);
        const p = _allParties.find(x => x.id === id);
        if (!p) return;
        openEditPartyModal(p);
      });
    });

    document.querySelectorAll('.parties-action-btn[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = parseInt(btn.dataset.id, 10);
        const p = _allParties.find(x => x.id === id);
        if (!p) return;
        const confirmed = await window.showDeleteConfirm({
          title: 'Delete Party',
          message: `Are you sure you want to delete "${p.name}"? This action cannot be undone.`
        });
        if (!confirmed) return;
        try {
          const r = await window.ibms.deactivateParty(id, window.currentUser?.companyId);
          if (r?.success) {
            await loadAndRender();
            window.showSnackbar('Party deleted', 'success');
          } else {
            window.showSnackbar(r?.error || 'Delete failed', 'error');
          }
        } catch (err) {
          window.showSnackbar(err?.message || 'Delete failed', 'error');
        }
      });
    });
  }

  function openAddPartyModal() {
    document.getElementById('party-modal-title').textContent = 'Add Party';
    document.getElementById('party-form-subtitle').textContent = 'Create a customer or supplier profile';
    document.getElementById('party-submit-btn').textContent = 'Save Party';
    document.getElementById('party-form').reset();
    document.getElementById('party-id').value = '';
    document.getElementById('party-ob').value = '0';
    document.getElementById('party-ob-type').value = '';
    document.getElementById('party-ob-row').style.display = '';
    document.getElementById('party-modal').classList.remove('hidden');
  }

  function openEditPartyModal(p) {
    document.getElementById('party-modal-title').textContent = 'Edit Party';
    document.getElementById('party-form-subtitle').textContent = 'Update customer or supplier profile';
    document.getElementById('party-submit-btn').textContent = 'Save';
    document.getElementById('party-id').value = p.id;
    document.getElementById('party-name').value = p.name || '';
    document.getElementById('party-type').value = p.party_type || 'Customer';
    document.getElementById('party-gstin').value = p.gstin || '';
    document.getElementById('party-address').value = p.address || '';
    document.getElementById('party-city').value = p.city || '';
    const stateSel = document.getElementById('party-state');
    const curState = (p.state || '').trim();
    if (curState && !INDIAN_STATES.includes(curState)) {
      const opt = document.createElement('option');
      opt.value = curState;
      opt.textContent = curState;
      stateSel.insertBefore(opt, stateSel.options[1] || null);
    }
    stateSel.value = curState || '';
    document.getElementById('party-pincode').value = p.pincode || '';
    document.getElementById('party-phone').value = p.phone || '';
    document.getElementById('party-email').value = p.email || '';
    document.getElementById('party-ob-row').style.display = 'none';
    document.getElementById('party-modal').classList.remove('hidden');
  }

  document.getElementById('btn-add-party')?.addEventListener('click', () => {
    document.getElementById('party-ob-row').style.display = 'grid';
    openAddPartyModal();
  });

  if (window.openAddPartyModalOnLoad) {
    window.openAddPartyModalOnLoad = false;
    document.getElementById('party-ob-row').style.display = 'grid';
    openAddPartyModal();
  }

  document.getElementById('btn-close-party')?.addEventListener('click', () => {
    document.getElementById('party-modal').classList.add('hidden');
  });

  document.querySelector('.party-modal-backdrop')?.addEventListener('click', () => {
    document.getElementById('party-modal').classList.add('hidden');
  });

  document.getElementById('party-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nameVal = document.getElementById('party-name').value?.trim();
    if (!nameVal) { window.showSnackbar('Please enter Party Name', 'error'); return; }
    const gstinVal = document.getElementById('party-gstin').value?.trim();
    if (gstinVal && !isValidGSTIN(gstinVal)) {
      window.showSnackbar('Invalid GSTIN. Must be 15 characters (e.g. 22AAAAA0000A1Z5)', 'error');
      return;
    }
    const id = document.getElementById('party-id').value;
    const isEdit = !!id;
    const obType = document.getElementById('party-ob-type').value;
    const obValue = parseFloat(document.getElementById('party-ob').value) || 0;

    const party = {
      companyId: window.currentUser?.companyId,
      name: nameVal,
      partyType: document.getElementById('party-type').value,
      gstin: gstinVal ? gstinVal.toUpperCase().replace(/\s/g, '') : '',
      address: document.getElementById('party-address').value?.trim() || '',
      city: document.getElementById('party-city').value?.trim() || '',
      state: document.getElementById('party-state').value?.trim() || '',
      pincode: document.getElementById('party-pincode').value?.trim() || '',
      phone: document.getElementById('party-phone').value?.trim() || '',
      email: document.getElementById('party-email').value?.trim() || '',
      openingBalance: isEdit ? 0 : (obType ? obValue : 0),
      balanceType: obType || 'Debit'
    };

    if (isEdit) {
      party.companyId = window.currentUser?.companyId;
      const r = await window.ibms.updateParty(parseInt(id), party);
      if (r.success) {
        document.getElementById('party-modal').classList.add('hidden');
        await loadAndRender();
        window.showSnackbar('Party updated', 'success');
      } else {
        window.showSnackbar(r.error || 'Error', 'error');
      }
    } else {
      const r = await window.ibms.createParty(party);
      if (r.success) {
        document.getElementById('party-modal').classList.add('hidden');
        await loadAndRender();
        window.showSnackbar('Party created', 'success');
      } else {
        window.showSnackbar(r.error || 'Error', 'error');
      }
    }
  });

  document.getElementById('parties-search')?.addEventListener('input', () => applyFilters());
  document.getElementById('parties-type-filter')?.addEventListener('change', () => applyFilters());
  document.getElementById('parties-state-filter')?.addEventListener('change', () => applyFilters());

  window._partiesClearFilters = clearFiltersAndApply;

  loadParties().then(() => applyFilters());

  document.getElementById('btn-export-parties')?.addEventListener('click', async () => {
    const filePath = await window.ibms.showSaveExcelDialog('parties_export.xlsx');
    if (!filePath) return;
    const exportData = _allParties.map(p => ({
      Name: p.name,
      Type: getTypeLabel(p.party_type),
      GSTIN: p.gstin || '',
      State: p.state || '',
      Phone: p.phone || '',
      Address: p.address || '',
      City: p.city || '',
      Pincode: p.pincode || '',
      Email: p.email || ''
    }));
    const r = await window.ibms.exportExcelToFile(exportData, filePath);
    if (r?.success) window.showSnackbar('Exported to ' + filePath, 'success');
    else window.showSnackbar(r?.error || 'Export failed', 'error');
  });

  attachRowEvents();
}
