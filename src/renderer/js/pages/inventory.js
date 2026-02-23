/**
 * Inventory Module - Brands, Categories, Items (SaaS-style)
 */

const LOW_STOCK_THRESHOLD = 5;

function getItemsPerPage() {
  return window.innerWidth >= 1600 ? 20 : window.innerWidth >= 1200 ? 15 : 10;
}

let itemSortOrder = 'code_num_asc';
let _inventoryItems = [];
let _filteredItems = [];
let _currentPage = 1;

function sortItems(items, order) {
  const arr = [...items];
  if (order === 'name_asc') return arr.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  if (order === 'name_desc') return arr.sort((a, b) => (b.name || '').localeCompare(a.name || ''));
  if (order === 'stock_asc') return arr.sort((a, b) => (a.current_stock ?? 0) - (b.current_stock ?? 0));
  if (order === 'stock_desc') return arr.sort((a, b) => (b.current_stock ?? 0) - (a.current_stock ?? 0));
  if (order === 'code_num_asc') return arr.sort((a, b) => {
    const na = /^\d+$/.test(a.item_code || '') ? parseInt(a.item_code, 10) : 999999999;
    const nb = /^\d+$/.test(b.item_code || '') ? parseInt(b.item_code, 10) : 999999999;
    if (na !== nb) return na - nb;
    return (a.item_code || '').localeCompare(b.item_code || '');
  });
  if (order === 'code_num_desc') return arr.sort((a, b) => {
    const na = /^\d+$/.test(a.item_code || '') ? parseInt(a.item_code, 10) : -1;
    const nb = /^\d+$/.test(b.item_code || '') ? parseInt(b.item_code, 10) : -1;
    if (na !== nb) return nb - na;
    return (b.item_code || '').localeCompare(a.item_code || '');
  });
  return arr;
}

function getStockClass(stock) {
  const s = parseFloat(stock) || 0;
  if (s === 0) return 'inv-stock-zero';
  if (s <= LOW_STOCK_THRESHOLD) return 'inv-stock-low';
  return 'inv-stock-ok';
}

function escapeHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function updateItemSaveButtonState() {
  const code = (document.getElementById('item-code')?.value || '').trim();
  const name = (document.getElementById('item-name')?.value || '').trim();
  const brand = document.getElementById('item-brand')?.value || '';
  const gst = parseFloat(document.getElementById('item-gst')?.value);
  const selling = parseFloat(document.getElementById('item-selling')?.value);
  const valid = code && name && brand && !isNaN(gst) && gst >= 0 && gst <= 100 && !isNaN(selling);
  const btn = document.getElementById('btn-save-item');
  if (btn) btn.disabled = !valid;
}

function openEditItemModal(item) {
  document.getElementById('item-modal-title').textContent = 'Edit Item';
  document.getElementById('item-form').reset();
  document.getElementById('item-id').value = item.id;
  document.getElementById('item-code').value = item.item_code || '';
  document.getElementById('item-code').readOnly = false;
  document.getElementById('item-code').removeAttribute('readonly');
  document.getElementById('item-barcode').value = item.barcode || '';
  document.getElementById('item-name').value = item.name || '';
  document.getElementById('item-brand').value = item.brand_id || '';
  document.getElementById('item-category').value = item.category_id || '';
  document.getElementById('item-hsn').value = item.hsn_code || '9983';
  document.getElementById('item-gst').value = item.gst_rate ?? 0;
  document.getElementById('item-unit').value = item.unit || 'pcs';
  document.getElementById('item-purchase').value = item.purchase_price ?? 0;
  document.getElementById('item-selling').value = item.selling_price ?? 0;
  document.getElementById('item-stock').value = item.current_stock ?? 0;
  document.getElementById('item-modal').classList.remove('hidden');
  setTimeout(() => {
    document.getElementById('item-name')?.focus();
    updateItemSaveButtonState();
  }, 50);
}

async function renderInventory() {
  const cid = window.currentUser?.companyId || 1;
  const brands = await window.ibms.getBrands(cid);
  const categories = await window.ibms.getCategories(cid);
  const items = await window.ibms.getItems(null, cid);
  _inventoryItems = items || [];
  _filteredItems = sortItems(_inventoryItems, itemSortOrder);
  _currentPage = 1;

  return `
    <div class="inv-page">
      <div class="inv-header">
        <div>
          <h1 class="inv-title">Inventory</h1>
          <p class="inv-subtitle">Manage brands, categories & items</p>
        </div>
        <div class="inv-header-actions">
          <div class="inv-fab-wrap" id="inv-fab-wrap">
            <button type="button" class="inv-fab" id="inv-fab" aria-label="Add"><span class="inv-fab-icon">+</span></button>
            <div class="inv-fab-menu hidden" id="inv-fab-menu">
              <button type="button" class="inv-fab-menu-item" data-action="item"><span class="inv-fab-menu-icon">📦</span><span>Add Item</span></button>
              <button type="button" class="inv-fab-menu-item" data-action="brand"><span class="inv-fab-menu-icon">🏷</span><span>Add Brand</span></button>
              <button type="button" class="inv-fab-menu-item" data-action="category"><span class="inv-fab-menu-icon">🗂</span><span>Add Category</span></button>
            </div>
          </div>
          <button type="button" class="inv-btn-secondary" id="btn-import-items">Import Items</button>
        </div>
      </div>

      <div class="inv-fab-backdrop hidden" id="inv-fab-backdrop"></div>

      <div class="inv-items-card" id="inv-items-card">
        <div class="inv-items-toolbar">
          <div class="inv-search-wrap">
            <span class="inv-search-icon">🔍</span>
            <input type="text" id="inv-search" class="inv-search-input" placeholder="Search by name, code, or barcode">
          </div>
          <select id="inv-filter-brand" class="inv-select inv-filter-select" title="Brand">
            <option value="">All brands</option>
            ${brands.map(b => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}
          </select>
          <select id="inv-filter-category" class="inv-select inv-filter-select" title="Category">
            <option value="">All categories</option>
            ${categories.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
          </select>
          <select id="inv-filter-stock" class="inv-select inv-filter-select" title="Stock status">
            <option value="">All</option>
            <option value="in_stock">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </select>
          <select id="item-sort-order" class="inv-select inv-filter-select" title="Sort">
            <option value="code_num_asc" ${itemSortOrder === 'code_num_asc' ? 'selected' : ''}>Item Code</option>
            <option value="code_num_desc" ${itemSortOrder === 'code_num_desc' ? 'selected' : ''}>Item Code (desc)</option>
            <option value="name_asc" ${itemSortOrder === 'name_asc' ? 'selected' : ''}>Name (A–Z)</option>
            <option value="name_desc" ${itemSortOrder === 'name_desc' ? 'selected' : ''}>Name (Z–A)</option>
            <option value="stock_asc" ${itemSortOrder === 'stock_asc' ? 'selected' : ''}>Stock (low first)</option>
            <option value="stock_desc" ${itemSortOrder === 'stock_desc' ? 'selected' : ''}>Stock (high first)</option>
          </select>
          <button type="button" class="inv-btn-secondary inv-btn-filter" id="btn-filter-items" title="Apply filters">Filter</button>
          <button type="button" class="inv-btn-secondary inv-btn-export" id="btn-export-items" title="Export">Export</button>
        </div>
        <div class="inv-table-wrap">
          <table class="inv-table">
            <thead>
              <tr>
                <th>Item Code</th>
                <th>Item Name</th>
                <th>Brand</th>
                <th>Category</th>
                <th>HSN</th>
                <th class="inv-th-num">GST %</th>
                <th class="inv-th-num">Price</th>
                <th class="inv-th-num">Stock</th>
                <th>Unit</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="items-tbody">
              ${renderItemsRows(_filteredItems, 1)}
            </tbody>
          </table>
        </div>
        <div class="inv-empty" id="inv-empty-state" style="display: ${_filteredItems.length ? 'none' : 'flex'}">
          <div class="inv-empty-icon">📦</div>
          <p>No items yet</p>
          <p class="inv-empty-hint">Add your first item to get started</p>
        </div>
        <div class="inv-footer billing-list-pagination" id="inv-footer" style="display: ${_filteredItems.length ? 'flex' : 'none'}">
          <span class="billing-list-pagination-info" id="inv-items-count">Showing 1–${Math.min(getItemsPerPage(), _filteredItems.length)} of ${_filteredItems.length} items</span>
          <div class="inv-pagination" id="inv-pagination">${Math.ceil(_filteredItems.length / getItemsPerPage()) > 1 ? `
            <div class="billing-list-pagination-right">
              <span class="billing-list-pagination-pages">Page 1 of ${Math.max(1, Math.ceil(_filteredItems.length / getItemsPerPage()))}</span>
              <div class="billing-list-pagination-controls">
                <button type="button" class="billing-list-pagination-btn inv-prev" aria-label="Previous page" disabled>←</button>
                <button type="button" class="billing-list-pagination-btn inv-next" aria-label="Next page" ${_filteredItems.length <= getItemsPerPage() ? 'disabled' : ''}>→</button>
              </div>
            </div>
          ` : ''}</div>
        </div>
      </div>
    </div>

    <div id="inv-brand-modal" class="inv-small-modal hidden">
      <div class="inv-small-modal-backdrop" id="inv-brand-modal-backdrop"></div>
      <div class="inv-small-modal-content">
        <div class="inv-small-modal-header">
          <h3>Create New Brand</h3>
          <button type="button" class="inv-small-modal-close" id="btn-close-brand-modal" aria-label="Close">×</button>
        </div>
        <div class="inv-small-modal-body">
          <label class="inv-small-modal-label">Brand Name</label>
          <input type="text" id="inv-brand-name" class="inv-small-modal-input" placeholder="Enter brand name" autocomplete="off">
        </div>
        <div class="inv-small-modal-footer">
          <button type="button" class="inv-small-modal-cancel" id="btn-cancel-brand">Cancel</button>
          <button type="button" class="inv-small-modal-save" id="btn-save-brand-modal">Save</button>
        </div>
      </div>
    </div>

    <div id="inv-category-modal" class="inv-small-modal hidden">
      <div class="inv-small-modal-backdrop" id="inv-category-modal-backdrop"></div>
      <div class="inv-small-modal-content">
        <div class="inv-small-modal-header">
          <h3>Create New Category</h3>
          <button type="button" class="inv-small-modal-close" id="btn-close-category-modal" aria-label="Close">×</button>
        </div>
        <div class="inv-small-modal-body">
          <label class="inv-small-modal-label">Category Name</label>
          <input type="text" id="inv-category-name" class="inv-small-modal-input" placeholder="Enter category name" autocomplete="off">
        </div>
        <div class="inv-small-modal-footer">
          <button type="button" class="inv-small-modal-cancel" id="btn-cancel-category">Cancel</button>
          <button type="button" class="inv-small-modal-save" id="btn-save-category-modal">Save</button>
        </div>
      </div>
    </div>

    <div id="item-modal" class="modal item-form-modal inv-item-drawer hidden">
      <div class="modal-backdrop item-modal-backdrop" id="item-modal-backdrop"></div>
      <div class="modal-content item-form-modal-content" tabindex="-1">
        <div class="item-form-header">
          <div>
            <h3 id="item-modal-title">Add Item</h3>
            <p class="item-form-subtitle">Enter item details to add it to inventory</p>
          </div>
          <button type="button" class="item-form-close" id="btn-close-item" title="Close">×</button>
        </div>
        <form id="item-form" novalidate class="item-form">
          <input type="hidden" id="item-id">
          <div class="item-form-body">
            <div class="item-form-section">
              <span class="item-form-section-title">Basic Details</span>
              <div class="item-form-row item-form-row-2">
                <div class="item-form-group">
                  <label>Item Code <span class="required">*</span></label>
                  <input type="text" id="item-code" autocomplete="off" placeholder="Auto-generated" readonly>
                </div>
                <div class="item-form-group">
                  <label>Barcode</label>
                  <input type="text" id="item-barcode" placeholder="Optional">
                </div>
              </div>
              <div class="item-form-group item-form-group-full">
                <label>Item Name <span class="required">*</span></label>
                <input type="text" id="item-name" required placeholder="Enter item name">
              </div>
            </div>

            <div class="item-form-section">
              <span class="item-form-section-title">Classification</span>
              <div class="item-form-row item-form-row-2">
                <div class="item-form-group">
                  <label>Brand <span class="required">*</span></label>
                  <div class="item-form-select-wrap">
                    <select id="item-brand" required><option value="">Select Brand</option>${brands.map(b => `<option value="${b.id}">${b.name}</option>`).join('')}</select>
                    <button type="button" class="item-form-add-inline" id="btn-add-brand-inline" title="Add new brand">➕ Add Brand</button>
                  </div>
                  <div class="item-form-inline-add hidden" id="inline-add-brand">
                    <input type="text" id="inline-brand-name" placeholder="Brand name">
                    <button type="button" class="item-form-inline-btn" id="btn-confirm-add-brand">Add</button>
                    <button type="button" class="item-form-inline-cancel" id="btn-cancel-add-brand">Cancel</button>
                  </div>
                </div>
                <div class="item-form-group">
                  <label>Category</label>
                  <div class="item-form-select-wrap">
                    <select id="item-category"><option value="">Select Category</option>${categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
                    <button type="button" class="item-form-add-inline" id="btn-add-category-inline" title="Add new category">➕ Add Category</button>
                  </div>
                  <div class="item-form-inline-add hidden" id="inline-add-category">
                    <input type="text" id="inline-category-name" placeholder="Category name">
                    <button type="button" class="item-form-inline-btn" id="btn-confirm-add-category">Add</button>
                    <button type="button" class="item-form-inline-cancel" id="btn-cancel-add-category">Cancel</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="item-form-section">
              <span class="item-form-section-title">Tax & Unit</span>
              <div class="item-form-row item-form-row-3">
                <div class="item-form-group">
                  <label>HSN Code</label>
                  <input type="text" id="item-hsn" value="9983" placeholder="e.g. 9983">
                </div>
                <div class="item-form-group">
                  <label>GST % <span class="required">*</span></label>
                  <input type="number" id="item-gst" required min="0" max="100" step="0.01" placeholder="0">
                </div>
                <div class="item-form-group">
                  <label>Unit</label>
                  <select id="item-unit"><option value="pcs">pcs</option><option value="kg">kg</option><option value="ltr">ltr</option><option value="mtr">mtr</option><option value="box">box</option></select>
                </div>
              </div>
            </div>

            <div class="item-form-section">
              <span class="item-form-section-title">Pricing & Stock</span>
              <div class="item-form-row item-form-row-3">
                <div class="item-form-group">
                  <label>Purchase Price</label>
                  <input type="number" id="item-purchase" value="0" step="0.01" placeholder="0.00">
                </div>
                <div class="item-form-group">
                  <label>Selling Price <span class="required">*</span></label>
                  <input type="number" id="item-selling" value="0" step="0.01" required placeholder="0.00">
                </div>
                <div class="item-form-group">
                  <label>Opening Stock</label>
                  <input type="number" id="item-stock" value="0" step="0.01" placeholder="0">
                  <span class="item-form-helper">Initial quantity available in inventory</span>
                </div>
              </div>
            </div>
          </div>
          <div class="item-form-footer">
            <button type="submit" class="item-form-btn-primary" id="btn-save-item" disabled>Save Item</button>
          </div>
        </form>
      </div>
    </div>

    <div id="inv-stock-modal" class="modal hidden">
      <div class="modal-backdrop" id="inv-stock-modal-backdrop"></div>
      <div class="modal-content inv-stock-modal-content">
        <h3>Adjust Stock</h3>
        <p class="inv-stock-item-name" id="inv-stock-item-name"></p>
        <div class="form-group">
          <label>New Stock Quantity</label>
          <input type="number" id="inv-stock-value" min="0" step="0.01" value="0">
        </div>
        <div class="form-modal-footer">
          <button type="button" class="form-modal-btn-ghost" id="btn-close-stock">Cancel</button>
          <button type="button" class="form-modal-btn-primary" id="btn-save-stock">Save</button>
        </div>
      </div>
    </div>
  `;
}

function renderItemsRows(items, pageNum = 1) {
  const start = (pageNum - 1) * getItemsPerPage();
  const pageItems = items.slice(start, start + getItemsPerPage());
  return pageItems.map(i => {
    const stock = parseFloat(i.current_stock) || 0;
    const stockClass = getStockClass(stock);
    return `
      <tr class="inv-row" data-id="${i.id}">
        <td class="inv-item-code-cell">${escapeHtml(i.item_code || '')}${i.barcode ? ' · ' + escapeHtml(i.barcode) : ''}</td>
        <td class="inv-item-name-cell">${escapeHtml(i.name || '')}</td>
        <td>${escapeHtml(i.brand_name || '-')}</td>
        <td>${escapeHtml(i.category_name || '-')}</td>
        <td>${escapeHtml(i.hsn_code || '-')}</td>
        <td class="inv-num">${i.gst_rate ?? '-'}%</td>
        <td class="inv-num">₹ ${(i.selling_price ?? 0).toFixed(2)}</td>
        <td class="inv-num"><span class="inv-stock ${stockClass}">${stock}</span></td>
        <td>${escapeHtml(i.unit || 'pcs')}</td>
        <td>
          <div class="inv-actions-cell">
            <button type="button" class="inv-action-icon inv-view" data-id="${i.id}" title="View">👁</button>
            <button type="button" class="inv-action-icon inv-edit" data-id="${i.id}" title="Edit">✏</button>
            <button type="button" class="inv-action-icon inv-delete-btn" data-id="${i.id}" title="Delete">🗑</button>
            <button type="button" class="inv-menu-btn" data-id="${i.id}" title="More">⋮</button>
            <div class="inv-dropdown hidden" id="inv-menu-${i.id}">
              <button type="button" class="inv-dropdown-item inv-adjust" data-id="${i.id}">Adjust Stock</button>
              <button type="button" class="inv-dropdown-item inv-delete" data-id="${i.id}">Delete</button>
            </div>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function initInventoryEvents() {
  function applyFiltersAndRender() {
    const search = (document.getElementById('inv-search')?.value || '').trim().toLowerCase();
    const brandId = (document.getElementById('inv-filter-brand')?.value || '').trim();
    const categoryId = (document.getElementById('inv-filter-category')?.value || '').trim();
    const stockStatus = (document.getElementById('inv-filter-stock')?.value || '').trim();
    _filteredItems = _inventoryItems.filter(i => {
      if (search && !(i.name || '').toLowerCase().includes(search) && !(i.item_code || '').toLowerCase().includes(search) && !(i.barcode || '').toLowerCase().includes(search)) return false;
      if (brandId && String(i.brand_id) !== brandId) return false;
      if (categoryId && String(i.category_id) !== categoryId) return false;
      const stock = parseFloat(i.current_stock) || 0;
      if (stockStatus === 'in_stock' && stock <= LOW_STOCK_THRESHOLD) return false;
      if (stockStatus === 'low' && (stock === 0 || stock > LOW_STOCK_THRESHOLD)) return false;
      if (stockStatus === 'out' && stock !== 0) return false;
      return true;
    });
    _filteredItems = sortItems(_filteredItems, itemSortOrder);
    _currentPage = 1;
    renderTable();
  }

  function renderTable() {
    const tbody = document.getElementById('items-tbody');
    if (!tbody) return;
    const totalPages = Math.max(1, Math.ceil(_filteredItems.length / getItemsPerPage()));
    const start = (_currentPage - 1) * getItemsPerPage();
    const pageItems = _filteredItems.slice(start, start + getItemsPerPage());
    tbody.innerHTML = pageItems.map(i => {
      const stock = parseFloat(i.current_stock) || 0;
      const stockClass = getStockClass(stock);
      return `
        <tr class="inv-row" data-id="${i.id}">
          <td class="inv-item-code-cell">${escapeHtml(i.item_code || '')}${i.barcode ? ' · ' + escapeHtml(i.barcode) : ''}</td>
          <td class="inv-item-name-cell">${escapeHtml(i.name || '')}</td>
          <td>${escapeHtml(i.brand_name || '-')}</td>
          <td>${escapeHtml(i.category_name || '-')}</td>
          <td>${escapeHtml(i.hsn_code || '-')}</td>
          <td class="inv-num">${i.gst_rate ?? '-'}%</td>
          <td class="inv-num">₹ ${(i.selling_price ?? 0).toFixed(2)}</td>
          <td class="inv-num"><span class="inv-stock ${stockClass}">${stock}</span></td>
          <td>${escapeHtml(i.unit || 'pcs')}</td>
          <td>
            <div class="inv-actions-cell">
              <button type="button" class="inv-action-icon inv-view" data-id="${i.id}" title="View">👁</button>
              <button type="button" class="inv-action-icon inv-edit" data-id="${i.id}" title="Edit">✏</button>
              <button type="button" class="inv-action-icon inv-delete-btn" data-id="${i.id}" title="Delete">🗑</button>
              <button type="button" class="inv-menu-btn" data-id="${i.id}" title="More">⋮</button>
              <div class="inv-dropdown hidden" id="inv-menu-${i.id}">
                <button type="button" class="inv-dropdown-item inv-adjust" data-id="${i.id}">Adjust Stock</button>
                <button type="button" class="inv-dropdown-item inv-delete" data-id="${i.id}">Delete</button>
              </div>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const emptyEl = document.getElementById('inv-empty-state');
    const footerEl = document.getElementById('inv-footer');
    const countEl = document.getElementById('inv-items-count');
    const paginationEl = document.getElementById('inv-pagination');
    if (emptyEl) emptyEl.style.display = _filteredItems.length ? 'none' : 'flex';
    if (footerEl) footerEl.style.display = _filteredItems.length ? 'flex' : 'none';
    const end = Math.min(start + getItemsPerPage(), _filteredItems.length);
    if (countEl) countEl.textContent = `Showing ${start + 1}–${end} of ${_filteredItems.length} items`;
    if (paginationEl) {
      if (totalPages <= 1) {
        paginationEl.innerHTML = '';
      } else {
        paginationEl.innerHTML = `
          <div class="billing-list-pagination-right">
            <span class="billing-list-pagination-pages">Page ${_currentPage} of ${totalPages}</span>
            <div class="billing-list-pagination-controls">
              <button type="button" class="billing-list-pagination-btn inv-prev" aria-label="Previous page" ${_currentPage <= 1 ? 'disabled' : ''}>←</button>
              <button type="button" class="billing-list-pagination-btn inv-next" aria-label="Next page" ${_currentPage >= totalPages ? 'disabled' : ''}>→</button>
            </div>
          </div>
        `;
        paginationEl.querySelector('.inv-prev')?.addEventListener('click', () => { _currentPage--; renderTable(); attachRowEvents(); });
        paginationEl.querySelector('.inv-next')?.addEventListener('click', () => { _currentPage++; renderTable(); attachRowEvents(); });
      }
    }
    attachRowEvents();
  }

  window._inventoryPaginationPrev = function() {
    if (_currentPage <= 1) return;
    _currentPage--;
    renderTable();
    attachRowEvents();
  };
  window._inventoryPaginationNext = function() {
    const totalPages = Math.max(1, Math.ceil(_filteredItems.length / getItemsPerPage()));
    if (_currentPage >= totalPages) return;
    _currentPage++;
    renderTable();
    attachRowEvents();
  };

  function attachRowEvents() {
    document.querySelectorAll('.inv-menu-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        document.querySelectorAll('.inv-dropdown').forEach(d => d.classList.add('hidden'));
        const menu = document.getElementById(`inv-menu-${id}`);
        if (menu) {
          const rect = btn.getBoundingClientRect();
          menu.style.position = 'fixed';
          menu.style.top = (rect.bottom + 4) + 'px';
          menu.style.left = Math.max(8, rect.right - 140) + 'px';
          menu.classList.toggle('hidden');
        }
      });
    });
    document.addEventListener('click', () => document.querySelectorAll('.inv-dropdown').forEach(d => d.classList.add('hidden')));

    document.querySelectorAll('.inv-view, .inv-edit').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.inv-dropdown').forEach(d => d.classList.add('hidden'));
        const id = parseInt(btn.dataset.id);
        const item = _inventoryItems.find(i => i.id === id);
        if (item) openEditItemModal(item);
      });
    });

    document.querySelectorAll('.inv-delete-btn, .inv-delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        document.querySelectorAll('.inv-dropdown').forEach(d => d.classList.add('hidden'));
        const id = parseInt(btn.dataset.id);
        const item = _inventoryItems.find(i => i.id === id);
        if (!item) return;
        const confirmed = await window.showDeleteConfirm({
          title: 'Delete Item',
          message: `Are you sure you want to delete "${item.name || 'this item'}"? This cannot be undone.`
        });
        if (!confirmed) return;
        try {
          const r = await window.ibms.deleteItem(id, window.currentUser?.companyId);
          if (r?.success) {
            navigateTo('inventory');
            window.showSnackbar('Item deleted', 'success');
          } else {
            window.showSnackbar(r?.error || 'Delete failed', 'error');
          }
        } catch (err) {
          window.showSnackbar(err?.message || 'Delete failed', 'error');
        }
      });
    });

    document.querySelectorAll('.inv-adjust').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.inv-dropdown').forEach(d => d.classList.add('hidden'));
        const id = parseInt(btn.dataset.id);
        const item = _inventoryItems.find(i => i.id === id);
        if (!item) return;
        document.getElementById('inv-stock-item-name').textContent = item.name || '';
        document.getElementById('inv-stock-value').value = item.current_stock ?? 0;
        document.getElementById('inv-stock-modal').classList.remove('hidden');
        window._invAdjustItemId = id;
      });
    });
  }

  function closeFabMenu() {
    document.getElementById('inv-fab-menu')?.classList.add('hidden');
    document.getElementById('inv-fab-backdrop')?.classList.add('hidden');
  }
  function openFabMenu() {
    document.getElementById('inv-fab-menu')?.classList.remove('hidden');
    document.getElementById('inv-fab-backdrop')?.classList.remove('hidden');
  }
  document.getElementById('inv-fab')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = document.getElementById('inv-fab-menu');
    if (menu?.classList.contains('hidden')) openFabMenu();
    else closeFabMenu();
  });
  document.getElementById('inv-fab-backdrop')?.addEventListener('click', closeFabMenu);
  document.querySelectorAll('.inv-fab-menu-item').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFabMenu();
      const action = btn.dataset.action;
      if (action === 'item') openAddItemModal();
      else if (action === 'brand') openBrandModal();
      else if (action === 'category') openCategoryModal();
    });
  });

  function openBrandModal(onSuccess) {
    document.getElementById('inv-brand-name').value = '';
    document.getElementById('inv-brand-modal').classList.remove('hidden');
    window._invBrandModalOnSuccess = onSuccess || (() => navigateTo('inventory'));
    setTimeout(() => document.getElementById('inv-brand-name')?.focus(), 80);
  }
  function closeBrandModal() {
    document.getElementById('inv-brand-modal').classList.add('hidden');
    window._invBrandModalOnSuccess = null;
  }
  document.getElementById('btn-close-brand-modal')?.addEventListener('click', closeBrandModal);
  document.getElementById('inv-brand-modal-backdrop')?.addEventListener('click', closeBrandModal);
  document.getElementById('btn-cancel-brand')?.addEventListener('click', closeBrandModal);
  document.getElementById('btn-save-brand-modal')?.addEventListener('click', async () => {
    const name = (document.getElementById('inv-brand-name')?.value || '').trim();
    if (!name) { window.showSnackbar('Please enter brand name', 'error'); return; }
    try {
      const r = await window.ibms.createBrand(name, window.currentUser?.companyId);
      if (r?.success) {
        closeBrandModal();
        (window._invBrandModalOnSuccess || (() => navigateTo('inventory')))(r.id, name);
        window.showSnackbar('Brand created', 'success');
      } else { window.showSnackbar(r?.error || 'Error', 'error'); }
    } catch (e) {
      window.showSnackbar(e?.message || 'Brand already exists', 'error');
    }
  });

  function openCategoryModal(onSuccess) {
    document.getElementById('inv-category-name').value = '';
    document.getElementById('inv-category-modal').classList.remove('hidden');
    window._invCategoryModalOnSuccess = onSuccess || (() => navigateTo('inventory'));
    setTimeout(() => document.getElementById('inv-category-name')?.focus(), 80);
  }
  function closeCategoryModal() {
    document.getElementById('inv-category-modal').classList.add('hidden');
    window._invCategoryModalOnSuccess = null;
  }
  document.getElementById('btn-close-category-modal')?.addEventListener('click', closeCategoryModal);
  document.getElementById('inv-category-modal-backdrop')?.addEventListener('click', closeCategoryModal);
  document.getElementById('btn-cancel-category')?.addEventListener('click', closeCategoryModal);
  document.getElementById('btn-save-category-modal')?.addEventListener('click', async () => {
    const name = (document.getElementById('inv-category-name')?.value || '').trim();
    if (!name) { window.showSnackbar('Please enter category name', 'error'); return; }
    try {
      const r = await window.ibms.createCategory(name, window.currentUser?.companyId);
      if (r?.success) {
        closeCategoryModal();
        (window._invCategoryModalOnSuccess || (() => navigateTo('inventory')))(r.id, name);
        window.showSnackbar('Category created', 'success');
      } else { window.showSnackbar(r?.error || 'Error', 'error'); }
    } catch (e) {
      window.showSnackbar(e?.message || 'Category already exists', 'error');
    }
  });

  document.getElementById('inv-search')?.addEventListener('input', () => applyFiltersAndRender());
  document.getElementById('item-sort-order')?.addEventListener('change', (e) => {
    itemSortOrder = e.target.value;
    applyFiltersAndRender();
  });

  document.addEventListener('click', (e) => {
    const chipRemove = e.target.closest('.inv-chip-remove');
    if (chipRemove) {
      e.preventDefault();
      e.stopPropagation();
      const id = chipRemove.dataset.id;
      const type = chipRemove.dataset.type;
      if (id && type && typeof window.deleteInventoryItem === 'function') {
        window.deleteInventoryItem(type, id);
      }
    }
  });

  document.getElementById('btn-filter-items')?.addEventListener('click', () => applyFiltersAndRender());
  document.getElementById('inv-filter-brand')?.addEventListener('change', () => applyFiltersAndRender());
  document.getElementById('inv-filter-category')?.addEventListener('change', () => applyFiltersAndRender());
  document.getElementById('inv-filter-stock')?.addEventListener('change', () => applyFiltersAndRender());
  document.getElementById('btn-export-items')?.addEventListener('click', () => {
    window.showSnackbar('Export – coming soon', 'info');
  });

  document.getElementById('inv-footer')?.addEventListener('click', (e) => {
    const prevBtn = e.target.closest('.inv-prev');
    const nextBtn = e.target.closest('.inv-next');
    if (prevBtn && !prevBtn.disabled && typeof window._inventoryPaginationPrev === 'function') {
      e.preventDefault();
      window._inventoryPaginationPrev();
    }
    if (nextBtn && !nextBtn.disabled && typeof window._inventoryPaginationNext === 'function') {
      e.preventDefault();
      window._inventoryPaginationNext();
    }
  });

  document.getElementById('btn-import-items')?.addEventListener('click', () => {
    window.showSnackbar('Import Items – coming soon', 'success');
  });

  async function openAddItemModal() {
    document.getElementById('item-modal-title').textContent = 'Create New Item';
    const sub = document.querySelector('.item-form-subtitle');
    if (sub) sub.textContent = 'Enter item details to add it to inventory';
    document.getElementById('item-form').reset();
    document.getElementById('item-id').value = '';
    document.getElementById('item-code').value = '...';
    document.getElementById('item-code').readOnly = true;
    document.getElementById('item-modal').classList.remove('hidden');
    try {
      const nextCode = window.ibms?.getNextItemCode ? await window.ibms.getNextItemCode(window.currentUser?.companyId) : '1';
      document.getElementById('item-code').value = nextCode || '1';
    } catch (_) {
      document.getElementById('item-code').value = '1';
    }
    setTimeout(() => {
      document.getElementById('item-name')?.focus();
      updateItemSaveButtonState();
    }, 50);
  }

  if (window.openAddItemModalOnLoad) {
    window.openAddItemModalOnLoad = false;
    openAddItemModal();
  }

  function closeItemModal() {
    document.getElementById('item-modal').classList.add('hidden');
    document.getElementById('inline-add-brand')?.classList.add('hidden');
    document.getElementById('inline-add-category')?.classList.add('hidden');
  }
  document.getElementById('btn-close-item')?.addEventListener('click', closeItemModal);
  document.getElementById('item-modal-backdrop')?.addEventListener('click', closeItemModal);

  document.getElementById('item-code')?.addEventListener('input', updateItemSaveButtonState);
  document.getElementById('item-name')?.addEventListener('input', updateItemSaveButtonState);
  document.getElementById('item-brand')?.addEventListener('change', updateItemSaveButtonState);
  document.getElementById('item-gst')?.addEventListener('input', updateItemSaveButtonState);
  document.getElementById('item-selling')?.addEventListener('input', updateItemSaveButtonState);

  document.getElementById('btn-add-brand-inline')?.addEventListener('click', () => {
    document.getElementById('inline-add-brand')?.classList.remove('hidden');
    document.getElementById('inline-brand-name').value = '';
    setTimeout(() => document.getElementById('inline-brand-name')?.focus(), 50);
  });
  document.getElementById('btn-cancel-add-brand')?.addEventListener('click', () => {
    document.getElementById('inline-add-brand')?.classList.add('hidden');
  });
  document.getElementById('btn-confirm-add-brand')?.addEventListener('click', async () => {
    const name = (document.getElementById('inline-brand-name')?.value || '').trim();
    if (!name) { window.showSnackbar('Enter brand name', 'error'); return; }
    try {
      const r = await window.ibms.createBrand(name, window.currentUser?.companyId);
      if (r?.success) {
        const sel = document.getElementById('item-brand');
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = name;
        sel.appendChild(opt);
        sel.value = r.id;
        document.getElementById('inline-add-brand').classList.add('hidden');
        updateItemSaveButtonState();
        window.showSnackbar('Brand added', 'success');
      } else { window.showSnackbar(r?.error || 'Error', 'error'); }
    } catch (e) { window.showSnackbar(e?.message || 'Failed', 'error'); }
  });

  document.getElementById('btn-add-category-inline')?.addEventListener('click', () => {
    document.getElementById('inline-add-category')?.classList.remove('hidden');
    document.getElementById('inline-category-name').value = '';
    setTimeout(() => document.getElementById('inline-category-name')?.focus(), 50);
  });
  document.getElementById('btn-cancel-add-category')?.addEventListener('click', () => {
    document.getElementById('inline-add-category')?.classList.add('hidden');
  });
  document.getElementById('btn-confirm-add-category')?.addEventListener('click', async () => {
    const name = (document.getElementById('inline-category-name')?.value || '').trim();
    if (!name) { window.showSnackbar('Enter category name', 'error'); return; }
    try {
      const r = await window.ibms.createCategory(name, window.currentUser?.companyId);
      if (r?.success) {
        const sel = document.getElementById('item-category');
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = name;
        sel.appendChild(opt);
        sel.value = r.id;
        document.getElementById('inline-add-category').classList.add('hidden');
        window.showSnackbar('Category added', 'success');
      } else { window.showSnackbar(r?.error || 'Error', 'error'); }
    } catch (e) { window.showSnackbar(e?.message || 'Failed', 'error'); }
  });

  document.getElementById('btn-close-stock')?.addEventListener('click', () => {
    document.getElementById('inv-stock-modal').classList.add('hidden');
    window._invAdjustItemId = null;
  });
  document.getElementById('inv-stock-modal-backdrop')?.addEventListener('click', () => {
    document.getElementById('inv-stock-modal').classList.add('hidden');
    window._invAdjustItemId = null;
  });

  document.getElementById('btn-save-stock')?.addEventListener('click', async () => {
    const id = window._invAdjustItemId;
    if (!id) return;
    const item = _inventoryItems.find(i => i.id === id);
    if (!item) return;
    const newStock = parseFloat(document.getElementById('inv-stock-value').value) || 0;
    const updateData = {
      companyId: window.currentUser?.companyId ?? 1,
      itemCode: item.item_code,
      barcode: item.barcode || '',
      name: item.name,
      brandId: item.brand_id,
      categoryId: item.category_id || null,
      hsnCode: item.hsn_code || '9983',
      gstRate: item.gst_rate ?? 0,
      purchasePrice: item.purchase_price ?? 0,
      sellingPrice: item.selling_price ?? 0,
      unit: item.unit || 'pcs',
      openingStock: newStock,
      currentStock: newStock
    };
    try {
      const r = await window.ibms.updateItem(id, updateData);
      if (r?.success) {
        document.getElementById('inv-stock-modal').classList.add('hidden');
        window._invAdjustItemId = null;
        navigateTo('inventory');
        window.showSnackbar('Stock updated', 'success');
      } else {
        window.showSnackbar(r?.error || 'Update failed', 'error');
      }
    } catch (err) {
      window.showSnackbar(err?.message || 'Update failed', 'error');
    }
  });

  document.getElementById('item-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const itemCodeVal = document.getElementById('item-code').value?.trim();
    const itemNameVal = document.getElementById('item-name').value?.trim();
    const brandVal = document.getElementById('item-brand').value;
    const gstVal = document.getElementById('item-gst').value;
    if (!itemCodeVal) { window.showSnackbar('Please enter Item Code', 'error'); return; }
    if (!itemNameVal) { window.showSnackbar('Please enter Item Name', 'error'); return; }
    if (!brandVal) { window.showSnackbar('Please select a Brand', 'error'); return; }
    const gstRate = parseFloat(gstVal);
    if (isNaN(gstRate) || gstRate < 0 || gstRate > 100) { window.showSnackbar('GST % must be between 0 and 100', 'error'); return; }
    const id = document.getElementById('item-id').value;
    const stockVal = parseFloat(document.getElementById('item-stock').value) || 0;
    const item = {
      companyId: window.currentUser?.companyId ?? 1,
      itemCode: itemCodeVal,
      barcode: document.getElementById('item-barcode').value?.trim() || '',
      name: itemNameVal,
      brandId: brandVal,
      categoryId: document.getElementById('item-category').value || null,
      hsnCode: document.getElementById('item-hsn').value || '9983',
      gstRate,
      purchasePrice: parseFloat(document.getElementById('item-purchase').value) || 0,
      sellingPrice: parseFloat(document.getElementById('item-selling').value) || 0,
      unit: document.getElementById('item-unit').value || 'pcs',
      openingStock: stockVal,
      currentStock: stockVal
    };
    try {
      const r = id ? await window.ibms.updateItem(id, item) : await window.ibms.createItem(item);
      if (r?.success) {
        document.getElementById('item-modal').classList.add('hidden');
        navigateTo('inventory');
        window.showSnackbar(id ? 'Item updated' : 'Item created', 'success');
      } else {
        window.showSnackbar(r?.error || 'Error', 'error');
      }
    } catch (err) {
      window.showSnackbar(err?.message || 'Save failed', 'error');
    }
  });

  attachRowEvents();
}
