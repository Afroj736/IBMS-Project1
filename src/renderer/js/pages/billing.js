/**
 * Billing Module - GST & Retail Invoice
 * Supports barcode scanning (USB scanner sends Enter after code)
 */

let cartItems = [];
let currentInvoiceType = 'Retail';
let currentParty = null;
let editInvoiceId = null; // When set, we're editing an existing invoice
let currentDocumentType = 'invoice'; // 'invoice' | 'quotation'

async function getNextInvoicePreview(type) {
  try {
    if (window.ibms.getNextInvoiceNoPreview) {
      return await window.ibms.getNextInvoiceNoPreview(type, window.currentUser?.companyId);
    }
  } catch (_) {}
  return type === 'GST' ? 'G01' : 'R01';
}

async function getNextQuotationPreview() {
  try {
    if (window.ibms.getNextQuotationNoPreview) {
      return await window.ibms.getNextQuotationNoPreview(window.currentUser?.companyId);
    }
  } catch (_) {}
  return 'Q-001';
}

function getListPerPage() {
  return window.innerWidth >= 1600 ? 20 : window.innerWidth >= 1200 ? 15 : 10;
}

async function renderBilling() {
  try {
    if (!window.ibms) return '<p class="error">App not ready. Please refresh.</p>';
    if (window._openBillingAsQuotation) currentDocumentType = 'quotation';
    const cid = window.currentUser?.companyId;
    const parties = await window.ibms.getParties('Customer', cid);
    const nextGST = await getNextInvoicePreview('GST');
    const nextRetail = await getNextInvoicePreview('Retail');
    const invoices = await window.ibms.getInvoices({ companyId: cid });
  const INVOICES_PER_PAGE = 8;
  const totalPages = Math.max(1, Math.ceil(invoices.length / INVOICES_PER_PAGE));

  const nextQuotation = await getNextQuotationPreview();
  const docNumberDisplay = currentDocumentType === 'quotation' ? nextQuotation : (currentInvoiceType === 'GST' ? nextGST : nextRetail);
  const docNumberLabel = currentDocumentType === 'quotation' ? 'Quotation Number' : 'Invoice Number';

  return `
    <div class="billing-page billing-saas">
      <header class="billing-header">
        <h1 class="billing-title">Billing</h1>
        <div class="billing-doc-type-toggle" role="group" aria-label="Document type">
          <button type="button" class="billing-doc-type-btn ${currentDocumentType === 'invoice' ? 'active' : ''}" data-doc-type="invoice" id="doc-type-invoice">Invoice</button>
          <button type="button" class="billing-doc-type-btn ${currentDocumentType === 'quotation' ? 'active' : ''}" data-doc-type="quotation" id="doc-type-quotation">Quotation</button>
        </div>
      </header>
      <div class="billing-form-row-section">
        <div class="billing-top-row">
          <div class="billing-form-group">
            <label class="billing-label">Invoice Type</label>
            <select id="invoice-type" class="billing-input billing-select" ${currentDocumentType === 'quotation' ? 'disabled' : ''}>
              <option value="Retail" ${currentInvoiceType === 'Retail' ? 'selected' : ''}>Retail Invoice</option>
              <option value="GST" ${currentInvoiceType === 'GST' ? 'selected' : ''}>GST Invoice</option>
            </select>
          </div>
          <div class="billing-form-group">
            <label class="billing-label" id="doc-number-label">${docNumberLabel}</label>
            <input type="text" id="invoice-number-display" class="billing-input billing-input-readonly" value="${docNumberDisplay}" readonly>
          </div>
          <div class="billing-form-group billing-validity-wrap ${currentDocumentType === 'quotation' ? '' : 'hidden'}" id="billing-validity-wrap">
            <label class="billing-label">Valid till (days)</label>
            <input type="number" id="billing-validity-days" class="billing-input" value="30" min="1" max="365" placeholder="30">
          </div>
          <div class="billing-form-group">
            <label class="billing-label">Customer</label>
            <select id="party-select" class="billing-input billing-select billing-select-customer">
              <option value="">Select Customer</option>
            ${parties.map(p => `<option value="${p.id}" data-gstin="${(p.gstin || '').replace(/"/g, '&quot;')}" data-state="${(p.state || '').replace(/"/g, '&quot;')}">${(p.name || '').replace(/</g, '&lt;')}</option>`).join('')}
          </select>
        </div>
        <div class="billing-form-group billing-top-search">
          <label class="billing-label">Search Items</label>
          <div class="item-search-wrap">
            <input type="text" id="barcode-input" class="billing-input billing-search-input" placeholder="Search by name or code" autocomplete="off">
            <div id="item-search-dropdown" class="item-search-dropdown hidden"></div>
          </div>
        </div>
        </div>
      </div>

      <div class="billing-cart-section">
        <div class="billing-card billing-cart-card">
          <h3 class="billing-card-title">Cart</h3>
          <div class="billing-cart-body">
            <div class="billing-cart-main">
              <div id="cart-items" class="billing-cart-items"></div>
            </div>
            <div class="billing-cart-summary-panel">
              <div id="cart-summary" class="billing-cart-summary"></div>
            </div>
          </div>
          <div class="billing-cart-actions">
            <button type="button" class="billing-add-item-btn" id="billing-focus-search" title="Focus search to add items">Add Item</button>
            <div class="billing-cart-actions-right">
              <button type="button" class="billing-btn-primary" id="btn-create-invoice" data-default-invoice="Create Invoice" data-default-quotation="Create Quotation">${currentDocumentType === 'quotation' ? 'Create Quotation' : 'Create Invoice'}</button>
              <button type="button" class="billing-btn-ghost" id="btn-clear-cart">Clear Cart</button>
            </div>
          </div>
        </div>
      </div>

      <div class="billing-recent-card">
        <h3 class="billing-card-title">Recent Invoices</h3>
        <div class="billing-recent-table-wrap">
          <table class="billing-recent-table">
            <thead><tr><th>Invoice No</th><th>Date</th><th>Customer</th><th>Amount</th><th>Action</th></tr></thead>
            <tbody>
              ${invoices.slice(0, INVOICES_PER_PAGE).map(i => `
                <tr>
                  <td>${(i.invoice_no || '').replace(/</g, '&lt;')}</td>
                  <td>${(i.invoice_date || '').replace(/</g, '&lt;')}</td>
                  <td class="billing-truncate" title="${(i.party_name || '').replace(/"/g, '&quot;')}">${(i.party_name || '').replace(/</g, '&lt;')}</td>
                  <td>₹ ${(i.total_amount ?? 0).toFixed(2)}</td>
                  <td><button type="button" class="billing-btn-view view-invoice" data-id="${i.id}">View</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ${totalPages > 1 ? `<div class="billing-pagination"><span class="billing-pagination-info">Page 1 of ${totalPages}</span></div>` : ''}
      </div>
    </div>

    <div id="billing-clear-modal" class="billing-modal-overlay hidden">
      <div class="billing-modal">
        <h3 class="billing-modal-title">Clear Cart</h3>
        <p class="billing-modal-text">Are you sure you want to clear all items from the cart?</p>
        <div class="billing-modal-actions">
          <button type="button" class="billing-btn-ghost" id="billing-clear-cancel">Cancel</button>
          <button type="button" class="billing-btn-danger" id="billing-clear-confirm">Clear Cart</button>
        </div>
      </div>
    </div>

    <div id="invoice-view-modal" class="modal hidden">
      <div class="modal-backdrop" id="invoice-view-backdrop"></div>
      <div class="modal-content invoice-view-content">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
          <h3 style="margin:0;">Bill Preview</h3>
          <button type="button" class="btn-modal-close" id="btn-invoice-view-close" title="Close">×</button>
        </div>
        <div id="invoice-view-body" class="invoice-view-body"></div>
        <div style="margin-top:0.75rem;">
          <button type="button" class="btn btn-primary" id="btn-invoice-view-print">Save as PDF</button>
        </div>
      </div>
    </div>
  `;
  } catch (err) {
    console.error('renderBilling error:', err);
    return `<p class="error">Billing error: ${(err && err.message) || err}. Please refresh.</p>`;
  }
}

async function loadInvoiceForEdit(id) {
  const invoice = await window.ibms.getInvoiceById(id, window.currentUser?.companyId);
  if (!invoice || !invoice.items?.length) return;
  editInvoiceId = id;
  currentInvoiceType = invoice.invoice_type || 'Retail';
  currentParty = { id: invoice.party_id, gstin: invoice.party_gstin || '', state: invoice.party_state || '' };
  window._editInvoiceReceivedAmount = parseFloat(invoice.received_amount ?? invoice.receivedAmount ?? 0) || 0;
  const cartTotal = (invoice.items || []).reduce((s, it) => s + calcLineAmount(it.quantity ?? 0, it.rate ?? 0, it.gst_rate ?? 0), 0);
  const invTotal = parseFloat(invoice.total_amount ?? 0) || 0;
  window._editInvoiceDiscount = Math.max(0, cartTotal - invTotal);
  cartItems = (invoice.items || []).map(it => ({
    itemId: it.item_id,
    item_name: it.item_name || '',
    item_code: it.item_code || '',
    hsn_code: it.hsn_code || '9983',
    rate: it.rate ?? 0,
    gstRate: it.gst_rate ?? 0,
    quantity: it.quantity ?? 1,
    description: it.description || ''
  }));
  const partySelect = document.getElementById('party-select');
  const invoiceTypeSelect = document.getElementById('invoice-type');
  const invoiceNoDisplay = document.getElementById('invoice-number-display');
  if (partySelect) partySelect.value = String(invoice.party_id);
  if (invoiceTypeSelect) invoiceTypeSelect.value = currentInvoiceType;
  if (invoiceNoDisplay) invoiceNoDisplay.value = `(Editing ${invoice.invoice_no})`;
  updateCartUI();
  const createBtn = document.getElementById('btn-create-invoice');
  if (createBtn) { createBtn.textContent = 'Update Invoice'; createBtn.dataset.editId = String(id); }
}

function initBillingEvents() {
  const barcodeInput = document.getElementById('barcode-input');
  const partySelect = document.getElementById('party-select');
  const invoiceTypeSelect = document.getElementById('invoice-type');

  // Open in Quotation mode when coming from "+ New Quotation" on quotations page
  if (window._openBillingAsQuotation) {
    currentDocumentType = 'quotation';
    window._openBillingAsQuotation = false; // clear after applying
    document.querySelectorAll('.billing-doc-type-btn').forEach(b => b.classList.toggle('active', b.dataset.docType === 'quotation'));
    const label = document.getElementById('doc-number-label');
    const disp = document.getElementById('invoice-number-display');
    const validityWrap = document.getElementById('billing-validity-wrap');
    const createBtn = document.getElementById('btn-create-invoice');
    const invoiceTypeSelect = document.getElementById('invoice-type');
    if (label) label.textContent = 'Quotation Number';
    if (disp) getNextQuotationPreview().then(v => { if (disp) disp.value = v; });
    if (validityWrap) validityWrap.classList.remove('hidden');
    if (invoiceTypeSelect) invoiceTypeSelect.disabled = true;
    if (createBtn) {
      createBtn.textContent = createBtn.dataset.defaultQuotation || 'Create Quotation';
      createBtn.removeAttribute('data-edit-id');
    }
    editInvoiceId = null;
    updateCartUI();
  }

  // Load invoice for editing if navigated from Edit Invoice
  if (window.editInvoiceId) {
    const id = window.editInvoiceId;
    window.editInvoiceId = null;
    loadInvoiceForEdit(id);
  } else {
    const createBtn = document.getElementById('btn-create-invoice');
    if (createBtn) {
      if (currentDocumentType === 'quotation') {
        createBtn.textContent = createBtn.dataset.defaultQuotation || 'Create Quotation';
      } else {
        createBtn.textContent = 'Create Invoice';
      }
      createBtn.removeAttribute('data-edit-id');
    }
  }

  document.querySelectorAll('.billing-doc-type-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const docType = btn.dataset.docType;
      if (docType === currentDocumentType) return;
      currentDocumentType = docType;
      document.querySelectorAll('.billing-doc-type-btn').forEach(b => b.classList.toggle('active', b.dataset.docType === docType));
      const label = document.getElementById('doc-number-label');
      const disp = document.getElementById('invoice-number-display');
      const validityWrap = document.getElementById('billing-validity-wrap');
      const createBtn = document.getElementById('btn-create-invoice');
      if (docType === 'quotation') {
        if (label) label.textContent = 'Quotation Number';
        if (disp) disp.value = await getNextQuotationPreview();
        if (validityWrap) validityWrap.classList.remove('hidden');
        if (invoiceTypeSelect) invoiceTypeSelect.disabled = true;
        if (createBtn) {
          createBtn.textContent = createBtn.dataset.defaultQuotation || 'Create Quotation';
          createBtn.removeAttribute('data-edit-id');
        }
        editInvoiceId = null;
      } else {
        if (label) label.textContent = 'Invoice Number';
        if (disp) disp.value = await getNextInvoicePreview(currentInvoiceType);
        if (validityWrap) validityWrap.classList.add('hidden');
        if (invoiceTypeSelect) invoiceTypeSelect.disabled = false;
        if (createBtn) createBtn.textContent = createBtn.dataset.defaultInvoice || 'Create Invoice';
      }
      updateCartUI();
    });
  });

  if (invoiceTypeSelect) {
    invoiceTypeSelect.addEventListener('change', async (e) => {
      currentInvoiceType = e.target.value;
      if (currentDocumentType === 'invoice') {
        const nextNo = await getNextInvoicePreview(currentInvoiceType);
        const disp = document.getElementById('invoice-number-display');
        if (disp) disp.value = nextNo;
      }
    });
  }

  if (partySelect) {
    partySelect.addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.value) {
        currentParty = { id: opt.value, gstin: opt.dataset.gstin || '', state: opt.dataset.state || '' };
      } else currentParty = null;
    });
  }

  // Item search dropdown - click to browse, type to filter, Enter to add
  if (barcodeInput) {
    let _allItems = [];
    let _highlightIdx = -1;
    let _blurTimer = null;

    function filterItems(q) {
      const qq = (q || '').trim().toLowerCase();
      if (!qq) return _allItems;
      return _allItems.filter(it => {
        const code = (it.item_code || '').toLowerCase();
        const name = (it.name || '').toLowerCase();
        const barcode = (it.barcode || '').toLowerCase();
        return code.includes(qq) || name.includes(qq) || barcode.includes(qq);
      });
    }

    function renderDropdown(items) {
      const dd = document.getElementById('item-search-dropdown');
      if (!dd) return;
      if (!items || items.length === 0) {
        dd.innerHTML = '<div class="item-search-option no-match">No items found</div>';
        dd.classList.remove('hidden');
        return;
      }
      dd.innerHTML = items.map(it => `
        <div class="item-search-option" data-id="${it.id}" data-rate="${it.selling_price}" data-name="${it.name}" data-gst="${it.gst_rate || 0}">
          <span><span class="item-code">${(it.item_code || '').replace(/</g, '&lt;')}</span> - ${(it.name || '').replace(/</g, '&lt;')}</span>
          <span class="item-price">₹ ${it.selling_price} | Stock: ${it.current_stock ?? 0}</span>
        </div>
      `).join('');
      dd.classList.remove('hidden');
      _highlightIdx = 0;
      dd.querySelectorAll('.item-search-option:not(.no-match)').forEach((el, i) => {
        el.classList.toggle('highlighted', i === 0);
        el.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const id = parseInt(el.dataset.id, 10);
          const item = _allItems.find(it => it.id === id);
          if (item) {
            addToCart(item);
            barcodeInput.value = '';
            dd.classList.add('hidden');
          }
        });
      });
    }

    function showDropdown() {
      const q = barcodeInput.value.trim();
      const items = filterItems(q);
      renderDropdown(items);
    }

    function hideDropdown() {
      const dd = document.getElementById('item-search-dropdown');
      if (dd) dd.classList.add('hidden');
      _highlightIdx = -1;
    }

    function selectHighlighted() {
      const dd = document.getElementById('item-search-dropdown');
      if (!dd || dd.classList.contains('hidden')) return null;
      const opts = dd.querySelectorAll('.item-search-option:not(.no-match)');
      if (_highlightIdx >= 0 && _highlightIdx < opts.length) {
        const el = opts[_highlightIdx];
        const id = parseInt(el.dataset.id);
        return _allItems.find(i => i.id === id);
      }
      return null;
    }

    barcodeInput.addEventListener('focus', async () => {
      clearTimeout(_blurTimer);
      _allItems = await window.ibms.getItems(null, window.currentUser?.companyId) || [];
      showDropdown();
    });

    barcodeInput.addEventListener('input', () => {
      if (_allItems.length > 0) showDropdown();
    });

    barcodeInput.addEventListener('blur', () => {
      _blurTimer = setTimeout(hideDropdown, 200);
    });

    document.getElementById('item-search-dropdown')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });

    barcodeInput.addEventListener('keydown', async (e) => {
      const dd = document.getElementById('item-search-dropdown');
      const visible = dd && !dd.classList.contains('hidden');
      const opts = visible ? dd.querySelectorAll('.item-search-option:not(.no-match)') : [];

      if (e.key === 'Escape') {
        e.preventDefault();
        hideDropdown();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (opts.length) {
          _highlightIdx = Math.min(_highlightIdx + 1, opts.length - 1);
          opts.forEach((el, i) => el.classList.toggle('highlighted', i === _highlightIdx));
          opts[_highlightIdx]?.scrollIntoView({ block: 'nearest' });
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (opts.length) {
          _highlightIdx = Math.max(_highlightIdx - 1, 0);
          opts.forEach((el, i) => el.classList.toggle('highlighted', i === _highlightIdx));
          opts[_highlightIdx]?.scrollIntoView({ block: 'nearest' });
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const selected = selectHighlighted();
        if (selected) {
          addToCart(selected);
          barcodeInput.value = '';
          hideDropdown();
          return;
        }
        const code = barcodeInput.value.trim();
        if (code) {
          const item = await window.ibms.getItemByBarcode(code, window.currentUser?.companyId);
          if (item) {
            addToCart(item);
            barcodeInput.value = '';
          } else {
            window.showSnackbar('Item not found: ' + code, 'error');
          }
        }
        hideDropdown();
      }
    });
  }

  document.getElementById('btn-create-invoice')?.addEventListener('click', createInvoice);
  document.getElementById('billing-focus-search')?.addEventListener('click', () => {
    document.getElementById('barcode-input')?.focus();
  });
  document.getElementById('btn-clear-cart')?.addEventListener('click', () => {
    const modal = document.getElementById('billing-clear-modal');
    if (modal) modal.classList.remove('hidden');
  });
  document.getElementById('billing-clear-cancel')?.addEventListener('click', () => {
    document.getElementById('billing-clear-modal')?.classList.add('hidden');
  });
  document.getElementById('billing-clear-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'billing-clear-modal') e.target.classList.add('hidden');
  });
  document.getElementById('billing-clear-confirm')?.addEventListener('click', () => {
    cartItems = [];
    editInvoiceId = null;
    const createBtn = document.getElementById('btn-create-invoice');
    if (createBtn) { createBtn.textContent = 'Create Invoice'; createBtn.removeAttribute('data-edit-id'); }
    const invNo = document.getElementById('invoice-number-display');
    if (invNo && invNo.value.startsWith('(Editing')) getNextInvoicePreview(currentInvoiceType).then(n => { if (invNo) invNo.value = n; });
    document.getElementById('billing-clear-modal')?.classList.add('hidden');
    updateCartUI();
    window.showSnackbar('Cart cleared', 'success');
  });

  document.querySelectorAll('.view-invoice').forEach(btn => {
    btn.addEventListener('click', () => openInvoiceView(parseInt(btn.dataset.id, 10)));
  });
}

async function getInvoiceHTML(id, forView) {
  const invoice = await window.ibms.getInvoiceById(id, window.currentUser?.companyId);
  if (!invoice) return null;
  invoice.received_amount = invoice.received_amount ?? invoice.receivedAmount ?? 0;
  invoice.balance_amount = invoice.balance_amount ?? invoice.balanceAmount ?? Math.max(0, (invoice.total_amount ?? 0) - invoice.received_amount);
  const companyRaw = await window.ibms.getCompany(window.currentUser?.companyId);
  const company = companyRaw || {};
  let logoDataUrl = null;
  if (company.logo_path) {
    if (String(company.logo_path).startsWith('data:')) {
      logoDataUrl = company.logo_path;
    } else if (window.ibms.getLogoAsBase64) {
      logoDataUrl = await window.ibms.getLogoAsBase64(company.logo_path);
    }
  }
  let qrDataUrl = null;
  const qrPath = company.qr_path ?? company.qrPath ?? '';
  if (qrPath) {
    if (String(qrPath).startsWith('data:')) {
      qrDataUrl = qrPath;
    } else if (window.ibms.getLogoAsBase64) {
      qrDataUrl = await window.ibms.getLogoAsBase64(qrPath);
    }
  }
  const party = { name: invoice.party_name, gstin: invoice.party_gstin, address: invoice.party_address, state: invoice.party_state, phone: invoice.party_phone };
  const html = buildGstPrintBillHTML(company, invoice, party, logoDataUrl, forView, qrDataUrl);
  return { invoice, html };
}

async function openInvoiceView(id) {
  const data = await getInvoiceHTML(id, true);
  if (!data) { window.showSnackbar('Invoice not found', 'error'); return; }
  const modal = document.getElementById('invoice-view-modal');
  const body = document.getElementById('invoice-view-body');
  if (!modal || !body) return;
  body.innerHTML = '<iframe srcdoc="' + data.html.replace(/"/g, '&quot;') + '" style="width:100%;height:100%;border:none;min-height:400px;"></iframe>';
  modal.classList.remove('hidden');
  const closeBtn = document.getElementById('btn-invoice-view-close');
  const printBtn = document.getElementById('btn-invoice-view-print');
  const backdrop = document.getElementById('invoice-view-backdrop');
  const closeModal = () => modal.classList.add('hidden');
  closeBtn?.addEventListener('click', closeModal, { once: true });
  backdrop?.addEventListener('click', closeModal, { once: true });
  printBtn?.addEventListener('click', () => { closeModal(); saveInvoiceAsPDF(id); }, { once: true });
}

async function saveInvoiceAsPDF(id) {
  const data = await getInvoiceHTML(id);
  if (!data) { window.showSnackbar('Invoice not found', 'error'); return; }
  const defaultName = `Invoice_${(data.invoice.invoice_no || 'inv').replace(/[/\\?*:|"]/g, '_')}_${(data.invoice.invoice_date || '').replace(/[/\\?*:|"]/g, '_')}.pdf`;
  const filePath = await window.ibms.showSaveInvoiceDialog(defaultName);
  if (!filePath) return;
  const result = await window.ibms.saveInvoiceToPDF(data.html, filePath);
  if (result?.success) {
    window.showSnackbar('Invoice saved to: ' + result.path, 'success');
  } else {
    window.showSnackbar(result?.error || 'Failed to save', 'error');
  }
}

function formatInvoiceDateForPrint(d) {
  if (!d) return '—';
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, day] = s.split('-');
    return [day, m, y].join('/');
  }
  return s;
}

/** A4 GST Tax Invoice design – used for print / view / Save as PDF */
function buildGstPrintBillHTML(company, invoice, party, logoDataUrl, hidePrintButton, qrDataUrl) {
  const margin = 28;
  const bankName = (company?.bank_name ?? company?.bankName ?? '').trim() || '—';
  const accountHolder = (company?.account_holder ?? company?.accountHolder ?? '').trim() || '—';
  const accountNo = (company?.account_no ?? company?.accountNo ?? '').trim() || '—';
  const ifsc = (company?.ifsc ?? '').trim() || '—';
  const shopAddr = [company?.address, company?.city, company?.state, company?.pincode].filter(Boolean).join(', ');
  const partyAddr = [party?.address, party?.state].filter(Boolean).join(', ');
  const invDate = formatInvoiceDateForPrint(invoice.invoice_date);
  const subtotal = parseFloat(invoice.subtotal) || 0;
  const cgst = parseFloat(invoice.cgst_amount) || 0;
  const sgst = parseFloat(invoice.sgst_amount) || 0;
  const igst = parseFloat(invoice.igst_amount) || 0;
  const discount = parseFloat(invoice.discount_amount) || 0;
  const total = parseFloat(invoice.total_amount) || 0;
  const received = parseFloat(invoice.received_amount ?? invoice.receivedAmount) || 0;
  const balance = parseFloat(invoice.balance_amount ?? invoice.balanceAmount) || Math.max(0, total - received);
  const amountWords = (invoice.amount_in_words || '').trim() || 'Rupees Zero Only';
  const companyName = (company?.name || 'Company').replace(/</g, '&lt;');
  const items = invoice.items || [];
  const itemsHtml = items.map((it, idx) => {
    const taxable = parseFloat(it.taxable_value) != null ? parseFloat(it.taxable_value) : (it.quantity * it.rate);
    const gstAmt = (it.cgst_amount || 0) + (it.sgst_amount || 0) + (it.igst_amount || 0);
    const gstRate = it.gst_rate ?? 0;
    const gstCol = gstRate > 0 ? `₹ ${gstAmt.toFixed(2)} (${gstRate}%)` : '₹ 0.00';
    const desc = (it.description || '').trim() ? `<div class="gst-print-desc">${(it.description || '').replace(/</g, '&lt;')}</div>` : '';
    return `<tr><td class="gst-print-num">${idx + 1}</td><td>${(it.item_name || '').replace(/</g, '&lt;')}${desc}</td><td class="gst-print-num">${(it.hsn_code || '—').replace(/</g, '&lt;')}</td><td class="gst-print-num">₹ ${(parseFloat(it.rate) || 0).toFixed(2)}</td><td class="gst-print-num">${parseFloat(it.quantity) || 0}</td><td class="gst-print-num">₹ ${Number(taxable).toFixed(2)}</td><td class="gst-print-gst">${gstCol}</td><td class="gst-print-num">₹ ${(parseFloat(it.total_amount) || 0).toFixed(2)}</td></tr>`;
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Tax Invoice ${(invoice.invoice_no || '').replace(/</g, '&lt;')}</title>
<style>
@page{size:A4 portrait;margin:0}
*{box-sizing:border-box}
body{margin:0;padding:0;font-family:'Times New Roman',Georgia,serif;font-size:11px;color:#111;background:#9e9e9e;min-height:100vh;display:flex;align-items:center;justify-content:center}
.gst-print-page{width:210mm;min-height:297mm;background:#fff;margin:${margin}px;padding:${margin}px;border:2px solid #000;box-shadow:0 2px 8px rgba(0,0,0,0.15);display:flex;flex-direction:column}
.gst-print-main{flex:0 0 auto}
.gst-print-page-end{margin-top:auto;padding-top:20px}
.gst-print-header{text-align:center;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #999}
.gst-print-title{margin:0;font-size:18px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em}
.gst-print-original{font-size:10px;color:#444;margin-top:4px}
.gst-print-meta{display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding:0 4px}
.gst-print-body{display:flex;margin-bottom:16px}
.gst-print-shop{flex:1;padding-right:16px}
.gst-print-vdiv{width:1px;background:#999;min-height:70px}
.gst-print-billto{flex:1;padding-left:16px}
.gst-print-shop h3,.gst-print-billto h3{margin:0 0 6px 0;font-size:12px;font-weight:700}
.gst-print-shop p,.gst-print-billto p{margin:2px 0;line-height:1.35;font-size:11px}
.gst-print-hr{border:none;border-top:2px solid #000;margin:10px 0 14px 0}
.gst-print-table{width:100%;border-collapse:collapse;font-size:10px;margin-bottom:12px}
.gst-print-table th,.gst-print-table td{border:1px solid #999;padding:5px 8px;vertical-align:top}
.gst-print-table th{background:#e8e8e8;font-weight:600;text-align:left}
.gst-print-table th.gst-print-num,.gst-print-table td.gst-print-num{text-align:right}
.gst-print-table th.gst-print-gst,.gst-print-table td.gst-print-gst{text-align:right;background:rgba(200,220,255,0.35)}
.gst-print-desc{font-size:9px;color:#555;margin-top:2px}
.gst-print-totals{text-align:right;margin-bottom:14px;font-size:11px}
.gst-print-totals-table{width:100%;max-width:320px;margin-left:auto;border-collapse:collapse;font-size:11px}
.gst-print-totals-table th,.gst-print-totals-table td{border:1px solid #999;padding:6px 10px;text-align:left}
.gst-print-totals-table th:last-child,.gst-print-totals-table td:last-child{text-align:right}
.gst-print-totals-table thead th{background:#e8e8e8;font-weight:600}
.gst-print-totals-table .gst-print-grand{font-weight:700;background:#e0e0e0}
@media print{.gst-print-totals-table th,.gst-print-totals-table td{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.gst-print-words{margin:12px 0;font-size:11px;font-style:italic}
.gst-print-words strong{font-style:normal}
.gst-print-bottom{display:flex;gap:0;margin-top:20px;padding-top:12px;border-top:1px solid #999;align-items:flex-start}
.gst-print-bottom-left,.gst-print-bottom-right{flex:1;min-width:0}
.gst-print-bottom-right{border-left:1px solid #999;padding-left:12px}
.gst-print-bank{font-size:11px}
.gst-print-terms{font-size:11px}
.gst-print-qr-payment{margin-top:16px;text-align:left}
.gst-print-qr-payment .gst-print-qr-box{width:80px;height:80px;border:1px solid #999;background:#f5f5f5;display:flex;align-items:center;justify-content:center;margin:0 0 6px 0;overflow:hidden}
.gst-print-qr-payment .gst-print-qr-box img{max-width:100%;max-height:100%;object-fit:contain}
.gst-print-qr-payment .gst-print-qr-caption{font-size:10px;color:#333;font-weight:500}
.gst-print-declare{margin-top:16px;font-size:10px}
.gst-print-sign{margin-top:32px;border-top:1px solid #000;padding-top:6px;width:200px;text-align:center;font-size:10px}
.gst-print-bottom-margin-line{border:none;border-top:2px solid #000;margin:24px 0 12px 0}
.gst-print-footer{text-align:center;font-size:12px;font-weight:600}
@media print{html,body{background:#fff;padding:0;margin:0;min-height:auto;display:block}.gst-print-page{margin:0;box-shadow:none;width:210mm;min-height:297mm;box-sizing:border-box;border:2px solid #000;border-top:2px solid #000;border-right:2px solid #000;border-bottom:2px solid #000;border-left:2px solid #000}.no-print{display:none!important}}
</style></head><body>
<div class="gst-print-page">
  <div class="gst-print-main">
  <header class="gst-print-header">
    <h1 class="gst-print-title">TAX INVOICE</h1>
    <div class="gst-print-original">ORIGINAL RECIPIENT FOR TAX PAYMENT</div>
    <div class="gst-print-meta">
      <span>Invoice No: ${(invoice.invoice_no || '—').replace(/</g, '&lt;')}</span>
      <span>Date: ${invDate}</span>
    </div>
  </header>
  <div class="gst-print-body">
    <div class="gst-print-shop">
      <h3>${companyName}</h3>
      <p>${(shopAddr || '—').replace(/</g, '&lt;')}</p>
      ${company?.gstin ? `<p>GSTIN: ${String(company.gstin).replace(/</g, '&lt;')}</p>` : ''}
      ${company?.state ? `<p>State & Code: ${String(company.state).replace(/</g, '&lt;')}</p>` : ''}
      ${company?.phone ? `<p>Phone: ${String(company.phone).replace(/</g, '&lt;')}</p>` : ''}
      ${company?.email ? `<p>Email: ${String(company.email).replace(/</g, '&lt;')}</p>` : ''}
    </div>
    <div class="gst-print-vdiv"></div>
    <div class="gst-print-billto">
      <h3>${(party?.name || 'Customer').replace(/</g, '&lt;')}</h3>
      ${partyAddr ? `<p>${partyAddr.replace(/</g, '&lt;')}</p>` : ''}
      ${party?.gstin ? `<p>GSTIN: ${String(party.gstin).replace(/</g, '&lt;')}</p>` : ''}
      ${party?.phone ? `<p>Phone: ${String(party.phone).replace(/</g, '&lt;')}</p>` : ''}
    </div>
  </div>
  <hr class="gst-print-hr">
  <table class="gst-print-table">
    <thead><tr><th class="gst-print-num">Sr</th><th>Goods &amp; Service Description</th><th class="gst-print-num">HSN</th><th class="gst-print-num">Rate/price</th><th class="gst-print-num">Quantity</th><th class="gst-print-num">Taxable</th><th class="gst-print-gst">GST</th><th class="gst-print-num">Total</th></tr></thead>
    <tbody>${itemsHtml}</tbody>
  </table>
  <div class="gst-print-totals">
    <table class="gst-print-totals-table">
      <thead><tr><th>Particulars</th><th>Amount (₹)</th></tr></thead>
      <tbody>
        <tr><td>Sub Total</td><td class="gst-print-num">₹ ${subtotal.toFixed(2)}</td></tr>
        ${cgst > 0 ? `<tr><td>CGST</td><td class="gst-print-num">₹ ${cgst.toFixed(2)}</td></tr>` : ''}
        ${sgst > 0 ? `<tr><td>SGST</td><td class="gst-print-num">₹ ${sgst.toFixed(2)}</td></tr>` : ''}
        ${igst > 0 ? `<tr><td>IGST</td><td class="gst-print-num">₹ ${igst.toFixed(2)}</td></tr>` : ''}
        <tr><td>Freight / Packing</td><td class="gst-print-num">₹ 0.00</td></tr>
        ${discount > 0 ? `<tr><td>Discount</td><td class="gst-print-num">₹ ${discount.toFixed(2)}</td></tr>` : ''}
        <tr><td>Received Amount</td><td class="gst-print-num">₹ ${received.toFixed(2)}</td></tr>
        <tr><td>Balance Amount</td><td class="gst-print-num">₹ ${balance.toFixed(2)}</td></tr>
        <tr><td class="gst-print-grand">GRAND TOTAL</td><td class="gst-print-num gst-print-grand">₹ ${total.toFixed(2)}</td></tr>
      </tbody>
    </table>
  </div>
  </div>
  <div class="gst-print-page-end">
    <div class="gst-print-words"><strong>Invoice Total in Word:</strong><br>${amountWords.replace(/</g, '&lt;')}</div>
    <div class="gst-print-bottom">
      <div class="gst-print-bottom-left">
        <div class="gst-print-bank">
          <strong>Our Bank Details</strong><br>
          Bank Name: ${String(bankName).replace(/</g, '&lt;')}<br>Account Holder Name: ${String(accountHolder).replace(/</g, '&lt;')}<br>Account No: ${String(accountNo).replace(/</g, '&lt;')}<br>IFSC Code: ${String(ifsc).replace(/</g, '&lt;')}
        </div>
        <div class="gst-print-qr-payment">
          <div class="gst-print-qr-box">${qrDataUrl ? `<img src="${String(qrDataUrl).replace(/"/g, '&quot;')}" alt="QR">` : ''}</div>
          <div class="gst-print-qr-caption">Scan QR for payment</div>
        </div>
      </div>
      <div class="gst-print-bottom-right">
        <div class="gst-print-terms">
          <strong>Terms &amp; Conditions</strong><br>
          Subject to local jurisdiction.<br>Interest applicable if delayed payment.<br>Goods once sold will not be taken back.
        </div>
        <div class="gst-print-declare">
          <strong>Declaration:</strong><br>
          FOR ${companyName}<br>
          <div class="gst-print-sign">Authorized Signatory</div>
        </div>
      </div>
    </div>
    <hr class="gst-print-bottom-margin-line" />
    <div class="gst-print-footer">Thank You For Your Business With Us!</div>
  </div>
</div>
${hidePrintButton ? '' : `<div class="no-print" style="margin-top:20px;text-align:center"><button onclick="window.print()" style="padding:10px 24px;font-size:14px;cursor:pointer;background:#1e40af;color:white;border:none;border-radius:6px">Print</button></div>`}
</body></html>`;
}

function buildPrintBillHTML(company, invoice, party, logoDataUrl, hidePrintButton) {
  const shopAddr = [company?.address, company?.city, company?.state, company?.pincode].filter(Boolean).join(', ');
  const partyAddr = [party?.address, party?.state].filter(Boolean).join(', ');
  const itemsHtml = (invoice.items || []).map((it, idx) => {
    const taxAmt = (it.cgst_amount || 0) + (it.sgst_amount || 0) + (it.igst_amount || 0);
    const gstRate = it.gst_rate ?? 0;
    const taxCol = gstRate > 0 ? `₹ ${taxAmt.toFixed(2)} (${gstRate}%)` : `₹ ${taxAmt.toFixed(2)}`;
    const descHtml = (it.description || '').trim() ? `<div class="invoice-item-desc">${(it.description || '').replace(/</g, '&lt;')}</div>` : '';
    return `<tr><td class="invoice-srno">${idx + 1}</td><td>${(it.item_name || '').replace(/</g, '&lt;')}${descHtml}</td><td>${(it.hsn_code || '').replace(/</g, '&lt;')}</td><td>${it.quantity}</td><td>₹ ${(it.rate ?? 0).toFixed(2)}</td><td>${taxCol}</td><td>₹ ${(it.total_amount ?? 0).toFixed(2)}</td></tr>`;
  }).join('');
  const logoHtml = logoDataUrl ? `<img src="${String(logoDataUrl).replace(/"/g, '&quot;')}" alt="Logo">` : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice ${(invoice.invoice_no || '').replace(/</g, '&lt;')}</title>
<style>
@page{size:A4;margin:15mm}
*{box-sizing:border-box}
body{font-family:'Segoe UI',sans-serif;font-size:11px;margin:0;padding:20px;max-width:210mm;margin:0 auto;color:#222}
.print-header{position:relative;text-align:center;margin-bottom:20px;padding-bottom:15px;border-bottom:1px solid #ccc}
.print-header .print-title-center{margin:0;font-size:22px;font-weight:700}
.print-original-box{display:inline-block;border:1px solid #333;padding:4px 10px;font-size:9px;font-weight:600;margin-top:8px;letter-spacing:0.5px}
.print-logo-wrap{position:absolute;top:0;right:0}
.print-logo-wrap img{max-height:60px;display:block}
.print-header-meta{display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding:0 20px}
.print-body{display:flex;align-items:stretch;gap:0;margin-bottom:25px}
.print-shop{flex:1;min-width:0;padding-right:20px}
.print-divider{width:1px;background:#999;min-height:60px;flex-shrink:0}
.print-billto{flex:1;min-width:0;padding-left:20px}
.print-date-wrap{text-align:right}
.print-meta-box{display:inline-block;border:1px solid #333;padding:3px 8px;font-size:10px;font-weight:600;text-align:center}
.print-shop h3,.print-billto h3{margin:0 0 8px 0;font-size:12px;color:#444}
.print-shop p,.print-billto p{margin:4px 0;line-height:1.4}
table{width:100%;border-collapse:collapse;font-size:10px}
th,td{border:1px solid #333;padding:6px 8px;text-align:left}
th{background:#f0f0f0;font-weight:600;text-align:center}
.invoice-srno{text-align:center;width:3em}
td{vertical-align:top}
.invoice-item-desc{font-size:10px;color:#6b7280;margin-top:2px}
.totals{margin-top:15px;text-align:right;font-size:12px}
.totals p{margin:4px 0}
.amount-words{margin-top:20px;font-size:10px;font-style:italic}
.sign{text-align:right;margin-top:40px;font-size:11px}
@media print{body{padding:0}.no-print{display:none!important}}
</style></head><body>
<div class="print-header">
  ${logoHtml ? `<div class="print-logo-wrap">${logoHtml}</div>` : ''}
  <h1 class="print-title-center">TAX INVOICE</h1>
  <div class="print-original-box">ORIGINAL FOR RECIPIENT</div>
  <div class="print-header-meta">
    <div class="print-meta-box">Invoice No: ${(invoice.invoice_no || '').replace(/</g, '&lt;')}</div>
    <div class="print-meta-box">Date: ${(invoice.invoice_date || '').replace(/</g, '&lt;')}</div>
  </div>
</div>
<div class="print-body">
  <div class="print-shop">
    <h3>${(company?.name || '').replace(/</g, '&lt;')}</h3>
    <p>${(shopAddr || 'Address').replace(/</g, '&lt;')}</p>
    ${company?.phone ? `<p>Phone: ${String(company.phone).replace(/</g, '&lt;')}</p>` : ''}
    ${company?.gstin ? `<p>GSTIN: ${String(company.gstin).replace(/</g, '&lt;')}</p>` : ''}
  </div>
  <div class="print-divider"></div>
  <div class="print-billto">
    <h3>Bill To</h3>
    <p><strong>${(party?.name || '').replace(/</g, '&lt;')}</strong></p>
    ${partyAddr ? `<p>${partyAddr.replace(/</g, '&lt;')}</p>` : ''}
    ${party?.gstin ? `<p>GSTIN: ${String(party.gstin).replace(/</g, '&lt;')}</p>` : ''}
    ${party?.phone ? `<p>Phone: ${String(party.phone).replace(/</g, '&lt;')}</p>` : ''}
  </div>
</div>
<table>
  <thead><tr><th>Sr.No</th><th>Item</th><th>HSN</th><th>Qty</th><th>Rate</th><th>Tax</th><th>Amount</th></tr></thead>
  <tbody>${itemsHtml}</tbody>
</table>
<div class="totals">
  <p>Subtotal: ₹ ${(invoice.subtotal ?? 0).toFixed(2)}</p>
  ${(function(){
    let cgstDisp = invoice.cgst_amount || 0;
    let sgstDisp = invoice.sgst_amount || 0;
    const igst = invoice.igst_amount || 0;
    if (igst > 0 && cgstDisp === 0 && sgstDisp === 0) {
      cgstDisp = Math.round(igst * 50) / 100;
      sgstDisp = igst - cgstDisp;
    }
    let html = '';
    if (cgstDisp > 0) html += `<p>CGST: ₹ ${cgstDisp.toFixed(2)}</p>`;
    if (sgstDisp > 0) html += `<p>SGST: ₹ ${sgstDisp.toFixed(2)}</p>`;
    return html;
  })()}
  <p><strong>Grand Total: ₹ ${(invoice.total_amount ?? 0).toFixed(2)}</strong></p>
  <p><strong>Received Amount: ₹ ${(invoice.received_amount ?? invoice.receivedAmount ?? 0).toFixed(2)}</strong></p>
  <p><strong>Balance Amount: ₹ ${(invoice.balance_amount ?? invoice.balanceAmount ?? Math.max(0, (invoice.total_amount ?? 0) - (invoice.received_amount ?? invoice.receivedAmount ?? 0))).toFixed(2)}</strong></p>
</div>
<div class="amount-words">Amount in Words: ${(invoice.amount_in_words || '').replace(/</g, '&lt;')}</div>
<div class="sign">Authorized Signatory</div>
${hidePrintButton ? '' : `<div class="no-print" style="margin-top:30px;text-align:center">
  <button onclick="window.print()" style="padding:10px 24px;font-size:14px;cursor:pointer;background:#1e40af;color:white;border:none;border-radius:6px">Print</button>
</div>`}
</body></html>`;
}

function base64ToBlob(base64, type) {
  const binary = atob(base64);
  const arr = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
  return new Blob([arr], { type });
}

function addToCart(item) {
  const existing = cartItems.find(c => c.itemId === item.id);
  const stock = item.current_stock ?? 0;
  if (existing) {
    if (existing.quantity >= stock) { window.showSnackbar('Insufficient stock', 'error'); return; }
    existing.quantity += 1;
  } else {
    if (stock < 1) { window.showSnackbar('Insufficient stock', 'error'); return; }
    const taxableRate = getTaxableRateFromSellingPrice(item.selling_price, item.gst_rate);
    cartItems.push({
      itemId: item.id,
      item_name: item.name,
      item_code: item.item_code || '',
      hsn_code: item.hsn_code || '9983',
      rate: taxableRate,
      gstRate: item.gst_rate || 0,
      quantity: 1,
      description: ''
    });
  }
  updateCartUI();
}

function getTaxableRateFromSellingPrice(sellingPrice, gstRate) {
  const sp = parseFloat(sellingPrice) || 0;
  const rate = parseFloat(gstRate) || 0;
  if (rate <= 0) return sp;
  return Math.round((sp / (1 + rate / 100)) * 100) / 100;
}

function calcLineAmount(qty, rate, gstRate) {
  const taxable = qty * rate;
  const tax = taxable * (gstRate || 0) / 100;
  return taxable + tax;
}

function getRateFromAmount(amount, qty, gstRate) {
  const amt = parseFloat(amount) || 0;
  const g = parseFloat(gstRate) || 0;
  const q = parseFloat(qty) || 1;
  if (amt <= 0 || q <= 0) return 0;
  if (g <= 0) return Math.round((amt / q) * 100) / 100;
  const taxable = amt / (1 + g / 100);
  return Math.round((taxable / q) * 100) / 100;
}

const CART_INPUT_BASE_WIDTH = 72; // same as discount textbox

function adjustCartInputWidth(inp) {
  if (!inp || !inp.matches) return;
  if (!inp.matches('.billing-cart-hsn, .cart-price, .billing-qty-input, .cart-amount')) return;
  const val = String(inp.value ?? inp.placeholder ?? '');
  const len = Math.max(val.length, 4);
  const w = Math.max(CART_INPUT_BASE_WIDTH, (len + 1) * 8 + 24);
  inp.style.width = w + 'px';
  inp.style.minWidth = CART_INPUT_BASE_WIDTH + 'px';
}

function updateCartUI() {
  const container = document.getElementById('cart-items');
  const summary = document.getElementById('cart-summary');
  if (!container) return;

  if (cartItems.length === 0) {
    container.innerHTML = '<div class="billing-cart-empty-state"><p class="billing-cart-empty">No items added to the cart</p></div>';
    if (summary) summary.innerHTML = '';
    return;
  }

  const discountVal = document.getElementById('billing-discount-input')
    ? (parseFloat(document.getElementById('billing-discount-input').value) || 0)
    : 0;
  const discountDisplay = discountVal === 0 ? '' : (Number(discountVal) === Math.floor(discountVal) ? String(Math.round(discountVal)) : Number(discountVal).toFixed(2));

  container.innerHTML = `
    <div class="billing-cart-table-wrap">
      <table class="billing-cart-table">
        <thead><tr><th class="billing-cart-th-name">Item Name</th><th class="billing-cart-th-hsn">HSN/SAC</th><th class="billing-cart-th-num">Price</th><th class="billing-cart-th-num">Qty</th><th class="billing-cart-th-num">Tax</th><th class="billing-cart-th-num">Amount</th><th class="billing-cart-th-actions"></th></tr></thead>
        <tbody>
          ${cartItems.map((c, i) => {
            const taxable = c.quantity * c.rate;
            const taxAmt = taxable * (c.gstRate || 0) / 100;
            const amount = calcLineAmount(c.quantity, c.rate, c.gstRate);
            return `
            <tr class="billing-cart-row">
              <td class="billing-cart-item-cell">
                <div class="billing-cart-item-name">${(c.item_name || '').replace(/</g, '&lt;')}</div>
                <input type="text" class="billing-cart-input cart-desc billing-cart-desc-input" data-index="${i}" value="${(c.description || '').replace(/"/g, '&quot;')}" placeholder="Serial, note..." title="Serial no / Note">
              </td>
              <td><input type="text" class="billing-cart-input billing-cart-hsn cart-hsn" data-index="${i}" value="${(c.hsn_code || '9983').replace(/"/g, '&quot;')}" title="Edit HSN/SAC"></td>
              <td class="billing-cart-num"><input type="number" class="billing-cart-input cart-price" data-index="${i}" value="${(c.rate ?? 0)}" min="0" step="0.01" title="Edit Price"></td>
              <td class="billing-cart-num"><input type="number" class="billing-cart-input cart-qty billing-qty-input" data-index="${i}" value="${c.quantity}" min="0.01" step="0.01" title="Qty"></td>
              <td class="billing-cart-num billing-cart-tax">₹ ${taxAmt.toFixed(2)} (${(c.gstRate || 0)}%)</td>
              <td class="billing-cart-num"><input type="number" class="billing-cart-input cart-amount billing-cart-total" data-index="${i}" value="${amount.toFixed(2)}" min="0" step="0.01" title="Amount"></td>
              <td class="billing-cart-actions-cell"><button type="button" class="billing-remove-btn remove-cart" data-index="${i}" title="Remove">🗑</button></td>
            </tr>
          `}).join('')}
        </tbody>
      </table>
    </div>
  `;

  const total = cartItems.reduce((s, c) => s + calcLineAmount(c.quantity, c.rate, c.gstRate), 0);
  const subtotal = cartItems.reduce((s, c) => s + (c.quantity * c.rate), 0);
  const totalGst = total - subtotal;
  const cgstAmt = Math.round((totalGst / 2) * 100) / 100;
  const sgstAmt = totalGst - cgstAmt;
  const grandTotal = Math.max(0, total - discountVal);
  const receivedInp = document.getElementById('billing-received-input');
  const receivedVal = receivedInp ? (parseFloat(receivedInp.value) || 0) : (window._editInvoiceReceivedAmount ?? 0);
  if (window._editInvoiceReceivedAmount != null && summary) window._editInvoiceReceivedAmount = null;
  const balanceAmt = Math.max(0, grandTotal - receivedVal);

  const isQuotation = (typeof currentDocumentType !== 'undefined' ? currentDocumentType : window._currentDocumentType) === 'quotation';
  const balanceClass = balanceAmt <= 0 ? 'billing-balance-paid' : 'billing-balance-pending';
  const receivedBalanceRows = isQuotation ? '' : `
        <div class="billing-payment-section">
          <div class="billing-summary-row billing-received-row">
            <label class="billing-summary-label" for="billing-received-input">Received Amount</label>
            <span class="billing-received-wrap">
              <label class="billing-pay-full-wrap" title="Pay full amount"><input type="checkbox" id="billing-received-full-checkbox" class="billing-received-full-cb" aria-label="Pay full amount"></label>
              <input type="number" id="billing-received-input" class="billing-received-input" value="${receivedVal}" min="0" step="0.01" placeholder="0">
            </span>
          </div>
          <div class="billing-summary-row billing-balance-row"><span class="billing-summary-label">Balance Amount</span><span id="billing-summary-balance" class="billing-balance-val ${balanceClass}">₹ ${balanceAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span></div>
        </div>`;

  if (summary) {
    summary.innerHTML = `
      <div class="billing-summary-rows">
        <div class="billing-summary-row"><span class="billing-summary-label">Subtotal</span><span id="billing-summary-subtotal" class="billing-summary-val">₹ ${subtotal.toFixed(2)}</span></div>
        <div class="billing-summary-row"><span class="billing-summary-label">CGST (9%)</span><span id="billing-summary-cgst" class="billing-summary-val">₹ ${cgstAmt.toFixed(2)}</span></div>
        <div class="billing-summary-row"><span class="billing-summary-label">SGST (9%)</span><span id="billing-summary-sgst" class="billing-summary-val">₹ ${sgstAmt.toFixed(2)}</span></div>
        <div class="billing-summary-row"><span class="billing-summary-label">Discount</span><input type="number" id="billing-discount-input" class="billing-discount-input" value="${discountDisplay}" min="0" step="0.01" placeholder="0"></div>
        <div class="billing-summary-divider"></div>
        <div class="billing-summary-row billing-total-row"><span class="billing-summary-label">Total</span><span id="billing-summary-grand" class="billing-grand-total-val">₹ ${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span></div>
        ${receivedBalanceRows}
      </div>
    `;
    document.getElementById('billing-discount-input')?.addEventListener('input', () => syncCartFromInputs());
    document.getElementById('billing-discount-input')?.addEventListener('change', () => syncCartFromInputs());
    if (!isQuotation) {
      document.getElementById('billing-received-input')?.addEventListener('input', () => syncCartFromInputs());
      document.getElementById('billing-received-input')?.addEventListener('change', () => syncCartFromInputs());
      document.getElementById('billing-received-full-checkbox')?.addEventListener('change', () => {
        const cb = document.getElementById('billing-received-full-checkbox');
        const inp = document.getElementById('billing-received-input');
        if (cb?.checked && inp) {
          const grandTotalRounded = (() => {
            const newTotal = cartItems.reduce((s, c) => s + calcLineAmount(c.quantity, c.rate, c.gstRate), 0);
            const discountVal = parseFloat(document.getElementById('billing-discount-input')?.value) || 0;
            return Math.round(Math.max(0, newTotal - discountVal) * 100) / 100;
          })();
          inp.classList.add('billing-received-autofill');
          inp.value = grandTotalRounded.toFixed(2);
          setTimeout(() => inp.classList.remove('billing-received-autofill'), 300);
        }
        syncCartFromInputs();
      });
    }
  }

  function syncCartFromInputs() {
    document.querySelectorAll('.cart-desc').forEach(inp => {
      const i = parseInt(inp.dataset.index, 10);
      if (cartItems[i]) cartItems[i].description = (inp.value || '').trim();
    });
    document.querySelectorAll('.cart-hsn').forEach(inp => {
      const i = parseInt(inp.dataset.index, 10);
      if (cartItems[i]) cartItems[i].hsn_code = inp.value.trim() || '9983';
    });
    document.querySelectorAll('.cart-qty').forEach(inp => {
      const i = parseInt(inp.dataset.index, 10);
      const v = parseFloat(inp.value);
      if (cartItems[i] && !isNaN(v) && v > 0) cartItems[i].quantity = v;
    });
    const lastEdited = window._cartLastEdited;
    if (lastEdited) window._cartLastEdited = null;
    container.querySelectorAll('.billing-cart-row').forEach((row, idx) => {
      const c = cartItems[idx];
      if (!c) return;
      const priceInput = row.querySelector('.cart-price');
      const amountInput = row.querySelector('.cart-amount');
      const qtyInput = row.querySelector('.cart-qty');
      const priceVal = priceInput ? parseFloat(priceInput.value) : NaN;
      const amountVal = amountInput ? parseFloat(amountInput.value) : NaN;
      const currentAmt = calcLineAmount(c.quantity, c.rate, c.gstRate);
      if (priceInput === document.activeElement && !isNaN(priceVal) && priceVal >= 0) {
        c.rate = priceVal;
      } else if (amountInput === document.activeElement && !isNaN(amountVal) && amountVal >= 0) {
        c.rate = getRateFromAmount(amountVal, c.quantity, c.gstRate || 0);
      } else if (qtyInput === document.activeElement && !isNaN(priceVal) && priceVal >= 0) {
        c.rate = priceVal;
      } else if (lastEdited && lastEdited.index === idx) {
        if (lastEdited.field === 'amount' && !isNaN(amountVal) && amountVal >= 0) {
          c.rate = getRateFromAmount(amountVal, c.quantity, c.gstRate || 0);
        } else if ((lastEdited.field === 'price' || lastEdited.field === 'qty') && !isNaN(priceVal) && priceVal >= 0) {
          c.rate = priceVal;
        }
      } else {
        if (!isNaN(amountVal) && amountVal >= 0 && Math.abs(amountVal - currentAmt) > 0.005) {
          c.rate = getRateFromAmount(amountVal, c.quantity, c.gstRate || 0);
        } else if (!isNaN(priceVal) && priceVal >= 0) {
          c.rate = priceVal;
        }
      }
    });
    const newTotal = cartItems.reduce((s, c) => s + calcLineAmount(c.quantity, c.rate, c.gstRate), 0);
    const newSubtotal = cartItems.reduce((s, c) => s + (c.quantity * c.rate), 0);
    const newTotalGst = newTotal - newSubtotal;
    const newCgst = Math.round((newTotalGst / 2) * 100) / 100;
    const newSgst = newTotalGst - newCgst;
    const discountVal = parseFloat(document.getElementById('billing-discount-input')?.value) || 0;
    const grandTotal = Math.max(0, newTotal - discountVal);
    const grandTotalRounded = Math.round(grandTotal * 100) / 100;
    const fullAmountCb = document.getElementById('billing-received-full-checkbox');
    const receivedInp = document.getElementById('billing-received-input');
    if (fullAmountCb?.checked && receivedInp) {
      receivedInp.value = grandTotalRounded.toFixed(2);
    }
    const receivedVal = receivedInp ? (parseFloat(receivedInp.value) || 0) : 0;
    const balanceAmt = Math.max(0, grandTotalRounded - receivedVal);
    container.querySelectorAll('.billing-cart-row').forEach((row, idx) => {
      const c = cartItems[idx];
      if (c) {
        const taxAmt = (c.quantity * c.rate) * (c.gstRate || 0) / 100;
        const amt = calcLineAmount(c.quantity, c.rate, c.gstRate);
        const taxCell = row.querySelector('.billing-cart-tax');
        const totalInput = row.querySelector('.cart-amount');
        const priceInput = row.querySelector('.cart-price');
        if (taxCell) taxCell.textContent = '₹ ' + taxAmt.toFixed(2) + ' (' + (c.gstRate || 0) + '%)';
        if (priceInput && priceInput !== document.activeElement) priceInput.value = c.rate.toFixed(2);
        if (totalInput && totalInput !== document.activeElement) totalInput.value = amt.toFixed(2);
      }
    });
    if (summary) {
      const subEl = document.getElementById('billing-summary-subtotal');
      const cgstEl = document.getElementById('billing-summary-cgst');
      const sgstEl = document.getElementById('billing-summary-sgst');
      const grandEl = document.getElementById('billing-summary-grand');
      const balanceEl = document.getElementById('billing-summary-balance');
      if (subEl) subEl.textContent = '₹ ' + newSubtotal.toFixed(2);
      if (cgstEl) cgstEl.textContent = '₹ ' + newCgst.toFixed(2);
      if (sgstEl) sgstEl.textContent = '₹ ' + newSgst.toFixed(2);
      if (grandEl) grandEl.textContent = '₹ ' + grandTotalRounded.toLocaleString('en-IN', { minimumFractionDigits: 2 });
      if (balanceEl) {
        balanceEl.textContent = '₹ ' + balanceAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 });
        balanceEl.className = 'billing-balance-val ' + (balanceAmt <= 0 ? 'billing-balance-paid' : 'billing-balance-pending');
      }
    }
  }

  function onCartInputBlur(e) {
    const inp = e.target;
    const i = parseInt(inp.dataset.index, 10);
    if (!isNaN(i)) {
      if (inp.classList.contains('cart-price')) window._cartLastEdited = { index: i, field: 'price' };
      else if (inp.classList.contains('cart-amount')) window._cartLastEdited = { index: i, field: 'amount' };
      else if (inp.classList.contains('billing-qty-input')) window._cartLastEdited = { index: i, field: 'qty' };
    }
    syncCartFromInputs();
  }
  document.querySelectorAll('.billing-cart-input').forEach(inp => {
    inp.addEventListener('input', syncCartFromInputs);
    inp.addEventListener('change', syncCartFromInputs);
    inp.addEventListener('blur', onCartInputBlur);
  });

  container.querySelectorAll('.billing-cart-hsn, .cart-price, .billing-qty-input, .cart-amount').forEach(inp => {
    adjustCartInputWidth(inp);
    inp.addEventListener('input', () => adjustCartInputWidth(inp));
    inp.addEventListener('change', () => adjustCartInputWidth(inp));
  });

  document.querySelectorAll('.remove-cart').forEach(btn => {
    btn.addEventListener('click', () => {
      cartItems.splice(parseInt(btn.dataset.index, 10), 1);
      updateCartUI();
    });
  });
}

function escapeBillingHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatBillingDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T12:00:00');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/** Today's date as YYYY-MM-DD in local time (matches reports "Today" filter) */
function getLocalDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function renderBillingList() {
  try {
    if (!window.ibms) return '<p class="error">App not ready. Please refresh.</p>';
    const filter = window.openBillingFilter != null ? window.openBillingFilter : (window._billingListFilter || '');
    if (window.openBillingFilter != null) {
      window._billingListFilter = window.openBillingFilter;
      window.openBillingFilter = null;
    }
    const cid = window.currentUser?.companyId;
    const [allInvoices, outstanding] = await Promise.all([
    window.ibms.getInvoices({ companyId: cid }),
    window.ibms.getOutstandingBalances(cid).catch(() => [])
  ]);
  const invoices = filter ? allInvoices.filter(i => (i.invoice_type || 'Retail') === filter) : allInvoices;

  const totalSales = allInvoices.reduce((s, i) => s + (i.total_amount ?? 0), 0);
  const gstInvoices = allInvoices.filter(i => i.invoice_type === 'GST');
  const retailInvoices = allInvoices.filter(i => i.invoice_type === 'Retail');
  const gstSales = gstInvoices.reduce((s, i) => s + (i.total_amount ?? 0), 0);
  const retailSales = retailInvoices.reduce((s, i) => s + (i.total_amount ?? 0), 0);
  const pendingAmount = outstanding.reduce((s, o) => s + (o.balance ?? 0), 0);

  const INVOICES_PER_PAGE = getListPerPage();
  const today = new Date().toISOString().split('T')[0];
  const firstOfYear = new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
  window._billingListInvoices = allInvoices;
  window._billingListFilter = filter;
  const totalPages = Math.max(1, Math.ceil(invoices.length / INVOICES_PER_PAGE));
  const pageInvoices = invoices.slice(0, INVOICES_PER_PAGE);

  return `
    <div class="billing-list-page">
      <div class="billing-list-first-row" id="billing-list-summary-cards">
        <div class="billing-list-header">
          <h1 class="billing-list-title">Billing List</h1>
          <p class="billing-list-subtitle">Manage all created invoices</p>
        </div>
        <a href="#" data-page="billing" class="billing-list-btn-new">+ New Invoice</a>
        <div class="billing-list-summary-card">
          <div class="billing-list-summary-icon billing-list-icon-sales">💰</div>
          <div>
            <span class="billing-list-summary-label">Total Sales</span>
            <span class="billing-list-summary-value" id="billing-total-sales">₹ ${totalSales.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
        <div class="billing-list-summary-card">
          <div class="billing-list-summary-icon billing-list-icon-gst">📋</div>
          <div>
            <span class="billing-list-summary-label">GST Sales</span>
            <span class="billing-list-summary-value" id="billing-gst-sales">₹ ${gstSales.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
        <div class="billing-list-summary-card">
          <div class="billing-list-summary-icon billing-list-icon-retail">🛒</div>
          <div>
            <span class="billing-list-summary-label">Retail Sales</span>
            <span class="billing-list-summary-value" id="billing-retail-sales">₹ ${retailSales.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
        <div class="billing-list-summary-card">
          <div class="billing-list-summary-icon billing-list-icon-pending">⏳</div>
          <div>
            <span class="billing-list-summary-label">Pending Amount</span>
            <span class="billing-list-summary-value" id="billing-pending-amount">₹ ${pendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
      </div>

      <div class="billing-list-filter-card">
        <div class="billing-list-filter-row">
          <div class="billing-list-search-wrap">
            <span class="billing-list-search-icon">🔍</span>
            <input type="text" id="billing-list-search" class="billing-list-search-input" placeholder="Search by Invoice No, Party Name..." autocomplete="off">
          </div>
          <div class="billing-list-filter-pills">
            <button type="button" class="billing-list-pill ${!filter ? 'active' : ''}" data-filter="">All</button>
            <button type="button" class="billing-list-pill ${filter === 'GST' ? 'active' : ''}" data-filter="GST">GST</button>
            <button type="button" class="billing-list-pill ${filter === 'Retail' ? 'active' : ''}" data-filter="Retail">Retail</button>
          </div>
          <div class="billing-list-date-wrap">
            <input type="date" id="billing-list-from" class="billing-list-date-input" value="${firstOfYear}" min="1900-01-01" max="2099-12-31" title="From date">
            <span class="billing-list-date-sep">–</span>
            <input type="date" id="billing-list-to" class="billing-list-date-input" value="${today}" min="1900-01-01" max="2099-12-31" title="To date">
          </div>
          <div class="billing-list-export-wrap">
            <button type="button" class="billing-list-btn-export" id="billing-export-excel" title="Download Excel">⬇ Download Excel</button>
            <button type="button" class="billing-list-btn-export" id="billing-export-pdf" title="Download PDF">⬇ Download PDF</button>
          </div>
        </div>
      </div>

      <div class="billing-list-table-card" id="billing-list-table-card">
        <div class="billing-list-table-wrap" id="billing-list-table-wrap">
          ${invoices.length === 0 ? `
            <div class="billing-list-empty" id="billing-list-empty">
              <div class="billing-list-empty-icon">📄</div>
              <p class="billing-list-empty-title">No invoices created yet</p>
              <p class="billing-list-empty-hint">Create your first invoice to get started</p>
              <a href="#" data-page="billing" class="billing-list-btn-empty">Create Invoice</a>
            </div>
          ` : `
            <table class="billing-list-table" id="billing-list-table">
              <thead>
                <tr>
                  <th>Invoice No</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Party Name</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Balance Due</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="billing-list-tbody">
                ${pageInvoices.map((i, idx) => {
                  const type = i.invoice_type || 'Retail';
                  const total = parseFloat(i.total_amount) || 0;
                  const received = parseFloat(i.received_amount) || 0;
                  const balance = (i.balance_amount != null && i.balance_amount !== '') ? parseFloat(i.balance_amount) : Math.max(0, total - received);
                  let status = 'Paid';
                  let statusClass = 'paid';
                  if (balance > 0) {
                    status = received > 0 ? 'Partially Paid' : 'Unpaid';
                    statusClass = received > 0 ? 'partial' : 'unpaid';
                  }
                  const balanceDueHtml = balance > 0 ? `₹ ${balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—';
                  return `
                  <tr class="billing-list-row" data-id="${i.id}" data-invoice-no="${escapeBillingHtml(i.invoice_no || '')}" data-party="${escapeBillingHtml(i.party_name || '')}" data-amount="${i.total_amount ?? 0}">
                    <td><a href="#" class="billing-list-invoice-link btn-invoice-view" data-id="${i.id}">${escapeBillingHtml(i.invoice_no || '')}</a></td>
                    <td>${formatBillingDate(i.invoice_date)}</td>
                    <td><span class="billing-list-badge billing-list-badge-${type.toLowerCase()}">${type}</span></td>
                    <td class="billing-list-party" title="${escapeBillingHtml(i.party_name || '')}">${escapeBillingHtml(i.party_name || '—')}</td>
                    <td class="billing-list-amount">₹ ${(i.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    <td><span class="billing-list-status billing-list-status-${statusClass}">${status}</span></td>
                    <td class="billing-list-balance-due">${balanceDueHtml}</td>
                    <td>
                      <div class="billing-list-actions">
                        <button type="button" class="billing-list-action-btn btn-invoice-view" data-id="${i.id}" title="View">👁</button>
                        <button type="button" class="billing-list-action-btn btn-invoice-edit" data-id="${i.id}" title="Edit">✏</button>
                        <button type="button" class="billing-list-action-btn btn-invoice-print" data-id="${i.id}" title="Print">🖨</button>
                        <button type="button" class="billing-list-action-btn billing-list-action-delete btn-invoice-delete" data-id="${i.id}" data-no="${escapeBillingHtml(i.invoice_no || '')}" title="Delete">🗑</button>
                      </div>
                    </td>
                  </tr>
                `}).join('')}
              </tbody>
            </table>
          `}
        </div>
        ${invoices.length > 0 ? `
          <div class="billing-list-pagination" id="billing-list-pagination">
            <span class="billing-list-pagination-info">Showing 1–${Math.min(INVOICES_PER_PAGE, invoices.length)} of ${invoices.length} invoices</span>
            ${totalPages > 1 ? `
              <div class="billing-list-pagination-right">
                <span class="billing-list-pagination-pages">Page 1 of ${totalPages}</span>
                <div class="billing-list-pagination-controls">
                  <button type="button" class="billing-list-pagination-btn billing-list-prev" aria-label="Previous page" ${1 === 1 ? 'disabled' : ''}>←</button>
                  <button type="button" class="billing-list-pagination-btn billing-list-next" aria-label="Next page" ${1 >= totalPages ? 'disabled' : ''}>→</button>
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
    </div>

    <div id="invoice-detail-modal" class="modal hidden">
      <div class="modal-backdrop" id="invoice-detail-backdrop"></div>
      <div class="modal-content invoice-detail-modal-content" style="width: 820px; max-width: 95vw; min-height: 600px; max-height: calc(95vh - 40px); overflow-y: auto; display: flex; flex-direction: column;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h3 id="invoice-detail-title" style="margin: 0;">Edit Invoice</h3>
          <button type="button" class="btn-modal-close" id="btn-invoice-detail-close" title="Close">×</button>
        </div>
        <div id="invoice-detail-body" style="flex: 1; min-height: 0;"></div>
        <div class="invoice-detail-modal-actions" style="margin-top: auto; padding-top: 1.5rem; display: flex; justify-content: center; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
          <button type="button" class="btn btn-primary" id="btn-invoice-detail-update">Update Invoice</button>
          <button type="button" class="btn btn-danger" id="btn-invoice-detail-cancel">Cancel</button>
        </div>
      </div>
    </div>
    <div id="invoice-view-modal" class="modal hidden">
      <div class="modal-backdrop" id="invoice-view-backdrop"></div>
      <div class="modal-content invoice-view-content">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
          <h3 style="margin:0;">Bill Preview</h3>
          <button type="button" class="btn-modal-close" id="btn-invoice-view-close" title="Close">×</button>
        </div>
        <div id="invoice-view-body" class="invoice-view-body"></div>
        <div style="margin-top:0.75rem;">
          <button type="button" class="btn btn-primary" id="btn-invoice-view-print">Save as PDF</button>
        </div>
      </div>
    </div>
  `;
  } catch (err) {
    console.error('renderBillingList error:', err);
    return `<p class="error">Billing List error: ${(err && err.message) || err}. Please refresh.</p>`;
  }
}

async function handleBillingListDelete(id, invNo) {
  const confirmed = await window.showDeleteConfirm({
    title: 'Delete Invoice',
    message: `Do you want to delete invoice ${invNo || id}?`,
    confirmLabel: 'Delete'
  });
  if (!confirmed) return;
  const cu = (typeof currentUser !== 'undefined' ? currentUser : window.currentUser) || {};
  const r = await window.ibms.cancelInvoice(id, cu?.id, false, cu?.companyId);
  if (r?.success) {
    window._billingListInvoices = (window._billingListInvoices || []).filter(i => i.id !== id);
    updateBillingListTable();
    window.showSnackbar('Invoice deleted', 'success');
  } else {
    window.showSnackbar(r?.error || 'Failed to delete invoice', 'error');
  }
}

function filterBillingListInvoices(invoices, search, typeFilter, fromDate, toDate) {
  let list = invoices || [];
  if (typeFilter) list = list.filter(i => (i.invoice_type || 'Retail') === typeFilter);
  if (fromDate) list = list.filter(i => (i.invoice_date || '') >= fromDate);
  if (toDate) list = list.filter(i => (i.invoice_date || '') <= toDate);
  if (search) {
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(i => {
        const no = (i.invoice_no || '').toLowerCase();
        const party = (i.party_name || '').toLowerCase();
        const amt = String(i.total_amount ?? '').toLowerCase();
        return no.includes(q) || party.includes(q) || amt.includes(q);
      });
    }
  }
  return list;
}

function updateBillingListTable() {
  const all = window._billingListInvoices || [];
  const search = document.getElementById('billing-list-search')?.value || '';
  const typeFilter = document.querySelector('.billing-list-pill.active')?.dataset?.filter || '';
  const fromDate = document.getElementById('billing-list-from')?.value || '';
  const toDate = document.getElementById('billing-list-to')?.value || '';
  const filtered = filterBillingListInvoices(all, search, typeFilter, fromDate, toDate);
  const PER_PAGE = getListPerPage();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, window._billingListPage || 1));
  window._billingListPage = page;
  const start = (page - 1) * PER_PAGE;
  const pageInvoices = filtered.slice(start, start + PER_PAGE);

  const wrap = document.getElementById('billing-list-table-wrap');
  const empty = document.getElementById('billing-list-empty');
  const table = document.getElementById('billing-list-table');
  let tbody = document.getElementById('billing-list-tbody');
  const pagination = document.getElementById('billing-list-pagination');

  if (!wrap) return;

  if (filtered.length === 0) {
    if (table) table.classList.add('hidden');
    if (empty) {
      empty.classList.remove('hidden');
      empty.querySelector('.billing-list-empty-title').textContent = all.length === 0 ? 'No invoices created yet' : 'No invoices match your filters';
    } else {
      wrap.innerHTML = `
        <div class="billing-list-empty" id="billing-list-empty">
          <div class="billing-list-empty-icon">📄</div>
          <p class="billing-list-empty-title">${all.length === 0 ? 'No invoices created yet' : 'No invoices match your filters'}</p>
          <p class="billing-list-empty-hint">${all.length === 0 ? 'Create your first invoice to get started' : 'Try adjusting your search or filters'}</p>
          ${all.length === 0 ? '<a href="#" data-page="billing" class="billing-list-btn-empty">Create Invoice</a>' : ''}
        </div>
      `;
    }
    if (pagination) pagination.classList.add('hidden');
    return;
  }

  if (empty) empty.classList.add('hidden');
  if (table) table.classList.remove('hidden');

  const highlightMatch = (text, q) => {
    if (!q || !text) return escapeBillingHtml(text || '');
    const lower = String(text).toLowerCase();
    const idx = lower.indexOf(q.toLowerCase());
    if (idx < 0) return escapeBillingHtml(text);
    const before = escapeBillingHtml(text.slice(0, idx));
    const match = escapeBillingHtml(text.slice(idx, idx + q.length));
    const after = escapeBillingHtml(text.slice(idx + q.length));
    return `${before}<mark class="billing-list-search-highlight">${match}</mark>${after}`;
  };

  const rowsHtml = pageInvoices.map(i => {
      const type = i.invoice_type || 'Retail';
      const total = parseFloat(i.total_amount) || 0;
      const received = parseFloat(i.received_amount) || 0;
      const balance = (i.balance_amount != null && i.balance_amount !== '') ? parseFloat(i.balance_amount) : Math.max(0, total - received);
      let status = 'Paid';
      let statusClass = 'paid';
      if (balance > 0) {
        status = received > 0 ? 'Partially Paid' : 'Unpaid';
        statusClass = received > 0 ? 'partial' : 'unpaid';
      }
      const balanceDueHtml = balance > 0 ? `₹ ${balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—';
      const invNo = i.invoice_no || '';
      const party = i.party_name || '—';
      const invNoHtml = search ? highlightMatch(invNo, search) : escapeBillingHtml(invNo);
      const partyHtml = search ? highlightMatch(party, search) : escapeBillingHtml(party);
      return `
        <tr class="billing-list-row" data-id="${i.id}">
          <td><a href="#" class="billing-list-invoice-link btn-invoice-view" data-id="${i.id}">${invNoHtml}</a></td>
          <td>${formatBillingDate(i.invoice_date)}</td>
          <td><span class="billing-list-badge billing-list-badge-${type.toLowerCase()}">${type}</span></td>
          <td class="billing-list-party" title="${escapeBillingHtml(party)}">${partyHtml}</td>
          <td class="billing-list-amount">₹ ${(i.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td><span class="billing-list-status billing-list-status-${statusClass}">${status}</span></td>
          <td class="billing-list-balance-due">${balanceDueHtml}</td>
          <td>
            <div class="billing-list-actions">
              <button type="button" class="billing-list-action-btn btn-invoice-view" data-id="${i.id}" title="View">👁</button>
              <button type="button" class="billing-list-action-btn btn-invoice-edit" data-id="${i.id}" title="Edit">✏</button>
              <button type="button" class="billing-list-action-btn btn-invoice-print" data-id="${i.id}" title="Print">🖨</button>
              <button type="button" class="billing-list-action-btn billing-list-action-delete btn-invoice-delete" data-id="${i.id}" data-no="${escapeBillingHtml(invNo)}" title="Delete">🗑</button>
            </div>
          </td>
        </tr>
      `;
  }).join('');

  tbody = document.getElementById('billing-list-tbody');
  if (tbody) {
    tbody.innerHTML = rowsHtml;
  } else {
    wrap.innerHTML = `
      <table class="billing-list-table" id="billing-list-table">
        <thead>
          <tr>
            <th>Invoice No</th>
            <th>Date</th>
            <th>Type</th>
            <th>Party Name</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Balance Due</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="billing-list-tbody">${rowsHtml}</tbody>
      </table>
    `;
  }

  const end = Math.min(start + PER_PAGE, filtered.length);
  if (pagination) {
    pagination.classList.remove('hidden');
    pagination.innerHTML = `
      <span class="billing-list-pagination-info">Showing ${start + 1}–${end} of ${filtered.length} invoices</span>
      ${totalPages > 1 ? `
        <div class="billing-list-pagination-right">
          <span class="billing-list-pagination-pages">Page ${page} of ${totalPages}</span>
          <div class="billing-list-pagination-controls">
            <button type="button" class="billing-list-pagination-btn billing-list-prev" aria-label="Previous page" ${page <= 1 ? 'disabled' : ''}>←</button>
            <button type="button" class="billing-list-pagination-btn billing-list-next" aria-label="Next page" ${page >= totalPages ? 'disabled' : ''}>→</button>
          </div>
        </div>
      ` : ''}
    `;
  }
}

function initBillingListEvents() {
  if (window._searchOpenInvoiceId) {
    const id = window._searchOpenInvoiceId;
    window._searchOpenInvoiceId = null;
    setTimeout(() => openInvoiceView(id), 150);
  }
  if (window._openInvoiceIdOnBilling) {
    const id = window._openInvoiceIdOnBilling;
    window._openInvoiceIdOnBilling = null;
    setTimeout(() => openInvoiceView(id), 150);
  }
  if (window._downloadInvoicePDFId) {
    const id = window._downloadInvoicePDFId;
    window._downloadInvoicePDFId = null;
    setTimeout(() => saveInvoiceAsPDF(id), 200);
  }

  window._billingListPage = 1;

  document.getElementById('billing-list-search')?.addEventListener('input', () => {
    window._billingListPage = 1;
    updateBillingListTable();
  });
  document.getElementById('billing-list-from')?.addEventListener('change', () => {
    window._billingListPage = 1;
    updateBillingListTable();
  });
  document.getElementById('billing-list-to')?.addEventListener('change', () => {
    window._billingListPage = 1;
    updateBillingListTable();
  });

  document.querySelectorAll('.billing-list-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.billing-list-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      window._billingListPage = 1;
      updateBillingListTable();
    });
  });

  document.getElementById('billing-list-table-card')?.addEventListener('click', (e) => {
    const prevBtn = e.target.closest('.billing-list-prev');
    const nextBtn = e.target.closest('.billing-list-next');
    if (prevBtn && !prevBtn.disabled) {
      e.preventDefault();
      window._billingListPage = Math.max(1, (window._billingListPage || 1) - 1);
      updateBillingListTable();
    } else if (nextBtn && !nextBtn.disabled) {
      e.preventDefault();
      window._billingListPage = (window._billingListPage || 1) + 1;
      updateBillingListTable();
    }
  });

  updateBillingListTable();

  document.getElementById('billing-export-excel')?.addEventListener('click', async () => {
    const all = window._billingListInvoices || [];
    const search = document.getElementById('billing-list-search')?.value || '';
    const typeFilter = document.querySelector('.billing-list-pill.active')?.dataset?.filter || '';
    const fromDate = document.getElementById('billing-list-from')?.value || '';
    const toDate = document.getElementById('billing-list-to')?.value || '';
    const filtered = filterBillingListInvoices(all, search, typeFilter, fromDate, toDate);
    const exportData = filtered.map(i => ({
      'Invoice No': i.invoice_no,
      'Date': i.invoice_date,
      'Type': i.invoice_type || 'Retail',
      'Party': i.party_name || '',
      'Amount': i.total_amount ?? 0
    }));
    const filePath = await window.ibms.showSaveExcelDialog('billing_list_export.xlsx');
    if (!filePath) return;
    const r = await window.ibms.exportExcelToFile(exportData, filePath);
    if (r?.success) window.showSnackbar('Exported to ' + filePath, 'success');
    else window.showSnackbar(r?.error || 'Export failed', 'error');
  });

  document.getElementById('billing-export-pdf')?.addEventListener('click', async () => {
    window.showSnackbar('Use Print/Save as PDF on individual invoices for now', 'error');
  });

  document.getElementById('billing-list-table-wrap')?.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('.btn-invoice-view');
    const editBtn = e.target.closest('.btn-invoice-edit');
    const printBtn = e.target.closest('.btn-invoice-print');
    const deleteBtn = e.target.closest('.btn-invoice-delete');
    if (viewBtn) {
      e.preventDefault();
      openInvoiceView(parseInt(viewBtn.dataset.id, 10));
    } else if (editBtn) {
      e.preventDefault();
      e.stopPropagation();
      const editId = parseInt(editBtn.dataset.id, 10);
      window.editInvoiceId = editId;
      window.navigateTo('billing');
    } else if (printBtn) {
      e.preventDefault();
      saveInvoiceAsPDF(parseInt(printBtn.dataset.id, 10));
    } else if (deleteBtn) {
      e.preventDefault();
      e.stopPropagation();
      handleBillingListDelete(parseInt(deleteBtn.dataset.id, 10), deleteBtn.dataset.no || '');
    }
  });

  window.openBillingListEditModal = async function(id) {
    const cid = window.currentUser?.companyId;
    const [invoice, parties, allItems] = await Promise.all([window.ibms.getInvoiceById(id, cid), window.ibms.getParties('Customer', cid), window.ibms.getItems(null, cid)]);
    if (!invoice) return;
      if (!invoice) return;
      const modal = document.getElementById('invoice-detail-modal');
      const body = document.getElementById('invoice-detail-body');
      const title = document.getElementById('invoice-detail-title');
      if (!modal || !body) return;
      title.textContent = `Edit Invoice ${invoice.invoice_no}`;
      const items = invoice.items || [];
      body.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
          <div class="form-group">
            <label>Invoice No</label>
            <input type="text" class="form-control" value="${(invoice.invoice_no || '').replace(/"/g, '&quot;')}" readonly>
          </div>
          <div class="form-group">
            <label>Date</label>
            <input type="date" id="modal-invoice-date" class="form-control" value="${invoice.invoice_date || ''}" min="1900-01-01" max="2099-12-31">
          </div>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
          <div class="form-group">
            <label>Party (Customer)</label>
            <select id="modal-party-select" class="form-control">
              ${(parties || []).map(p => `<option value="${p.id}" data-gstin="${(p.gstin || '').replace(/"/g, '&quot;')}" data-state="${(p.state || '').replace(/"/g, '&quot;')}" ${p.id === invoice.party_id ? 'selected' : ''}>${(p.name || '').replace(/</g, '&lt;')}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Invoice Type</label>
            <input type="text" id="modal-invoice-type" class="form-control" value="${(invoice.invoice_type || 'Retail').replace(/"/g, '&quot;')}" readonly style="background: #f1f5f9; cursor: not-allowed;">
          </div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 1rem; margin-bottom: 0.5rem;">
          <h4 style="margin: 0;">Items</h4>
          <div class="item-search-wrap" style="position: relative; width: 160px;">
            <input type="text" id="modal-add-item-input" class="form-control" placeholder="Add Item" autocomplete="off" style="padding: 0.35rem 0.5rem; font-size: 0.9rem; width: 100%;">
            <div id="modal-add-item-dropdown" class="item-search-dropdown hidden"></div>
          </div>
        </div>
        <div class="table-container" style="overflow-x: auto; max-height: 280px; overflow-y: auto;">
          <table class="table" style="font-size: 0.9rem;">
            <thead><tr><th>Sr.No</th><th>Item</th><th>HSN</th><th>Qty</th><th>Price (ex. tax)</th><th>Tax%</th><th>Amount</th><th></th></tr></thead>
            <tbody id="modal-items-tbody">
              ${items.map((it, i) => {
                const amt = calcLineAmount(it.quantity ?? 0, it.rate ?? 0, it.gst_rate ?? 0);
                return `<tr data-index="${i}">
                  <td style="text-align:center;width:3em">${i + 1}</td>
                  <td>
                    <div>${(it.item_name || '').replace(/</g, '&lt;')} (${(it.item_code || '').replace(/</g, '&lt;')})</div>
                    <input type="text" class="modal-item-desc form-control" data-index="${i}" value="${(it.description || '').replace(/"/g, '&quot;')}" placeholder="Serial, note..." style="margin-top:4px;width:100%;max-width:180px;padding:3px 6px;font-size:0.8rem;">
                  </td>
                  <td><input type="text" class="modal-item-hsn form-control" data-index="${i}" value="${(it.hsn_code || '9983').replace(/"/g, '&quot;')}" style="width:70px;padding:4px 6px;"></td>
                  <td><input type="number" class="modal-item-qty form-control" data-index="${i}" value="${it.quantity ?? 0}" min="0.01" step="0.01" style="width:60px;padding:4px 6px;"></td>
                  <td><input type="number" class="modal-item-rate form-control" data-index="${i}" value="${it.rate ?? 0}" min="0" step="0.01" style="width:95px;padding:4px 6px;"></td>
                  <td><input type="number" class="modal-item-tax form-control" data-index="${i}" value="${it.gst_rate ?? 0}" min="0" step="0.01" style="width:50px;padding:4px 6px;"></td>
                  <td><input type="number" class="modal-item-amount form-control" data-index="${i}" value="${amt.toFixed(2)}" min="0" step="0.01" style="width:95px;padding:4px 6px;" title="Edit Amount"></td>
                  <td><button type="button" class="btn btn-sm btn-danger modal-remove-item" data-index="${i}" title="Remove">×</button></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <p style="margin-top: 0.5rem; font-weight: 600; text-align: right;">Total: ₹ <span id="modal-total-amount">${(invoice.total_amount ?? 0).toFixed(2)}</span></p>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 1rem; padding-top: 1rem; border-top: 1px solid #e5e7eb;">
          <div class="form-group">
            <label>Received Amount</label>
            <input type="number" id="modal-received-amount" class="form-control" value="${(invoice.received_amount ?? invoice.receivedAmount ?? 0).toFixed(2)}" min="0" step="0.01" placeholder="0" style="width: 100%;">
          </div>
          <div class="form-group">
            <label>Balance Amount</label>
            <input type="number" id="modal-balance-amount" class="form-control" value="${(invoice.balance_amount ?? invoice.balanceAmount ?? Math.max(0, (invoice.total_amount ?? 0) - (invoice.received_amount ?? invoice.receivedAmount ?? 0))).toFixed(2)}" min="0" step="0.01" placeholder="0" style="width: 100%;">
          </div>
        </div>
      `;
      modal.classList.remove('hidden');

      const addItemInput = document.getElementById('modal-add-item-input');
      const addItemDropdown = document.getElementById('modal-add-item-dropdown');
      let _modalHighlightIdx = -1;
      let _modalBlurTimer = null;

      function filterModalItems(q) {
        const qq = (q || '').trim().toLowerCase();
        if (!qq) return allItems || [];
        return (allItems || []).filter(it => {
          const code = (it.item_code || '').toLowerCase();
          const name = (it.name || '').toLowerCase();
          const barcode = (it.barcode || '').toLowerCase();
          return code.includes(qq) || name.includes(qq) || barcode.includes(qq);
        });
      }

      function renderModalAddDropdown(items) {
        if (!addItemDropdown) return;
        if (!items || items.length === 0) {
          addItemDropdown.innerHTML = '<div class="item-search-option no-match">No items found</div>';
          addItemDropdown.classList.remove('hidden');
          return;
        }
        addItemDropdown.innerHTML = items.map(it => `
          <div class="item-search-option" data-id="${it.id}">
            <span><span class="item-code">${(it.item_code || '').replace(/</g, '&lt;')}</span> - ${(it.name || '').replace(/</g, '&lt;')}</span>
            <span class="item-price">Stock: ${it.current_stock ?? 0}</span>
          </div>
        `).join('');
        addItemDropdown.classList.remove('hidden');
        _modalHighlightIdx = 0;
        addItemDropdown.querySelectorAll('.item-search-option:not(.no-match)').forEach((el, i) => {
          el.classList.toggle('highlighted', i === 0);
          el.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const id = parseInt(el.dataset.id, 10);
            const item = allItems?.find(it => it.id === id);
            if (item) addModalItem(item);
          });
        });
      }

      function addModalItem(item) {
        const existing = modalItems.find(m => m.item_id === item.id);
        if (existing) {
          existing.quantity += 1;
        } else {
          const taxableRate = getTaxableRateFromSellingPrice(item.selling_price, item.gst_rate);
          modalItems.push({
            item_id: item.id,
            item_name: item.name || '',
            item_code: item.item_code || '',
            quantity: 1,
            rate: taxableRate,
            gst_rate: item.gst_rate ?? 0,
            hsn_code: item.hsn_code || '9983',
            description: ''
          });
        }
        renderModalItems();
        recalcModalTotals();
        if (addItemInput) addItemInput.value = '';
        if (addItemDropdown) addItemDropdown.classList.add('hidden');
      }

      function showModalAddDropdown() {
        const q = addItemInput?.value?.trim() || '';
        const items = filterModalItems(q);
        renderModalAddDropdown(items);
      }

      function hideModalAddDropdown() {
        if (addItemDropdown) addItemDropdown.classList.add('hidden');
        _modalHighlightIdx = -1;
      }

      if (addItemInput) {
        addItemInput.addEventListener('focus', () => {
          clearTimeout(_modalBlurTimer);
          showModalAddDropdown();
        });
        addItemInput.addEventListener('input', () => showModalAddDropdown());
        addItemInput.addEventListener('blur', () => {
          _modalBlurTimer = setTimeout(hideModalAddDropdown, 200);
        });
        addItemInput.addEventListener('keydown', (e) => {
          const opts = addItemDropdown?.querySelectorAll('.item-search-option:not(.no-match)') || [];
          const visible = addItemDropdown && !addItemDropdown.classList.contains('hidden');
          if (e.key === 'Escape') {
            e.preventDefault();
            hideModalAddDropdown();
            return;
          }
          if (e.key === 'ArrowDown' && visible && opts.length) {
            e.preventDefault();
            _modalHighlightIdx = Math.min(_modalHighlightIdx + 1, opts.length - 1);
            opts.forEach((el, i) => el.classList.toggle('highlighted', i === _modalHighlightIdx));
            opts[_modalHighlightIdx]?.scrollIntoView({ block: 'nearest' });
            return;
          }
          if (e.key === 'ArrowUp' && visible && opts.length) {
            e.preventDefault();
            _modalHighlightIdx = Math.max(_modalHighlightIdx - 1, 0);
            opts.forEach((el, i) => el.classList.toggle('highlighted', i === _modalHighlightIdx));
            opts[_modalHighlightIdx]?.scrollIntoView({ block: 'nearest' });
            return;
          }
          if (e.key === 'Enter' && visible && opts.length) {
            e.preventDefault();
            const el = opts[_modalHighlightIdx];
            const id = el ? parseInt(el.dataset.id, 10) : null;
            const item = id ? allItems?.find(i => i.id === id) : null;
            if (item) addModalItem(item);
            return;
          }
        });
      }
      addItemDropdown?.addEventListener('mousedown', (e) => e.preventDefault());

      // Store editable data for modal
      let modalItems = items.map(it => ({
        item_id: it.item_id,
        item_name: it.item_name,
        item_code: it.item_code,
        quantity: parseFloat(it.quantity) || 0,
        rate: parseFloat(it.rate) || 0,
        gst_rate: parseFloat(it.gst_rate) || 0,
        hsn_code: it.hsn_code || '9983'
      }));

      function recalcModalTotals() {
        let total = 0;
        modalItems.forEach((it, i) => {
          const amt = calcLineAmount(it.quantity, it.rate, it.gst_rate);
          total += amt;
          const amtInp = body.querySelector(`.modal-item-amount[data-index="${i}"]`);
          if (amtInp) amtInp.value = amt.toFixed(2);
        });
        const totalEl = document.getElementById('modal-total-amount');
        if (totalEl) totalEl.textContent = total.toFixed(2);
        const receivedInp = document.getElementById('modal-received-amount');
        const balanceInp = document.getElementById('modal-balance-amount');
        if (receivedInp && balanceInp) {
          const received = parseFloat(receivedInp.value) || 0;
          balanceInp.value = Math.max(0, total - received).toFixed(2);
        }
      }

      function syncModalReceivedBalance() {
        const totalEl = document.getElementById('modal-total-amount');
        const receivedInp = document.getElementById('modal-received-amount');
        const balanceInp = document.getElementById('modal-balance-amount');
        if (!totalEl || !receivedInp || !balanceInp) return;
        const total = parseFloat(totalEl.textContent) || 0;
        const received = parseFloat(receivedInp.value) || 0;
        balanceInp.value = Math.max(0, total - received).toFixed(2);
      }

      function syncModalBalanceToReceived() {
        const totalEl = document.getElementById('modal-total-amount');
        const receivedInp = document.getElementById('modal-received-amount');
        const balanceInp = document.getElementById('modal-balance-amount');
        if (!totalEl || !receivedInp || !balanceInp) return;
        const total = parseFloat(totalEl.textContent) || 0;
        const balance = parseFloat(balanceInp.value) || 0;
        receivedInp.value = Math.max(0, total - balance).toFixed(2);
      }

      function syncModalRow(inp) {
        const i = parseInt(inp.dataset.index, 10);
        if (!modalItems[i]) return;
        const it = modalItems[i];
        if (inp.classList.contains('modal-item-desc')) it.description = (inp.value || '').trim();
        if (inp.classList.contains('modal-item-hsn')) it.hsn_code = inp.value.trim() || '9983';
        if (inp.classList.contains('modal-item-qty')) it.quantity = parseFloat(inp.value) || 0;
        if (inp.classList.contains('modal-item-rate')) it.rate = parseFloat(inp.value) || 0;
        if (inp.classList.contains('modal-item-tax')) it.gst_rate = parseFloat(inp.value) || 0;
        if (inp.classList.contains('modal-item-amount')) {
          const amtVal = parseFloat(inp.value);
          const amtFromRate = calcLineAmount(it.quantity, it.rate, it.gst_rate);
          if (!isNaN(amtVal) && amtVal >= 0 && Math.abs(amtVal - amtFromRate) > 0.005) {
            it.rate = getRateFromAmount(amtVal, it.quantity, it.gst_rate);
            const rateInp = inp.closest('tr')?.querySelector('.modal-item-rate');
            if (rateInp) rateInp.value = it.rate.toFixed(2);
          }
        }
        recalcModalTotals();
      }
      body.querySelectorAll('.modal-item-desc, .modal-item-hsn, .modal-item-qty, .modal-item-rate, .modal-item-tax, .modal-item-amount').forEach(inp => {
        const useChangeBlur = inp.classList.contains('modal-item-rate') || inp.classList.contains('modal-item-amount');
        if (useChangeBlur) {
          inp.addEventListener('change', () => syncModalRow(inp));
          inp.addEventListener('blur', () => syncModalRow(inp));
        } else {
          inp.addEventListener('input', () => syncModalRow(inp));
          inp.addEventListener('change', () => syncModalRow(inp));
        }
      });

      document.getElementById('modal-received-amount')?.addEventListener('input', syncModalReceivedBalance);
      document.getElementById('modal-received-amount')?.addEventListener('change', syncModalReceivedBalance);
      document.getElementById('modal-balance-amount')?.addEventListener('input', syncModalBalanceToReceived);
      document.getElementById('modal-balance-amount')?.addEventListener('change', syncModalBalanceToReceived);

      function renderModalItems() {
        const tbody = document.getElementById('modal-items-tbody');
        if (!tbody) return;
        tbody.innerHTML = modalItems.map((it, idx) => {
          const amt = calcLineAmount(it.quantity, it.rate, it.gst_rate);
          return `<tr data-index="${idx}">
            <td style="text-align:center;width:3em">${idx + 1}</td>
            <td>
              <div>${(it.item_name || '').replace(/</g, '&lt;')} (${(it.item_code || '').replace(/</g, '&lt;')})</div>
              <input type="text" class="modal-item-desc form-control" data-index="${idx}" value="${(it.description || '').replace(/"/g, '&quot;')}" placeholder="Serial, note..." style="margin-top:4px;width:100%;max-width:180px;padding:3px 6px;font-size:0.8rem;">
            </td>
            <td><input type="text" class="modal-item-hsn form-control" data-index="${idx}" value="${(it.hsn_code || '9983').replace(/"/g, '&quot;')}" style="width:70px;padding:4px 6px;"></td>
            <td><input type="number" class="modal-item-qty form-control" data-index="${idx}" value="${it.quantity}" min="0.01" step="0.01" style="width:60px;padding:4px 6px;"></td>
            <td><input type="number" class="modal-item-rate form-control" data-index="${idx}" value="${it.rate}" min="0" step="0.01" style="width:95px;padding:4px 6px;"></td>
            <td><input type="number" class="modal-item-tax form-control" data-index="${idx}" value="${it.gst_rate}" min="0" step="0.01" style="width:50px;padding:4px 6px;"></td>
            <td><input type="number" class="modal-item-amount form-control" data-index="${idx}" value="${amt.toFixed(2)}" min="0" step="0.01" style="width:95px;padding:4px 6px;" title="Edit Amount"></td>
            <td><button type="button" class="btn btn-sm btn-danger modal-remove-item" data-index="${idx}" title="Remove">×</button></td>
          </tr>`;
        }).join('');
        body.querySelectorAll('.modal-item-desc, .modal-item-hsn, .modal-item-qty, .modal-item-rate, .modal-item-tax, .modal-item-amount').forEach(inp => {
          const useChangeBlur = inp.classList.contains('modal-item-rate') || inp.classList.contains('modal-item-amount');
          if (useChangeBlur) {
            inp.addEventListener('change', () => syncModalRow(inp));
            inp.addEventListener('blur', () => syncModalRow(inp));
          } else {
            inp.addEventListener('input', () => syncModalRow(inp));
            inp.addEventListener('change', () => syncModalRow(inp));
          }
        });
      }

      modal.addEventListener('click', function onModalClick(ev) {
        const rm = ev.target.closest('.modal-remove-item');
        if (!rm) return;
        ev.preventDefault();
        const i = parseInt(rm.dataset.index, 10);
        modalItems.splice(i, 1);
        renderModalItems();
        recalcModalTotals();
      });

      const cancelBtn = document.getElementById('btn-invoice-detail-cancel');
      const closeBtn = document.getElementById('btn-invoice-detail-close');
      const updateBtn = document.getElementById('btn-invoice-detail-update');
      const backdrop = document.getElementById('invoice-detail-backdrop');
      const _id = id;
      const cu = (typeof currentUser !== 'undefined' ? currentUser : window.currentUser) || {};

      const hideModal = () => { modal.classList.add('hidden'); window.navigateTo('billing-list'); };

      updateBtn.onclick = async () => {
        const partyId = document.getElementById('modal-party-select')?.value;
        const invoiceDate = document.getElementById('modal-invoice-date')?.value;
        const invoiceType = document.getElementById('modal-invoice-type')?.value || 'Retail';
        if (!partyId) { window.showSnackbar('Please select a customer', 'error'); return; }
        if (modalItems.length === 0) { window.showSnackbar('At least one item required', 'error'); return; }
        const selectedParty = (parties || []).find(p => String(p.id) === String(partyId));
        const cancelResult = await window.ibms.cancelInvoice(_id, cu?.id, true, cu?.companyId);
        if (!cancelResult?.success) { window.showSnackbar(cancelResult?.error || 'Failed to cancel old invoice', 'error'); return; }
        const receivedAmt = parseFloat(document.getElementById('modal-received-amount')?.value) || 0;
        const newInvoice = {
          companyId: cu?.companyId,
          invoiceType,
          invoiceDate: invoiceDate || getLocalDateStr(),
          partyId: parseInt(partyId),
          placeOfSupply: selectedParty?.state || '',
          buyerGstin: selectedParty?.gstin || '',
          createdBy: cu?.id,
          receivedAmount: receivedAmt,
          items: modalItems.map(it => ({ itemId: it.item_id, quantity: it.quantity, rate: it.rate, gstRate: it.gst_rate, hsnCode: it.hsn_code, description: (it.description || '').trim() || undefined }))
        };
        const result = await window.ibms.createInvoice(newInvoice);
        if (result?.success) {
          hideModal();
        } else {
          window.showSnackbar(result?.error || 'Failed to update invoice', 'error');
        }
      };

      cancelBtn.onclick = hideModal;
      closeBtn.onclick = hideModal;
      backdrop.onclick = hideModal;
  };
}

async function createInvoice() {
  const partyId = document.getElementById('party-select')?.value;
  if (!partyId) { window.showSnackbar('Please select a customer', 'error'); return; }
  if (cartItems.length === 0) { window.showSnackbar('Cart is empty', 'error'); return; }

  const cu = (typeof currentUser !== 'undefined' ? currentUser : window.currentUser) || {};
  const discountVal = parseFloat(document.getElementById('billing-discount-input')?.value) || 0;
  const total = cartItems.reduce((s, c) => s + calcLineAmount(c.quantity, c.rate, c.gstRate), 0);
  const grandTotal = Math.round((Math.max(0, total - discountVal)) * 100) / 100;
  const receivedAmount = parseFloat(document.getElementById('billing-received-input')?.value) || 0;

  if (currentDocumentType === 'quotation') {
    const validityDays = parseInt(document.getElementById('billing-validity-days')?.value, 10) || 30;
    const payload = {
      companyId: cu?.companyId,
      invoiceType: currentInvoiceType || document.getElementById('invoice-type')?.value || 'Retail',
      documentDate: new Date().toISOString().split('T')[0],
      partyId: parseInt(partyId),
      placeOfSupply: currentParty?.state || '',
      buyerGstin: currentParty?.gstin || '',
      discountAmount: discountVal,
      validityDays: Math.max(1, Math.min(365, validityDays)),
      createdBy: cu?.id,
      items: cartItems.map(c => ({ itemId: c.itemId, quantity: c.quantity, rate: c.rate, gstRate: c.gstRate, hsnCode: c.hsn_code, description: (c.description || '').trim() || undefined }))
    };
    const result = await window.ibms.createQuotation(payload);
    if (result?.success) {
      window.showSnackbar('Quotation created: ' + result.documentNumber, 'success');
      cartItems = [];
      updateCartUI();
      window.navigateTo('quotations');
    } else {
      window.showSnackbar(result?.error || 'Failed to create quotation', 'error');
    }
    return;
  }

  const invoice = {
    companyId: cu?.companyId,
    invoiceType: document.getElementById('invoice-type')?.value || 'Retail',
    invoiceDate: getLocalDateStr(),
    partyId: parseInt(partyId),
    placeOfSupply: currentParty?.state || '',
    buyerGstin: currentParty?.gstin || '',
    createdBy: cu?.id,
    receivedAmount,
    items: cartItems.map(c => ({ itemId: c.itemId, quantity: c.quantity, rate: c.rate, gstRate: c.gstRate, hsnCode: c.hsn_code, description: (c.description || '').trim() || undefined }))
  };

  const oldId = editInvoiceId || document.getElementById('btn-create-invoice')?.dataset?.editId;
  if (oldId) {
    const cancelResult = await window.ibms.cancelInvoice(parseInt(oldId, 10), cu?.id, true, cu?.companyId);
    if (!cancelResult?.success) {
      window.showSnackbar(cancelResult?.error || 'Failed to cancel old invoice', 'error');
      return;
    }
  }

  const result = await window.ibms.createInvoice(invoice);
  if (result.success) {
    editInvoiceId = null;
    const createBtn = document.getElementById('btn-create-invoice');
    if (createBtn) { createBtn.textContent = 'Create Invoice'; createBtn.removeAttribute('data-edit-id'); }
    window.showSnackbar((oldId ? 'Invoice updated: ' : 'Invoice created: ') + result.invoiceNo, 'success');
    cartItems = [];
    updateCartUI();
    window.navigateTo('billing');
  } else {
    window.showSnackbar(result.error || 'Failed to create invoice', 'error');
  }
}

// ---------- Quotations list page ----------
async function renderQuotations() {
  try {
    if (!window.ibms) return '<p class="error">App not ready. Please refresh.</p>';
    const cid = window.currentUser?.companyId;
    const list = await window.ibms.getQuotations({ companyId: cid }) || [];
    const pending = list.filter(q => q.status === 'pending');
    const converted = list.filter(q => q.status === 'converted');
    const gstConverted = list.filter(q => q.status === 'converted' && (q.converted_invoice_type || '').toUpperCase() === 'GST');
    const retailConverted = list.filter(q => q.status === 'converted' && (q.converted_invoice_type || '').toUpperCase() === 'RETAIL');
    window._quotationsFilter = 'all';
    const QUOTATIONS_PER_PAGE = getListPerPage();
    const filteredForRender = list;
    const totalPages = Math.max(1, Math.ceil(filteredForRender.length / QUOTATIONS_PER_PAGE));
    window._quotationsList = list;
    window._quotationsListPage = 1;
    const pageQuotations = filteredForRender.slice(0, QUOTATIONS_PER_PAGE);

    return `
    <div class="billing-list-page quotations-list-page">
      <div class="quotations-first-row">
        <div class="quotations-header">
          <h1 class="billing-list-title">Quotations</h1>
          <p class="billing-list-subtitle">Create and convert quotations to invoices</p>
        </div>
        <a href="#" data-page="billing" class="billing-list-btn-new" id="quotations-new-from-billing">+ New Quotation</a>
      </div>
      <div class="quotations-summary-cards" id="quotations-summary-cards">
        <div class="billing-list-summary-card quotations-kpi-card" data-quotation-filter="pending" role="button" tabindex="0" title="Show pending only">
          <div class="billing-list-summary-icon billing-list-icon-sales">📄</div>
          <div>
            <span class="billing-list-summary-label">Pending</span>
            <span class="billing-list-summary-value">${pending.length}</span>
          </div>
        </div>
        <div class="billing-list-summary-card quotations-kpi-card" data-quotation-filter="converted" role="button" tabindex="0" title="Show all converted">
          <div class="billing-list-summary-icon billing-list-icon-gst">✅</div>
          <div>
            <span class="billing-list-summary-label">Total Quotation</span>
            <span class="billing-list-summary-value">${converted.length}</span>
          </div>
        </div>
        <div class="billing-list-summary-card quotations-kpi-card" data-quotation-filter="gst" role="button" tabindex="0" title="Show GST converted only">
          <div class="billing-list-summary-icon billing-list-icon-gst">📋</div>
          <div>
            <span class="billing-list-summary-label">GST Quotation</span>
            <span class="billing-list-summary-value">${gstConverted.length}</span>
          </div>
        </div>
        <div class="billing-list-summary-card quotations-kpi-card" data-quotation-filter="retail" role="button" tabindex="0" title="Show Retail converted only">
          <div class="billing-list-summary-icon billing-list-icon-retail">🛒</div>
          <div>
            <span class="billing-list-summary-label">Retail Quotation</span>
            <span class="billing-list-summary-value">${retailConverted.length}</span>
          </div>
        </div>
      </div>
      <div class="billing-list-table-card" id="quotations-table-card">
        <div class="billing-list-table-wrap" id="quotations-table-wrap">
          ${list.length === 0 ? `
            <div class="billing-list-empty">
              <div class="billing-list-empty-icon">📋</div>
              <p class="billing-list-empty-title">No quotations yet</p>
              <p class="billing-list-empty-hint">Create a quotation from Billing by switching to Quotation mode</p>
              <a href="#" data-page="billing" class="billing-list-btn-empty">Go to Billing</a>
            </div>
          ` : `
          <table class="billing-list-table">
            <thead><tr><th>Quotation No</th><th>Date</th><th>Customer</th><th>Amount</th><th>Valid till</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody id="quotations-tbody">
              ${pageQuotations.map(q => buildQuotationRowHtml(q)).join('')}
            </tbody>
          </table>
          `}
        </div>
        ${list.length > 0 ? `
          <div class="billing-list-pagination" id="quotations-list-pagination">
            <span class="billing-list-pagination-info">Showing 1–${Math.min(QUOTATIONS_PER_PAGE, filteredForRender.length)} of ${filteredForRender.length} quotations</span>
            ${totalPages > 1 ? `
              <div class="billing-list-pagination-right">
                <span class="billing-list-pagination-pages">Page 1 of ${totalPages}</span>
                <div class="billing-list-pagination-controls">
                  <button type="button" class="billing-list-pagination-btn billing-list-prev" aria-label="Previous page" disabled>←</button>
                  <button type="button" class="billing-list-pagination-btn billing-list-next" aria-label="Next page" ${totalPages <= 1 ? 'disabled' : ''}>→</button>
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
    </div>

    <div id="quotation-view-modal" class="billing-modal-overlay hidden">
      <div class="billing-modal quotation-view-modal-size">
        <div class="billing-modal-header">
          <h3 class="billing-modal-title" id="quotation-view-title">Quotation</h3>
          <button type="button" class="billing-modal-close" id="btn-quotation-view-close" title="Close">×</button>
        </div>
        <div id="quotation-view-body" class="billing-modal-body"></div>
        <div class="billing-modal-footer" id="quotation-view-footer"></div>
      </div>
      <div class="billing-modal-backdrop" id="quotation-view-backdrop"></div>
    </div>
    `;
  } catch (err) {
    console.error('renderQuotations error:', err);
    return `<p class="error">Quotations error: ${(err && err.message) || err}. Please refresh.</p>`;
  }
}

async function openQuotationView(id) {
  const q = await window.ibms.getQuotationById(id, window.currentUser?.companyId);
  if (!q) { window.showSnackbar('Quotation not found', 'error'); return; }
  const modal = document.getElementById('quotation-view-modal');
  const body = document.getElementById('quotation-view-body');
  const footer = document.getElementById('quotation-view-footer');
  const titleEl = document.getElementById('quotation-view-title');
  if (!modal || !body) return;

  titleEl.textContent = (q.document_number || 'Quotation') + (q.status === 'converted' ? ' (Converted)' : '');
  const validTill = q.valid_until ? formatBillingDate(q.valid_until) : '—';
  const itemsRows = (q.items || []).map((it, idx) => {
    const taxAmt = (it.cgst_amount || 0) + (it.sgst_amount || 0) + (it.igst_amount || 0);
    return `<tr><td>${idx + 1}</td><td>${escapeBillingHtml(it.item_name || '')}</td><td>${it.quantity}</td><td>₹ ${(it.rate ?? 0).toFixed(2)}</td><td>₹ ${(it.total_amount ?? 0).toFixed(2)}</td></tr>`;
  }).join('');
  body.innerHTML = `
    <div class="quotation-detail-box">
      <p><strong>Customer:</strong> ${escapeBillingHtml(q.party_name || '')}</p>
      <p><strong>Date:</strong> ${formatBillingDate(q.document_date)}</p>
      <p><strong>Valid till:</strong> ${validTill}</p>
      <p><strong>Status:</strong> ${(q.status || '').replace(/</g, '&lt;')}</p>
      <table class="billing-cart-table" style="margin-top:12px;width:100%">
        <thead><tr><th>#</th><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <p style="margin-top:12px"><strong>Grand Total: ₹ ${(q.total_amount ?? 0).toFixed(2)}</strong></p>
    </div>
  `;
  footer.innerHTML = '';
  if (q.status === 'pending') {
    const convertGstBtn = document.createElement('button');
    convertGstBtn.type = 'button';
    convertGstBtn.className = 'billing-btn-primary';
    convertGstBtn.textContent = 'Convert to GST Invoice';
    convertGstBtn.onclick = () => convertQuotationToInvoiceAndClose(id, modal, 'GST');
    footer.appendChild(convertGstBtn);
    const convertRetailBtn = document.createElement('button');
    convertRetailBtn.type = 'button';
    convertRetailBtn.className = 'billing-btn-secondary';
    convertRetailBtn.textContent = 'Convert to Retail Invoice';
    convertRetailBtn.onclick = () => convertQuotationToInvoiceAndClose(id, modal, 'Retail');
    footer.appendChild(convertRetailBtn);
  }
  modal.classList.remove('hidden');
  document.getElementById('btn-quotation-view-close')?.addEventListener('click', () => modal.classList.add('hidden'), { once: true });
  document.getElementById('quotation-view-backdrop')?.addEventListener('click', () => modal.classList.add('hidden'), { once: true });
}

async function convertQuotationToInvoiceAndClose(quotationId, modal, invoiceType) {
  const cu = window.currentUser;
  if (!cu?.companyId || !cu?.id) { window.showSnackbar('Session error', 'error'); return; }
  const result = await window.ibms.convertQuotationToInvoice(quotationId, cu.companyId, cu.id, invoiceType || 'Retail');
  if (modal) modal.classList.add('hidden');
  if (result?.success) {
    window.showSnackbar('Invoice created: ' + result.invoiceNo + ' (' + (invoiceType || 'Retail') + ')', 'success');
    window.navigateTo('billing-list');
  } else {
    window.showSnackbar(result?.error || 'Failed to convert', 'error');
  }
}

function buildQuotationRowHtml(q) {
  const statusClass = q.status === 'converted' ? 'converted' : q.status === 'expired' ? 'expired' : 'pending';
  let statusText = 'Pending';
  if (q.status === 'expired') statusText = 'Expired';
  else if (q.status === 'converted') {
    statusText = (q.converted_invoice_type || '').toUpperCase() === 'GST' ? 'GST Invoice Created' : 'Retail Invoice Created';
  }
  const validTill = q.valid_until ? formatBillingDate(q.valid_until) : '—';
  return `<tr>
    <td><a href="#" class="billing-list-invoice-link btn-quotation-view" data-id="${q.id}">${escapeBillingHtml(q.document_number || '')}</a></td>
    <td>${formatBillingDate(q.document_date)}</td>
    <td class="billing-list-party" title="${escapeBillingHtml(q.party_name || '')}">${escapeBillingHtml(q.party_name || '—')}</td>
    <td class="billing-list-amount">₹ ${(q.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
    <td>${validTill}</td>
    <td><span class="billing-list-status quotation-status-${statusClass}">${escapeBillingHtml(statusText)}</span></td>
    <td>
      <div class="billing-list-actions billing-list-actions-quotation">
        <button type="button" class="billing-list-action-btn btn-quotation-view" data-id="${q.id}" title="View">👁</button>
        ${q.status === 'pending' ? `
          <div class="quotation-convert-group" title="Convert to Invoice">
            <button type="button" class="billing-list-action-btn btn-quotation-convert-gst" data-id="${q.id}" data-invoice-type="GST" title="Convert to GST Invoice">GST</button>
            <button type="button" class="billing-list-action-btn btn-quotation-convert-retail" data-id="${q.id}" data-invoice-type="Retail" title="Convert to Retail Invoice">Retail</button>
          </div>
        ` : ''}
        <button type="button" class="billing-list-action-btn billing-list-action-delete btn-quotation-delete" data-id="${q.id}" title="Delete">🗑</button>
      </div>
    </td>
  </tr>`;
}

function getFilteredQuotationsList() {
  const list = window._quotationsList || [];
  const filter = window._quotationsFilter || 'all';
  if (filter === 'all') return list;
  if (filter === 'pending') return list.filter(q => q.status === 'pending');
  if (filter === 'converted') return list.filter(q => q.status === 'converted');
  if (filter === 'gst') return list.filter(q => q.status === 'converted' && (q.converted_invoice_type || '').toUpperCase() === 'GST');
  if (filter === 'retail') return list.filter(q => q.status === 'converted' && (q.converted_invoice_type || '').toUpperCase() === 'RETAIL');
  return list;
}

function updateQuotationsListTable() {
  const list = getFilteredQuotationsList();
  const PER_PAGE = getListPerPage();
  const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, window._quotationsListPage || 1));
  window._quotationsListPage = page;
  const start = (page - 1) * PER_PAGE;
  const pageQuotations = list.slice(start, start + PER_PAGE);

  const tbody = document.getElementById('quotations-tbody');
  if (tbody) tbody.innerHTML = pageQuotations.map(q => buildQuotationRowHtml(q)).join('');

  const pagination = document.getElementById('quotations-list-pagination');
  if (!pagination) return;
  const end = Math.min(start + PER_PAGE, list.length);
  pagination.innerHTML = `
    <span class="billing-list-pagination-info">Showing ${start + 1}–${end} of ${list.length} quotations</span>
    ${totalPages > 1 ? `
      <div class="billing-list-pagination-right">
        <span class="billing-list-pagination-pages">Page ${page} of ${totalPages}</span>
        <div class="billing-list-pagination-controls">
          <button type="button" class="billing-list-pagination-btn billing-list-prev" aria-label="Previous page" ${page <= 1 ? 'disabled' : ''}>←</button>
          <button type="button" class="billing-list-pagination-btn billing-list-next" aria-label="Next page" ${page >= totalPages ? 'disabled' : ''}>→</button>
        </div>
      </div>
    ` : ''}
  `;
}

function initQuotationsEvents() {
  document.getElementById('quotations-table-wrap')?.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('.btn-quotation-view');
    const convertGst = e.target.closest('.btn-quotation-convert-gst');
    const convertRetail = e.target.closest('.btn-quotation-convert-retail');
    const deleteBtn = e.target.closest('.btn-quotation-delete');
    if (viewBtn) {
      e.preventDefault();
      openQuotationView(parseInt(viewBtn.dataset.id, 10));
    } else if (convertGst) {
      e.preventDefault();
      convertQuotationToInvoiceAndClose(parseInt(convertGst.dataset.id, 10), null, 'GST').then(() => window.navigateTo('billing-list'));
    } else if (convertRetail) {
      e.preventDefault();
      convertQuotationToInvoiceAndClose(parseInt(convertRetail.dataset.id, 10), null, 'Retail').then(() => window.navigateTo('billing-list'));
    } else if (deleteBtn) {
      e.preventDefault();
      const id = parseInt(deleteBtn.dataset.id, 10);
      const cu = window.currentUser;
      if (!cu?.companyId) { window.showSnackbar('Session error', 'error'); return; }
      (async () => {
        const confirmed = await window.showDeleteConfirm({
          title: 'Delete Quotation',
          message: 'Are you sure you want to delete this quotation? This cannot be undone.',
          confirmLabel: 'Delete'
        });
        if (!confirmed) return;
        const result = await window.ibms.deleteQuotation(id, cu.companyId);
        if (result?.success) { window.showSnackbar('Quotation deleted', 'success'); window.navigateTo('quotations'); }
        else { window.showSnackbar(result?.error || 'Failed to delete', 'error'); }
      })();
    }
  });

  document.getElementById('quotations-table-card')?.addEventListener('click', (e) => {
    const prevBtn = e.target.closest('.billing-list-prev');
    const nextBtn = e.target.closest('.billing-list-next');
    if (prevBtn && !prevBtn.disabled) {
      e.preventDefault();
      window._quotationsListPage = Math.max(1, (window._quotationsListPage || 1) - 1);
      updateQuotationsListTable();
    } else if (nextBtn && !nextBtn.disabled) {
      e.preventDefault();
      window._quotationsListPage = (window._quotationsListPage || 1) + 1;
      updateQuotationsListTable();
    }
  });

  document.getElementById('quotations-summary-cards')?.addEventListener('click', (e) => {
    const card = e.target.closest('.quotations-kpi-card[data-quotation-filter]');
    if (!card) return;
    e.preventDefault();
    const filter = card.dataset.quotationFilter;
    window._quotationsFilter = filter;
    window._quotationsListPage = 1;
    document.querySelectorAll('.quotations-kpi-card').forEach(c => c.classList.remove('quotations-kpi-active'));
    card.classList.add('quotations-kpi-active');
    updateQuotationsListTable();
  });

  const newBtn = document.getElementById('quotations-new-from-billing');
  if (newBtn) {
    newBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window._openBillingAsQuotation = true;
      window.navigateTo('billing');
    });
  }
}

// Expose for app.js routing (must be at end - after all functions defined)
try {
  if (typeof renderBilling === 'function') window.renderBilling = renderBilling;
  if (typeof initBillingEvents === 'function') window.initBillingEvents = initBillingEvents;
  if (typeof renderBillingList === 'function') window.renderBillingList = renderBillingList;
  if (typeof initBillingListEvents === 'function') window.initBillingListEvents = initBillingListEvents;
  if (typeof renderQuotations === 'function') window.renderQuotations = renderQuotations;
  if (typeof initQuotationsEvents === 'function') window.initQuotationsEvents = initQuotationsEvents;
} catch (e) {
  console.error('Billing module init error:', e);
}
