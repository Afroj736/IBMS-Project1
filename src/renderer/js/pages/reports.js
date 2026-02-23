/**
 * Reports Dashboard - Premium enterprise-style analytics
 */

const REPORT_TYPES = [
  { id: 'itemSales', label: 'Item-wise Sales' },
  { id: 'stock', label: 'Stock Summary' },
  { id: 'gst', label: 'GST Summary' },
  { id: 'retail', label: 'Retail Summary' },
  { id: 'outstanding', label: 'Outstanding Balances' },
  { id: 'gstFiling', label: 'GST Filing' }
];

const DATE_CHIPS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'quarter', label: 'This Quarter' },
  { id: 'custom', label: 'Custom' }
];

/** Return YYYY-MM-DD in local time (avoids UTC shift making "today" wrong in some timezones) */
function toLocalDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateRange(chipId) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const toStr = toLocalDateStr(today);
  let fromDate;
  if (chipId === 'today') {
    fromDate = toStr;
  } else if (chipId === 'week') {
    const d = new Date(today);
    d.setDate(d.getDate() - 6);
    fromDate = toLocalDateStr(d);
  } else if (chipId === 'month') {
    fromDate = toLocalDateStr(new Date(today.getFullYear(), today.getMonth(), 1));
  } else if (chipId === 'quarter') {
    const qStart = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1);
    fromDate = toLocalDateStr(qStart);
  } else {
    return null;
  }
  return { fromDate, toDate: toStr };
}

function formatNum(n) {
  if (n == null || isNaN(n)) return '0';
  return parseFloat(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDateReport(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T12:00:00');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function escapeHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function outstandingStatusClass(s) {
  if (s === 'Paid') return 'outstanding-status-paid';
  if (s === 'Partially Paid') return 'outstanding-status-partial';
  if (s === 'Overdue') return 'outstanding-status-overdue';
  return 'outstanding-status-unpaid';
}

function getOutstandingAgingStatusText(p) {
  if (!p.total_overdue || p.total_overdue <= 0) return 'Current';
  const parts = [];
  if ((p.due_days ?? 0) > 0) parts.push((p.due_days || 0) + ' due days');
  if ((p.count_31_plus ?? 0) > 0) parts.push('+30 days: ' + (p.count_31_plus || 0) + ' unpaid');
  return parts.join(' · ');
}

function showOutstandingPaymentModal(invoiceId, onSaved, partyName) {
  const cid = window.currentUser?.companyId || 1;
  window.ibms.getInvoiceById(invoiceId, cid).then(inv => {
    if (!inv) {
      if (window.showSnackbar) window.showSnackbar('Invoice not found', 'error');
      return;
    }
    const total = parseFloat(inv.total_amount) || 0;
    const received = parseFloat(inv.received_amount) || 0;
    const balance = Math.max(0, total - received);
    const receivedDisplay = received === 0 ? '' : (Number(received) === Math.floor(received) ? String(Math.round(received)) : received.toFixed(2));
    const displayPartyName = (partyName || inv.party_name || '').trim() || '—';
    const backdrop = document.createElement('div');
    backdrop.className = 'outstanding-payment-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'outstanding-payment-title');
    backdrop.dataset.paymentInvoiceId = String(invoiceId);
    backdrop.innerHTML = `
      <div class="outstanding-payment-modal">
        <div class="outstanding-payment-header">
          <h3 id="outstanding-payment-title">Record Payment – ${escapeHtml(inv.invoice_no || '')} <span class="outstanding-payment-party">(${escapeHtml(displayPartyName)})</span></h3>
          <button type="button" class="outstanding-payment-close" aria-label="Close">&times;</button>
        </div>
        <div class="outstanding-payment-body">
          <p class="outstanding-payment-meta"><strong>Invoice total:</strong> ₹ ${formatNum(total)}</p>
          <div class="outstanding-payment-row">
            <label for="outstanding-received-input">Total amount received so far (₹)</label>
            <input type="number" id="outstanding-received-input" min="0" max="${total}" step="0.01" value="${receivedDisplay}" placeholder="0" inputmode="decimal">
          </div>
          <p class="outstanding-payment-hint">Enter only what has been received (e.g. 500 for partial payment). Balance = Invoice total − Amount received.</p>
          <div class="outstanding-payment-actions">
            <button type="button" class="reports-btn-clear outstanding-payment-cancel">Cancel</button>
            <button type="button" class="reports-btn-generate outstanding-payment-save">Save Payment</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.querySelector('.outstanding-payment-close').onclick = close;
    backdrop.querySelector('.outstanding-payment-cancel').onclick = close;
    backdrop.onclick = (e) => { if (e.target === backdrop) close(); };
    const saveBtn = backdrop.querySelector('.outstanding-payment-save');
    saveBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const input = backdrop.querySelector('#outstanding-received-input');
      const raw = (input && input.value != null) ? String(input.value).trim() : '';
      const parsed = raw === '' ? 0 : (parseFloat(raw) || 0);
      const newReceived = Math.max(0, Math.min(total, parsed));
      const result = await window.ibms.recordPayment(invoiceId, cid, newReceived);
      if (result?.success) {
        if (window.showSnackbar) window.showSnackbar('Payment recorded', 'success');
        close();
        if (typeof onSaved === 'function') onSaved();
      } else {
        if (window.showSnackbar) window.showSnackbar(result?.error || 'Failed to record payment', 'error');
      }
    }, { capture: false });
  }).catch(() => {
    if (window.showSnackbar) window.showSnackbar('Failed to load invoice', 'error');
  });
}

function buildItemSalesTableHtml(data) {
  const totalVal = data.reduce((s, r) => s + (parseFloat(r.total_value) || 0), 0);
  const totalTax = data.reduce((s, r) => s + ((parseFloat(r.total_amount) || 0) - (parseFloat(r.total_value) || 0)), 0);
  const totalAmt = data.reduce((s, r) => s + (parseFloat(r.total_amount) || 0), 0);
  const totalQty = data.reduce((s, r) => s + (parseFloat(r.total_qty) || 0), 0);
  return `
    <div class="item-sales-report-wrap">
      <table class="item-sales-table" id="item-sales-table">
        <thead>
          <tr>
            <th class="item-sales-th-name item-sales-th-sort" data-sort="item_name">Item Name</th>
            <th class="item-sales-th-code item-sales-th-sort" data-sort="item_code">Code</th>
            <th class="item-sales-th-qty item-sales-th-sort" data-sort="total_qty">Qty</th>
            <th class="item-sales-th-money item-sales-th-sort" data-sort="total_value">Taxable Value (₹)</th>
            <th class="item-sales-th-money item-sales-th-sort" data-sort="tax">Tax (₹)</th>
            <th class="item-sales-th-money item-sales-th-sort" data-sort="total_amount">Total Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${data.map(r => {
            const taxAmt = (parseFloat(r.total_amount) || 0) - (parseFloat(r.total_value) || 0);
            return `
            <tr>
              <td class="item-sales-td-name">${escapeHtml(r.item_name || '—')}</td>
              <td class="item-sales-td-code">${escapeHtml(r.item_code || '—')}</td>
              <td class="item-sales-td-qty">${formatNum(r.total_qty).replace(/\.00$/, '')}</td>
              <td class="item-sales-td-money">₹ ${formatNum(r.total_value)}</td>
              <td class="item-sales-td-money">₹ ${formatNum(taxAmt)}</td>
              <td class="item-sales-td-total">₹ ${formatNum(r.total_amount)}</td>
            </tr>
          `;
          }).join('')}
        </tbody>
        <tfoot>
          <tr class="item-sales-total-row">
            <td class="item-sales-td-name"><strong>Total</strong></td>
            <td class="item-sales-td-code"></td>
            <td class="item-sales-td-qty">${formatNum(totalQty).replace(/\.00$/, '')}</td>
            <td class="item-sales-td-money">₹ ${formatNum(totalVal)}</td>
            <td class="item-sales-td-money">₹ ${formatNum(totalTax)}</td>
            <td class="item-sales-td-total">₹ ${formatNum(totalAmt)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

function stockLevelClass(qty) {
  const n = parseFloat(qty) || 0;
  if (n < 10) return 'stock-qty-low';
  if (n <= 30) return 'stock-qty-medium';
  return 'stock-qty-ok';
}

function buildStockSummaryTableHtml(data, sortKey = '', sortDir = '') {
  const totalItems = data.length;
  const totalStock = data.reduce((s, r) => s + (parseFloat(r.current_stock) || 0), 0);
  const lowStockCount = data.filter(r => (parseFloat(r.current_stock) || 0) < 10).length;
  const qtyFmt = (n) => formatNum(n).replace(/\.00$/, '');
  const sortAttr = (key) => (sortKey === key ? ` data-sort-dir="${escapeHtml(sortDir)}"` : '');
  return `
    <div class="stock-summary-report-wrap">
      <div class="stock-summary-strip">
        <span class="stock-summary-item"><strong>Total Items</strong> ${totalItems}</span>
        <span class="stock-summary-sep">|</span>
        <span class="stock-summary-item"><strong>Total Stock</strong> ${qtyFmt(totalStock)}</span>
        <span class="stock-summary-sep">|</span>
        <span class="stock-summary-item"><strong>Low Stock (&lt;10)</strong> ${lowStockCount}</span>
      </div>
      <div class="stock-summary-table-wrap" id="stock-summary-table-wrap">
        <table class="stock-summary-table" id="stock-summary-table">
          <thead>
            <tr>
              <th class="stock-th-name stock-th-sort" data-sort="name"${sortAttr('name')}>Item Name</th>
              <th class="stock-th-code stock-th-sort" data-sort="item_code"${sortAttr('item_code')}>Code</th>
              <th class="stock-th-cat stock-th-sort" data-sort="category_name"${sortAttr('category_name')}>Category</th>
              <th class="stock-th-brand stock-th-sort" data-sort="brand_name"${sortAttr('brand_name')}>Brand</th>
              <th class="stock-th-qty stock-th-sort" data-sort="current_stock"${sortAttr('current_stock')}>Stock Quantity</th>
              <th class="stock-th-unit stock-th-sort" data-sort="unit"${sortAttr('unit')}>Unit</th>
            </tr>
          </thead>
          <tbody>
            ${data.map(r => {
              const qty = parseFloat(r.current_stock) || 0;
              const qtyClass = stockLevelClass(qty);
              return `
              <tr>
                <td class="stock-td-name">${escapeHtml(r.name || '—')}</td>
                <td class="stock-td-code">${escapeHtml(r.item_code || '—')}</td>
                <td class="stock-td-cat">${escapeHtml(r.category_name || '—')}</td>
                <td class="stock-td-brand">${escapeHtml(r.brand_name || '—')}</td>
                <td class="stock-td-qty ${qtyClass}">${qtyFmt(r.current_stock)}</td>
                <td class="stock-td-unit">${escapeHtml(r.unit || '—')}</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function buildRetailSummaryTableHtml(data, sortKey = 'invoice_date', sortDir = 'desc') {
  const sorted = [...data].sort((a, b) => {
    const key = sortKey || 'invoice_date';
    const dir = sortDir || 'desc';
    let va, vb;
    if (key === 'invoice_date') {
      va = a.invoice_date || '';
      vb = b.invoice_date || '';
      return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
    }
    if (key === 'item_name') {
      va = ((a.item_name ?? a.name) || '').toString().toLowerCase();
      vb = ((b.item_name ?? b.name) || '').toString().toLowerCase();
      return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
    }
    if (key === 'quantity') {
      va = parseFloat(a.quantity) || 0;
      vb = parseFloat(b.quantity) || 0;
      return dir === 'asc' ? va - vb : vb - va;
    }
    if (key === 'tax') {
      va = (parseFloat(a.cgst_amount) || 0) + (parseFloat(a.sgst_amount) || 0);
      vb = (parseFloat(b.cgst_amount) || 0) + (parseFloat(b.sgst_amount) || 0);
    } else if (key === 'discount') {
      va = 0;
      vb = 0;
    } else {
      va = parseFloat(a[key]) || 0;
      vb = parseFloat(b[key]) || 0;
    }
    return dir === 'asc' ? va - vb : vb - va;
  });
  const totalQty = sorted.reduce((s, r) => s + (parseFloat(r.quantity) || 0), 0);
  const totalGross = sorted.reduce((s, r) => s + (parseFloat(r.total) || 0), 0);
  const totalDiscount = 0;
  const totalTaxable = sorted.reduce((s, r) => s + (parseFloat(r.taxable_value) || 0), 0);
  const totalTax = sorted.reduce((s, r) => s + (parseFloat(r.cgst_amount) || 0) + (parseFloat(r.sgst_amount) || 0), 0);
  const totalNet = sorted.reduce((s, r) => s + (parseFloat(r.total) || 0), 0);
  const sortAttr = (k) => (sortKey === k ? ` data-sort-dir="${escapeHtml(sortDir)}"` : '');
  return `
    <div class="retail-summary-report-wrap">
      <table class="retail-summary-table" id="retail-summary-table">
        <thead>
          <tr>
            <th class="retail-th-date retail-th-sort" data-sort="invoice_date"${sortAttr('invoice_date')}>Date</th>
            <th class="retail-th-item retail-th-sort" data-sort="item_name"${sortAttr('item_name')}>Item Name</th>
            <th class="retail-th-bills retail-th-sort" data-sort="quantity"${sortAttr('quantity')}>Qty</th>
            <th class="retail-th-money retail-th-sort" data-sort="total"${sortAttr('total')}>Gross Sales (₹)</th>
            <th class="retail-th-money retail-th-sort" data-sort="discount"${sortAttr('discount')}>Discount (₹)</th>
            <th class="retail-th-money retail-th-sort" data-sort="taxable_value"${sortAttr('taxable_value')}>Taxable Amount (₹)</th>
            <th class="retail-th-money retail-th-sort" data-sort="tax"${sortAttr('tax')}>Tax (₹)</th>
            <th class="retail-th-net retail-th-sort" data-sort="total"${sortAttr('total')}>Net Sales (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${sorted.map(r => {
            const taxAmt = (parseFloat(r.cgst_amount) || 0) + (parseFloat(r.sgst_amount) || 0);
            return `
            <tr>
              <td class="retail-td-date">${escapeHtml(r.invoice_date || '—')}</td>
              <td class="retail-td-item">${escapeHtml(r.item_name ?? r.name ?? '—')}</td>
              <td class="retail-td-bills">${formatNum(r.quantity).replace(/\.00$/, '')}</td>
              <td class="retail-td-money">₹ ${formatNum(r.total)}</td>
              <td class="retail-td-money">₹ ${formatNum(0)}</td>
              <td class="retail-td-money">₹ ${formatNum(r.taxable_value)}</td>
              <td class="retail-td-money">₹ ${formatNum(taxAmt)}</td>
              <td class="retail-td-net">₹ ${formatNum(r.total)}</td>
            </tr>
          `;
          }).join('')}
        </tbody>
        <tfoot>
          <tr class="retail-total-row">
            <td class="retail-td-date"><strong>Total</strong></td>
            <td class="retail-td-item"></td>
            <td class="retail-td-bills">${formatNum(totalQty).replace(/\.00$/, '')}</td>
            <td class="retail-td-money">₹ ${formatNum(totalGross)}</td>
            <td class="retail-td-money">₹ ${formatNum(totalDiscount)}</td>
            <td class="retail-td-money">₹ ${formatNum(totalTaxable)}</td>
            <td class="retail-td-money">₹ ${formatNum(totalTax)}</td>
            <td class="retail-td-net">₹ ${formatNum(totalNet)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

function buildGstSummaryTableHtml(data, sortKey = 'invoice_date', sortDir = 'desc') {
  const sorted = [...data].sort((a, b) => {
    const key = sortKey || 'invoice_date';
    const dir = sortDir || 'desc';
    if (key === 'invoice_date') {
      const va = a.invoice_date || '';
      const vb = b.invoice_date || '';
      return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
    }
    if (key === 'item_name') {
      const va = ((a.item_name ?? a.name) || '').toString().toLowerCase();
      const vb = ((b.item_name ?? b.name) || '').toString().toLowerCase();
      return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
    }
    const va = parseFloat(a[key]) || 0;
    const vb = parseFloat(b[key]) || 0;
    return dir === 'asc' ? va - vb : vb - va;
  });
  const totalCount = sorted.reduce((s, r) => s + (parseInt(r.count) || 0), 0);
  const totalTaxable = sorted.reduce((s, r) => s + (parseFloat(r.taxable_value) || 0), 0);
  const totalCgst = sorted.reduce((s, r) => s + (parseFloat(r.cgst) || 0), 0);
  const totalSgst = sorted.reduce((s, r) => s + (parseFloat(r.sgst) || 0), 0);
  const totalIgst = sorted.reduce((s, r) => s + (parseFloat(r.igst) || 0), 0);
  const totalGstSum = totalCgst + totalSgst + totalIgst;
  const totalInvoice = sorted.reduce((s, r) => s + (parseFloat(r.total) || 0), 0);
  const sortAttr = (k) => (sortKey === k ? ` data-sort-dir="${escapeHtml(sortDir)}"` : '');
  return `
    <div class="gst-summary-report-wrap">
      <table class="gst-summary-table" id="gst-summary-table">
        <thead>
          <tr>
            <th class="gst-th-date gst-th-sort" data-sort="invoice_date"${sortAttr('invoice_date')}>Date</th>
            <th class="gst-th-item gst-th-sort" data-sort="item_name"${sortAttr('item_name')}>Item Name</th>
            <th class="gst-th-count gst-th-sort" data-sort="count"${sortAttr('count')}>No. of Invoices</th>
            <th class="gst-th-money gst-th-sort" data-sort="taxable_value"${sortAttr('taxable_value')}>Taxable Amount (₹)</th>
            <th class="gst-th-money gst-th-sort" data-sort="cgst"${sortAttr('cgst')}>CGST (₹)</th>
            <th class="gst-th-money gst-th-sort" data-sort="sgst"${sortAttr('sgst')}>SGST (₹)</th>
            <th class="gst-th-money gst-th-sort" data-sort="igst"${sortAttr('igst')}>IGST (₹)</th>
            <th class="gst-th-money">Total GST (₹)</th>
            <th class="gst-th-total">Invoice Total (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${sorted.map(r => {
            const cgst = parseFloat(r.cgst) || 0;
            const sgst = parseFloat(r.sgst) || 0;
            const igst = parseFloat(r.igst) || 0;
            const rowTotalGst = cgst + sgst + igst;
            return `
            <tr>
              <td class="gst-td-date">${escapeHtml(r.invoice_date || '—')}</td>
              <td class="gst-td-item">${escapeHtml(r.item_name ?? r.name ?? '—')}</td>
              <td class="gst-td-count">${formatNum(r.count).replace(/\.00$/, '')}</td>
              <td class="gst-td-money">₹ ${formatNum(r.taxable_value)}</td>
              <td class="gst-td-money">₹ ${formatNum(r.cgst)}</td>
              <td class="gst-td-money">₹ ${formatNum(r.sgst)}</td>
              <td class="gst-td-money">₹ ${formatNum(r.igst)}</td>
              <td class="gst-td-money">₹ ${formatNum(rowTotalGst)}</td>
              <td class="gst-td-total">₹ ${formatNum(r.total)}</td>
            </tr>
          `;
          }).join('')}
        </tbody>
        <tfoot>
          <tr class="gst-total-row">
            <td class="gst-td-date"><strong>Total</strong></td>
            <td class="gst-td-item"></td>
            <td class="gst-td-count">${formatNum(totalCount).replace(/\.00$/, '')}</td>
            <td class="gst-td-money">₹ ${formatNum(totalTaxable)}</td>
            <td class="gst-td-money">₹ ${formatNum(totalCgst)}</td>
            <td class="gst-td-money">₹ ${formatNum(totalSgst)}</td>
            <td class="gst-td-money">₹ ${formatNum(totalIgst)}</td>
            <td class="gst-td-money">₹ ${formatNum(totalGstSum)}</td>
            <td class="gst-td-total">₹ ${formatNum(totalInvoice)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

function buildOutstandingTableHtml(parties, grandOutstanding, grandOverdue) {
  return `
    <div class="outstanding-report-wrap">
      <table class="reports-table outstanding-summary-table" id="outstanding-summary-table">
        <thead>
          <tr>
            <th class="outstanding-th-expand"></th>
            <th class="outstanding-th-sort" data-sort="party_name">Party Name</th>
            <th class="outstanding-th-sort reports-th-num" data-sort="total_invoices">Total Invoices</th>
            <th class="outstanding-th-sort reports-th-num" data-sort="total_outstanding">Total Outstanding</th>
            <th class="outstanding-th-sort" data-sort="oldest_due_date">Oldest Due Date</th>
            <th class="outstanding-th-sort" data-sort="aging_status">Aging Status</th>
            <th class="outstanding-th-sort reports-th-num" data-sort="due_days">Due Days</th>
          </tr>
        </thead>
        <tbody>
          ${parties.map((p, idx) => `
            <tr class="outstanding-party-row" data-party-index="${idx}" data-expanded="0">
              <td class="outstanding-td-expand"><button type="button" class="outstanding-expand-btn" aria-label="Expand">▶</button></td>
              <td>${escapeHtml(p.party_name || '-')}</td>
              <td class="reports-td-num">${p.total_invoices ?? 0}</td>
              <td class="reports-td-num reports-td-bold">₹ ${formatNum(p.total_outstanding)}</td>
              <td>${p.oldest_due_date ? formatDateReport(p.oldest_due_date) : '—'}</td>
              <td class="outstanding-aging-cell">${(function() {
                const text = getOutstandingAgingStatusText(p);
                if (text === 'Current') return '<span class="outstanding-aging-badge outstanding-aging-current">Current</span>';
                return '<span class="outstanding-aging-badge outstanding-aging-overdue outstanding-aging-detail">' + escapeHtml(text) + '</span>';
              })()}</td>
              <td class="reports-td-num">${p.due_days ?? 0}</td>
            </tr>
            <tr class="outstanding-detail-row hidden" data-party-index="${idx}">
              <td colspan="7" class="outstanding-detail-cell">
                <div class="outstanding-invoices-wrap">
                  <table class="reports-table outstanding-invoices-table">
                    <thead>
                      <tr>
                        <th>Invoice No</th>
                        <th>Invoice Date</th>
                        <th>Due Date</th>
                        <th class="reports-th-num">Invoice Amount</th>
                        <th class="reports-th-num">Paid Amount</th>
                        <th class="reports-th-num">Balance</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${(p.invoices || []).map(inv => `
                        <tr>
                          <td>${escapeHtml(inv.invoice_no || '-')}</td>
                          <td>${inv.invoice_date ? formatDateReport(inv.invoice_date) : '—'}</td>
                          <td>${inv.due_date ? formatDateReport(inv.due_date) : '—'}</td>
                          <td class="reports-td-num">₹ ${formatNum(inv.total_amount)}</td>
                          <td class="reports-td-num">₹ ${formatNum(inv.received_amount)}</td>
                          <td class="reports-td-num reports-td-bold">₹ ${formatNum(inv.balance_amount)}</td>
                          <td><span class="outstanding-status-badge ${outstandingStatusClass(inv.status)}">${escapeHtml(inv.status || '')}</span></td>
                          <td class="outstanding-actions-cell">
                            <button type="button" class="outstanding-btn-action btn-outstanding-view" data-invoice-id="${inv.id}" data-party-name="${(p.party_name || '').replace(/"/g, '&quot;')}" title="View Invoice">View</button>
                            <button type="button" class="outstanding-btn-action btn-outstanding-payment" data-invoice-id="${inv.id}" data-party-name="${(p.party_name || '').replace(/"/g, '&quot;')}" title="Record Payment">Payment</button>
                            <button type="button" class="outstanding-btn-action btn-outstanding-pdf" data-invoice-id="${inv.id}" data-party-name="${(p.party_name || '').replace(/"/g, '&quot;')}" title="Download PDF">PDF</button>
                          </td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr class="reports-total-row outstanding-grand-row">
            <td colspan="2"><strong>Grand Total</strong></td>
            <td></td>
            <td class="reports-td-num reports-td-bold">Total Outstanding: ₹ ${formatNum(grandOutstanding)}</td>
            <td colspan="2"></td>
            <td class="reports-td-num reports-td-bold outstanding-total-overdue">Total Overdue: ₹ ${formatNum(grandOverdue)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

async function renderReports() {
  const now = new Date();
  const today = toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const firstDay = toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), 1));

  return `
    <div class="reports-page">
      <div class="reports-header">
        <h1 class="reports-title">Reports</h1>
        <div class="reports-header-tabs-wrap">
          <div class="reports-tabs reports-header-tabs" id="report-tabs">
            ${REPORT_TYPES.map(r => `<button type="button" class="reports-tab" data-report="${r.id}">${r.label}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="reports-filter-bar">
        <div class="reports-filter-inline">
          <div class="reports-inline-group">
            <label class="reports-inline-label" for="report-from">From</label>
            <input type="date" id="report-from" class="reports-inline-input" value="${firstDay}" min="1900-01-01" max="2099-12-31">
          </div>
          <div class="reports-inline-group">
            <label class="reports-inline-label" for="report-to">To</label>
            <input type="date" id="report-to" class="reports-inline-input" value="${today}" min="1900-01-01" max="2099-12-31">
          </div>
          <div class="reports-inline-group">
            <label class="reports-inline-label" for="report-quick-filter">Quick</label>
            <select id="report-quick-filter" class="reports-inline-select">
              <option value="" selected></option>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="quarter">This Quarter</option>
            </select>
          </div>
          <div class="reports-inline-group reports-party-combo-wrap">
            <label class="reports-inline-label" for="report-party-search">Party</label>
            <div class="reports-party-combo">
              <input type="text" id="report-party-search" class="reports-inline-input" placeholder="All parties – or type to filter" autocomplete="off">
              <div id="report-party-dropdown" class="reports-party-dropdown hidden"></div>
            </div>
          </div>
          <div class="reports-inline-actions">
            <button type="button" class="reports-btn-generate" id="btn-load-report">Generate Report</button>
            <button type="button" class="reports-btn-clear" id="btn-clear-filters">Clear Filters</button>
          </div>
        </div>
      </div>

      <div class="reports-data-card" id="report-content-card">
        <div class="reports-data-header" id="reports-data-header" style="display: none;">
          <h3 class="reports-data-title" id="reports-data-title"></h3>
          <div class="reports-data-actions">
            <button type="button" class="reports-btn-outline btn-report-export-excel"><span>⬇</span> Export to Excel</button>
            <button type="button" class="reports-btn-outline btn-report-export-pdf"><span>⬇</span> Export to PDF</button>
          </div>
        </div>
        <div class="reports-data-body" id="report-content">
          <div class="reports-empty" id="reports-empty">
            <div class="reports-empty-icon">📈</div>
            <p>Select a report type and click Generate Report</p>
          </div>
          <div class="reports-loading hidden" id="reports-loading">
            <div class="reports-skeleton">
              ${[1,2,3,4,5,6,7,8].map(() => `
                <div class="reports-skeleton-row">
                  <div class="reports-skeleton-cell"></div>
                  <div class="reports-skeleton-cell"></div>
                  <div class="reports-skeleton-cell"></div>
                  <div class="reports-skeleton-cell"></div>
                  <div class="reports-skeleton-cell"></div>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="reports-table-wrap hidden" id="reports-table-wrap"></div>
        </div>
      </div>
    </div>
  `;
}

function initReportsEvents() {
  let selectedReport = null;
  let selectedChip = 'month';

  document.querySelectorAll('.reports-tab').forEach(btn => btn.classList.remove('active'));

  document.getElementById('report-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-report]');
    if (btn) {
      e.preventDefault();
      document.querySelectorAll('.reports-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedReport = btn.dataset.report;
    }
  });

  document.getElementById('report-quick-filter')?.addEventListener('change', (e) => {
    const val = e.target.value;
    selectedChip = val || 'custom';
    if (val) {
      const range = getDateRange(val);
      if (range) {
        document.getElementById('report-from').value = range.fromDate;
        document.getElementById('report-to').value = range.toDate;
      }
    }
  });

  document.getElementById('report-from')?.addEventListener('change', () => {
    const q = document.getElementById('report-quick-filter');
    if (q) q.value = '';
    selectedChip = 'custom';
  });
  document.getElementById('report-to')?.addEventListener('change', () => {
    const q = document.getElementById('report-quick-filter');
    if (q) q.value = '';
    selectedChip = 'custom';
  });

  document.getElementById('btn-load-report')?.addEventListener('click', () => {
    if (!selectedReport) {
      window.showSnackbar('Please select a report type', 'error');
      return;
    }
    loadReport(selectedReport);
  });

  document.getElementById('btn-clear-filters')?.addEventListener('click', () => {
    const now = new Date();
    const today = toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
    const firstDay = toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), 1));
    document.getElementById('report-from').value = firstDay;
    document.getElementById('report-to').value = today;
    const q = document.getElementById('report-quick-filter');
    if (q) q.value = '';
    selectedChip = 'custom';
    const partyInput = document.getElementById('report-party-search');
    if (partyInput) partyInput.value = '';
    document.getElementById('report-party-dropdown')?.classList.add('hidden');
  });

  (function initPartySearchableDropdown() {
    const input = document.getElementById('report-party-search');
    const dropdown = document.getElementById('report-party-dropdown');
    if (!input || !dropdown) return;
    let partyList = [];
    let hideTimeout = null;
    let loadPromise = null;

    function ensurePartiesLoaded() {
      if (loadPromise) return loadPromise;
      const cid = window.currentUser?.companyId;
      if (!cid || !window.ibms) return Promise.resolve();
      loadPromise = window.ibms.getParties('Customer', cid).then(list => { partyList = list || []; }).catch(() => { partyList = []; });
      return loadPromise;
    }

    function filterParties(query) {
      const q = (query || '').trim().toLowerCase();
      if (!q) return partyList.slice(0, 50);
      return partyList.filter(p => (p.name || '').toLowerCase().includes(q)).slice(0, 50);
    }

    function attrEsc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    }
    function showDropdown(items) {
      dropdown.innerHTML = items.length
        ? items.map(p => `<div class="reports-party-option" data-name="${attrEsc(p.name)}">${escapeHtml(p.name || '')}</div>`).join('')
        : '<div class="reports-party-option reports-party-no-match">No matches</div>';
      dropdown.classList.remove('hidden');
    }

    function hideDropdown() {
      hideTimeout = setTimeout(() => dropdown.classList.add('hidden'), 150);
    }

    async function onInput() {
      clearTimeout(hideTimeout);
      await ensurePartiesLoaded();
      showDropdown(filterParties(input.value));
    }

    async function onFocus() {
      clearTimeout(hideTimeout);
      await ensurePartiesLoaded();
      showDropdown(filterParties(input.value));
    }

    function onBlur() {
      hideDropdown();
    }

    dropdown.addEventListener('mousedown', (e) => e.preventDefault());
    dropdown.addEventListener('click', (e) => {
      const opt = e.target.closest('.reports-party-option');
      if (!opt || opt.classList.contains('reports-party-no-match')) return;
      const name = opt.getAttribute('data-name');
      if (name !== null) {
        input.value = name;
        dropdown.classList.add('hidden');
      }
    });

    input.addEventListener('input', onInput);
    input.addEventListener('focus', onFocus);
    input.addEventListener('blur', onBlur);
  })();

  if (window.openReportType) {
    const r = window.openReportType;
    window.openReportType = null;
    const tab = document.querySelector(`.reports-tab[data-report="${r}"]`);
    if (tab) {
      document.querySelectorAll('.reports-tab').forEach(b => b.classList.remove('active'));
      tab.classList.add('active');
      selectedReport = r;
    }
  }

  document.getElementById('reports-empty')?.classList.remove('hidden');
  document.getElementById('reports-loading')?.classList.add('hidden');
  document.getElementById('reports-table-wrap')?.classList.add('hidden');
  document.getElementById('reports-data-header')?.style.setProperty('display', 'none');
  document.querySelector('.reports-data-body')?.classList.remove('gstr1-full-bleed');

  document.getElementById('report-content-card')?.addEventListener('click', (e) => {
    if (e.target.closest('.btn-gstr1-print')) {
      e.preventDefault();
      document.body.classList.add('gstr1-print-mode');
      setTimeout(() => {
        window.print();
        setTimeout(() => document.body.classList.remove('gstr1-print-mode'), 500);
      }, 100);
    }
    if (e.target.closest('.btn-gstr1-export-pdf') || e.target.closest('.btn-report-export-pdf')) {
      e.preventDefault();
      const d = window._reportExportData;
      if (!d) return;
      (async () => {
        const pdfType = d.type === 'gstr1' ? 'gstr1' : 'tableReport';
        const pdfPayload = d.type === 'outstanding' ? { title: d.title, headers: d.headers, rows: d.rows, fromDate: d.fromDate, toDate: d.toDate } : d;
        const pdfData = await window.ibms.generatePDF(pdfType, pdfPayload);
        if (!pdfData) { window.showSnackbar('Failed to generate PDF', 'error'); return; }
        const safeName = `${(d.title || 'report').replace(/\s+/g, '_')}_${d.fromDate || ''}_${d.toDate || ''}.pdf`.replace(/__/g, '_');
        const filePath = await window.ibms.showSavePDFDialog(safeName);
        if (!filePath) return;
        const result = await window.ibms.savePDFToFile(pdfData, filePath);
        if (result?.success) window.showSnackbar('PDF saved to: ' + result.path, 'success');
        else window.showSnackbar(result?.error || 'Failed', 'error');
      })();
    }
    if (e.target.closest('.btn-gstr1-export-excel') || e.target.closest('.btn-report-export-excel')) {
      e.preventDefault();
      const d = window._reportExportData;
      if (!d) return;
      (async () => {
        let rows;
        if (d.type === 'gstr1') {
          rows = (d.sales || []).map(r => ({
            GSTIN: r.gstin, 'Customer Name': r.customerName, 'State Code': r.stateCode, 'State Name': r.stateName,
            'Invoice No.': r.invoiceNo, 'Invoice Date': r.invoiceDate, 'Invoice Value': r.invoiceValue,
            'Total Tax %': r.taxPct, 'Taxable Value': r.taxableValue,
            'Central Tax': r.centralTax, 'State/UT Tax': r.stateTax, 'Integrated Tax': (r.integratedTax || 0) > 0 ? r.integratedTax : 0, CESS: r.cess, 'Total Tax': r.totalTax
          }));
        } else {
          rows = d.exportData || [];
        }
        const ext = d.type === 'gstr1' ? `GSTR1_${d.fromDate || ''}_${d.toDate || ''}.xlsx` : `${(d.title || 'report').replace(/\s+/g, '_')}_${d.fromDate || ''}_${d.toDate || ''}.xlsx`.replace(/__/g, '_');
        const filePath = await window.ibms.showSaveExcelDialog(ext);
        if (!filePath) return;
        const result = await window.ibms.exportExcelToFile(rows, filePath);
        if (result?.success) window.showSnackbar('Saved to: ' + result.path, 'success');
        else window.showSnackbar(result?.error || 'Failed', 'error');
      })();
    }

    const expandBtn = e.target.closest('.outstanding-expand-btn');
    if (expandBtn) {
      e.preventDefault();
      const row = expandBtn.closest('.outstanding-party-row');
      if (!row) return;
      const idx = row.getAttribute('data-party-index');
      const detailRow = document.querySelector(`.outstanding-detail-row[data-party-index="${idx}"]`);
      const expanded = row.getAttribute('data-expanded') === '1';
      if (detailRow) {
        detailRow.classList.toggle('hidden', expanded);
        row.setAttribute('data-expanded', expanded ? '0' : '1');
        expandBtn.textContent = expanded ? '▶' : '▼';
      }
    }
    const partyRow = e.target.closest('.outstanding-party-row');
    if (partyRow && !e.target.closest('.outstanding-expand-btn')) {
      const expandBtn = partyRow.querySelector('.outstanding-expand-btn');
      if (expandBtn) expandBtn.dispatchEvent(new Event('click', { bubbles: true }));
    }

    const sortTh = e.target.closest('.outstanding-th-sort');
    if (sortTh) {
      e.preventDefault();
      const key = sortTh.getAttribute('data-sort');
      if (!key || !window._outstandingReportData?.parties) return;
      const dir = sortTh.getAttribute('data-sort-dir') === 'asc' ? 'desc' : 'asc';
      document.querySelectorAll('.outstanding-th-sort').forEach(t => t.removeAttribute('data-sort-dir'));
      sortTh.setAttribute('data-sort-dir', dir);
      const parties = [...window._outstandingReportData.parties];
      parties.sort((a, b) => {
        let va = a[key], vb = b[key];
        if (key === 'party_name' || key === 'aging_status') {
          va = (va || '').toString().toLowerCase();
          vb = (vb || '').toString().toLowerCase();
          return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
        }
        if (key === 'oldest_due_date') {
          va = va || '';
          vb = vb || '';
          return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
        }
        if (key === 'due_days') {
          va = parseInt(va, 10) || 0;
          vb = parseInt(vb, 10) || 0;
          return dir === 'asc' ? va - vb : vb - va;
        }
        va = parseFloat(va) || 0;
        vb = parseFloat(vb) || 0;
        return dir === 'asc' ? va - vb : vb - va;
      });
      window._outstandingReportData.parties = parties;
      const grandOutstanding = parties.reduce((s, p) => s + (parseFloat(p.total_outstanding) || 0), 0);
      const grandOverdue = parties.reduce((s, p) => s + (parseFloat(p.total_overdue) || 0), 0);
      const wrap = document.getElementById('reports-table-wrap');
      if (wrap) wrap.innerHTML = buildOutstandingTableHtml(parties, grandOutstanding, grandOverdue);
    }

    const stockSortTh = e.target.closest('.stock-th-sort');
    if (stockSortTh) {
      e.preventDefault();
      const key = stockSortTh.getAttribute('data-sort');
      if (!key || !window._stockSummaryReportData?.data) return;
      const dir = stockSortTh.getAttribute('data-sort-dir') === 'asc' ? 'desc' : 'asc';
      const data = [...window._stockSummaryReportData.data];
      data.sort((a, b) => {
        let va = a[key], vb = b[key];
        if (key === 'current_stock') {
          va = parseFloat(va) || 0;
          vb = parseFloat(vb) || 0;
          return dir === 'asc' ? va - vb : vb - va;
        }
        va = (va || '').toString().toLowerCase();
        vb = (vb || '').toString().toLowerCase();
        return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
      });
      window._stockSummaryReportData.data = data;
      const wrap = document.getElementById('reports-table-wrap');
      if (wrap) wrap.innerHTML = buildStockSummaryTableHtml(data, key, dir);
    }

    const gstSortTh = e.target.closest('.gst-th-sort');
    if (gstSortTh) {
      e.preventDefault();
      const key = gstSortTh.getAttribute('data-sort');
      if (!key || !window._gstSummaryReportData?.data) return;
      const dir = gstSortTh.getAttribute('data-sort-dir') === 'asc' ? 'desc' : 'asc';
      document.querySelectorAll('.gst-th-sort').forEach(t => t.removeAttribute('data-sort-dir'));
      gstSortTh.setAttribute('data-sort-dir', dir);
      const wrap = document.getElementById('reports-table-wrap');
      if (wrap) wrap.innerHTML = buildGstSummaryTableHtml(window._gstSummaryReportData.data, key, dir);
    }

    const retailSortTh = e.target.closest('.retail-th-sort');
    if (retailSortTh) {
      e.preventDefault();
      const key = retailSortTh.getAttribute('data-sort');
      if (!key || !window._retailSummaryReportData?.data) return;
      const dir = retailSortTh.getAttribute('data-sort-dir') === 'asc' ? 'desc' : 'asc';
      const wrap = document.getElementById('reports-table-wrap');
      if (wrap) wrap.innerHTML = buildRetailSummaryTableHtml(window._retailSummaryReportData.data, key, dir);
    }

    const itemSalesSortTh = e.target.closest('.item-sales-th-sort');
    if (itemSalesSortTh) {
      e.preventDefault();
      const key = itemSalesSortTh.getAttribute('data-sort');
      if (!key || !window._itemSalesReportData?.data) return;
      const dir = itemSalesSortTh.getAttribute('data-sort-dir') === 'asc' ? 'desc' : 'asc';
      document.querySelectorAll('.item-sales-th-sort').forEach(t => t.removeAttribute('data-sort-dir'));
      itemSalesSortTh.setAttribute('data-sort-dir', dir);
      const data = [...window._itemSalesReportData.data];
      data.sort((a, b) => {
        let va = a[key], vb = b[key];
        if (key === 'tax') {
          va = (parseFloat(a.total_amount) || 0) - (parseFloat(a.total_value) || 0);
          vb = (parseFloat(b.total_amount) || 0) - (parseFloat(b.total_value) || 0);
        }
        if (key === 'item_name' || key === 'item_code') {
          va = (va || '').toString().toLowerCase();
          vb = (vb || '').toString().toLowerCase();
          return dir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (vb < va ? -1 : vb > va ? 1 : 0);
        }
        va = parseFloat(va) || 0;
        vb = parseFloat(vb) || 0;
        return dir === 'asc' ? va - vb : vb - va;
      });
      window._itemSalesReportData.data = data;
      const wrap = document.getElementById('reports-table-wrap');
      if (wrap) wrap.innerHTML = buildItemSalesTableHtml(data);
    }

    const viewBtn = e.target.closest('.btn-outstanding-view');
    if (viewBtn) {
      e.preventDefault();
      const id = parseInt(viewBtn.getAttribute('data-invoice-id'), 10);
      if (id && window.navigateTo) {
        window._openInvoiceIdOnBilling = id;
        window.navigateTo('billing-list');
      }
    }
    const paymentBtn = e.target.closest('.btn-outstanding-payment');
    if (paymentBtn) {
      e.preventDefault();
      e.stopPropagation();
      const id = parseInt(paymentBtn.getAttribute('data-invoice-id'), 10);
      const partyName = paymentBtn.getAttribute('data-party-name') || '';
      if (id) showOutstandingPaymentModal(id, () => loadReport('outstanding'), partyName);
    }
    const pdfBtn = e.target.closest('.btn-outstanding-pdf');
    if (pdfBtn) {
      e.preventDefault();
      const id = parseInt(pdfBtn.getAttribute('data-invoice-id'), 10);
      if (id && window.navigateTo) {
        window._downloadInvoicePDFId = id;
        window.navigateTo('billing-list');
      }
    }
  });
}

async function loadReport(type) {
  const content = document.getElementById('report-content');
  const wrap = document.getElementById('reports-table-wrap');
  const empty = document.getElementById('reports-empty');
  const loading = document.getElementById('reports-loading');
  const header = document.getElementById('reports-data-header');
  const titleEl = document.getElementById('reports-data-title');

  if (!content) return;

  const fromDate = document.getElementById('report-from')?.value;
  const toDate = document.getElementById('report-to')?.value;

  empty?.classList.add('hidden');
  wrap?.classList.add('hidden');
  loading?.classList.remove('hidden');
  header?.style.setProperty('display', 'none');

  try {
    let data, reportTitle, summary = { totalSales: 0, totalTax: 0, itemsSold: 0, orderCount: 0 };

    switch (type) {
      case 'itemSales':
        data = await window.ibms.getItemWiseSales(fromDate, toDate, window.currentUser?.companyId);
        reportTitle = 'Item-wise Sales';
        if (data?.length) {
          summary.totalSales = data.reduce((s, r) => s + (parseFloat(r.total_amount) || 0), 0);
          summary.itemsSold = data.reduce((s, r) => s + (parseFloat(r.total_qty) || 0), 0);
          summary.totalTax = data.reduce((s, r) => s + ((parseFloat(r.total_amount) || 0) - (parseFloat(r.total_value) || 0)), 0);
        }
        break;
      case 'stock':
        data = await window.ibms.getStockSummary(window.currentUser?.companyId);
        reportTitle = 'Stock Summary';
        break;
      case 'gst':
        data = await window.ibms.getGSTSummary(fromDate, toDate, window.currentUser?.companyId);
        reportTitle = 'GST Summary';
        if (data?.length) {
          summary.totalSales = data.reduce((s, r) => s + (parseFloat(r.taxable_value) || 0), 0);
          summary.totalTax = data.reduce((s, r) => s + (parseFloat(r.cgst) || 0) + (parseFloat(r.sgst) || 0) + (parseFloat(r.igst) || 0), 0);
          summary.orderCount = data.reduce((s, r) => s + (parseInt(r.count) || 0), 0);
        }
        break;
      case 'retail':
        data = await window.ibms.getRetailSummary(fromDate, toDate, window.currentUser?.companyId);
        reportTitle = 'Retail Summary';
        if (data?.length) {
          summary.totalSales = data.reduce((s, r) => s + (parseFloat(r.total) || 0), 0);
          summary.totalTax = data.reduce((s, r) => s + ((parseFloat(r.total) || 0) - (parseFloat(r.taxable_value) || 0)), 0);
          summary.orderCount = data.reduce((s, r) => s + (parseInt(r.count) || 0), 0);
        }
        break;
      case 'outstanding': {
        const partySearch = document.getElementById('report-party-search')?.value?.trim() || '';
        const res = await window.ibms.getOutstandingReport(window.currentUser?.companyId, {
          fromDate, toDate, partySearch, invoiceNoSearch: '', statusFilter: '', amountGreaterThan: ''
        });
        data = res;
        reportTitle = 'Outstanding Balances';
        break;
      }
      case 'gstFiling': {
        const company = await window.ibms.getCompany(window.currentUser?.companyId);
        data = await window.ibms.getGSTR1Report(fromDate, toDate, window.currentUser?.companyId);
        reportTitle = 'GSTR-1 (Sales)';
        if (data?.length) {
          summary.totalSales = data.reduce((s, r) => s + (parseFloat(r.invoiceValue) || 0), 0);
          summary.totalTax = data.reduce((s, r) => s + (parseFloat(r.totalTax) || 0), 0);
          summary.orderCount = data.length;
        }
        break;
      }
    }

    const cid = window.currentUser?.companyId;
    const invoices = type !== 'stock' && type !== 'outstanding' ? await window.ibms.getInvoices({ fromDate, toDate, companyId: cid }) : [];
    if (invoices?.length && (summary.orderCount === 0 || type === 'itemSales')) {
      summary.orderCount = invoices.length;
      if (summary.totalSales === 0) {
        summary.totalSales = invoices.reduce((s, i) => s + (parseFloat(i.total_amount) || 0), 0);
      }
    }
    loading?.classList.add('hidden');

    const outstandingEmpty = type === 'outstanding' && (!data?.parties || data.parties.length === 0);
    const otherEmpty = !data || (Array.isArray(data) && data.length === 0) || (type === 'gstFiling' && (!data || data.length === 0));
    if (outstandingEmpty || otherEmpty) {
      empty?.classList.remove('hidden');
      empty.innerHTML = type === 'gstFiling'
        ? `<div class="reports-empty-icon">📋</div><p>No GST records found for selected period.</p><p class="reports-empty-hint">Try adjusting the date range.</p>`
        : type === 'outstanding'
          ? `<div class="reports-empty-icon">📋</div><p>No outstanding balances found.</p><p class="reports-empty-hint">Try adjusting filters or date range.</p>`
          : `<div class="reports-empty-icon">📈</div><p>No report data available</p><p class="reports-empty-hint">Try adjusting the date range.</p>`;
      wrap?.classList.add('hidden');
      header?.style.setProperty('display', 'none');
      document.querySelector('.reports-data-body')?.classList.remove('gstr1-full-bleed');
      window._reportExportData = null;
      return;
    }

    empty?.classList.add('hidden');
    const dataBody = document.querySelector('.reports-data-body');
    if (type === 'gstFiling') {
      header?.style.setProperty('display', 'none');
      dataBody?.classList.add('gstr1-full-bleed');
    } else {
      header?.style.setProperty('display', 'flex');
      titleEl.textContent = reportTitle;
      dataBody?.classList.remove('gstr1-full-bleed');
    }

    let tableHtml = '';
    let exportData = [];

    if (type === 'itemSales') {
      exportData = data.map(r => ({ 'Item Name': r.item_name, Code: r.item_code, Qty: r.total_qty, 'Taxable Value (₹)': r.total_value, 'Tax (₹)': ((r.total_amount || 0) - (r.total_value || 0)).toFixed(2), 'Total Amount (₹)': r.total_amount }));
      tableHtml = buildItemSalesTableHtml(data);
      window._reportExportData = { type: 'tableReport', title: reportTitle, headers: ['Item Name', 'Code', 'Qty', 'Taxable Value (₹)', 'Tax (₹)', 'Total Amount (₹)'], rows: data.map(r => [r.item_name, r.item_code, r.total_qty, (r.total_value || 0).toFixed(2), ((r.total_amount || 0) - (r.total_value || 0)).toFixed(2), (r.total_amount || 0).toFixed(2)]), exportData, fromDate, toDate };
      window._itemSalesReportData = { data: [...data], fromDate, toDate };
    } else if (type === 'stock') {
      exportData = data.map(r => ({ 'Item Name': r.name, Code: r.item_code, Category: r.category_name || '-', Brand: r.brand_name || '-', 'Stock Quantity': r.current_stock, Unit: r.unit || '-' }));
      tableHtml = buildStockSummaryTableHtml(data);
      window._reportExportData = { type: 'tableReport', title: reportTitle, headers: ['Item Name', 'Code', 'Category', 'Brand', 'Stock Quantity', 'Unit'], rows: data.map(r => [r.name, r.item_code, r.category_name || '-', r.brand_name || '-', r.current_stock, r.unit || '-']), exportData, fromDate, toDate };
      window._stockSummaryReportData = { data: [...data] };
    } else if (type === 'gst') {
      const gstHeaders = ['Date', 'Item Name', 'No. of Invoices', 'Taxable Amount (₹)', 'CGST (₹)', 'SGST (₹)', 'IGST (₹)', 'Total GST (₹)', 'Invoice Total (₹)'];
      exportData = data.map(r => {
        const cgst = parseFloat(r.cgst) || 0, sgst = parseFloat(r.sgst) || 0, igst = parseFloat(r.igst) || 0;
        return {
          Date: r.invoice_date,
          'Item Name': r.item_name ?? r.name ?? '',
          'No. of Invoices': r.count,
          'Taxable Amount (₹)': r.taxable_value,
          'CGST (₹)': r.cgst,
          'SGST (₹)': r.sgst,
          'IGST (₹)': r.igst,
          'Total GST (₹)': cgst + sgst + igst,
          'Invoice Total (₹)': r.total
        };
      });
      tableHtml = buildGstSummaryTableHtml(data, 'invoice_date', 'desc');
      const gstRows = data.map(r => {
        const cgst = parseFloat(r.cgst) || 0, sgst = parseFloat(r.sgst) || 0, igst = parseFloat(r.igst) || 0;
        return [r.invoice_date, r.item_name ?? r.name ?? '', r.count, (r.taxable_value || 0).toFixed(2), (r.cgst || 0).toFixed(2), (r.sgst || 0).toFixed(2), (igst || 0).toFixed(2), (cgst + sgst + igst).toFixed(2), (r.total || 0).toFixed(2)];
      });
      window._reportExportData = { type: 'tableReport', title: reportTitle, headers: gstHeaders, rows: gstRows, exportData, fromDate, toDate };
      window._gstSummaryReportData = { data: [...data] };
    } else if (type === 'retail') {
      exportData = data.map(r => ({
        Date: r.invoice_date,
        'Item Name': r.item_name ?? r.name ?? '',
        Qty: r.quantity,
        'Gross Sales (₹)': r.total,
        'Discount (₹)': 0,
        'Taxable Amount (₹)': r.taxable_value,
        'Tax (₹)': (parseFloat(r.cgst_amount) || 0) + (parseFloat(r.sgst_amount) || 0),
        'Net Sales (₹)': r.total
      }));
      tableHtml = buildRetailSummaryTableHtml(data, 'invoice_date', 'desc');
      window._reportExportData = { type: 'tableReport', title: reportTitle, headers: ['Date', 'Item Name', 'Qty', 'Gross Sales (₹)', 'Discount (₹)', 'Taxable Amount (₹)', 'Tax (₹)', 'Net Sales (₹)'], rows: data.map(r => [r.invoice_date, r.item_name ?? r.name ?? '', (r.quantity || 0).toFixed(2), (r.total || 0).toFixed(2), '0.00', (r.taxable_value || 0).toFixed(2), ((parseFloat(r.cgst_amount) || 0) + (parseFloat(r.sgst_amount) || 0)).toFixed(2), (r.total || 0).toFixed(2)]), exportData, fromDate, toDate };
      window._retailSummaryReportData = { data: [...data] };
    } else if (type === 'outstanding') {
      const parties = data.parties || [];
      const grandOutstanding = data.grandTotalOutstanding ?? 0;
      const grandOverdue = data.grandTotalOverdue ?? 0;
      tableHtml = buildOutstandingTableHtml(parties, grandOutstanding, grandOverdue);
      const exportData = parties.map(p => ({
        'Party Name': p.party_name || '',
        'Total Invoices': p.total_invoices ?? 0,
        'Total Outstanding': p.total_outstanding ?? 0,
        'Oldest Due Date': p.oldest_due_date || '',
        'Aging Status': getOutstandingAgingStatusText(p),
        'Due Days': p.due_days ?? 0
      }));
      const exportRows = parties.map(p => [
        p.party_name || '',
        p.total_invoices ?? 0,
        (p.total_outstanding ?? 0).toFixed(2),
        p.oldest_due_date || '',
        getOutstandingAgingStatusText(p),
        String(p.due_days ?? 0)
      ]);
      const exportHeaders = ['Party Name', 'Total Invoices', 'Total Outstanding', 'Oldest Due Date', 'Aging Status', 'Due Days'];
      window._reportExportData = {
        type: 'outstanding',
        parties,
        grandTotalOutstanding: grandOutstanding,
        grandTotalOverdue: grandOverdue,
        fromDate,
        toDate,
        exportData,
        title: 'Outstanding Balances',
        headers: exportHeaders,
        rows: exportRows
      };
      window._outstandingReportData = { parties };
    } else if (type === 'gstFiling') {
      const company = await window.ibms.getCompany(window.currentUser?.companyId);
      const generatedOn = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
      const totalInvoices = data.length;
      const totalTaxable = data.reduce((s, r) => s + (parseFloat(r.taxableValue) || 0), 0);
      const totalCGST = data.reduce((s, r) => s + (parseFloat(r.centralTax) || 0), 0);
      const totalSGST = data.reduce((s, r) => s + (parseFloat(r.stateTax) || 0), 0);
      const totalIGST = data.reduce((s, r) => s + (parseFloat(r.integratedTax) || 0), 0);
      const totalCESS = data.reduce((s, r) => s + (parseFloat(r.cess) || 0), 0);
      const grandTotal = data.reduce((s, r) => s + (parseFloat(r.invoiceValue) || 0), 0);
      const totalTax = data.reduce((s, r) => s + (parseFloat(r.totalTax) || 0), 0);

      const salesRows = (data || []).map(r => `
        <tr>
          <td class="gstr1-col-frozen">${escapeHtml(r.gstin || '')}</td>
          <td class="gstr1-col-frozen">${escapeHtml(r.customerName || '')}</td>
          <td>${r.stateCode || ''}</td>
          <td>${escapeHtml(r.stateName || '')}</td>
          <td>${escapeHtml(r.invoiceNo || '')}</td>
          <td>${r.invoiceDate || ''}</td>
          <td class="gstr1-num">₹ ${formatNum(r.invoiceValue)}</td>
          <td class="gstr1-num">${r.taxPct || ''}%</td>
          <td class="gstr1-num">₹ ${formatNum(r.taxableValue)}</td>
          <td class="gstr1-num">₹ ${formatNum(r.centralTax)}</td>
          <td class="gstr1-num">₹ ${formatNum(r.stateTax)}</td>
          <td class="gstr1-num">₹ ${formatNum((r.integratedTax || 0) > 0 ? r.integratedTax : 0)}</td>
          <td class="gstr1-num">₹ ${formatNum(r.cess)}</td>
          <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(r.totalTax)}</td>
        </tr>
      `).join('');

      tableHtml = `
        <div class="gstr1-report" id="gstr1-report">
          <div class="gstr1-doc-header">
            <div class="gstr1-doc-header-left">
              <div class="gstr1-doc-title">GSTR-1 (Sales Report)</div>
              <div class="gstr1-doc-line">Company Name: ${escapeHtml(company?.name || '')}</div>
              <div class="gstr1-doc-line">GSTIN: ${escapeHtml(company?.gstin || '')}</div>
            </div>
            <div class="gstr1-doc-header-right">
              <div class="gstr1-doc-line"><strong>Report Period</strong></div>
              <div class="gstr1-doc-line">${formatDateReport(fromDate)} — ${formatDateReport(toDate)}</div>
              <div class="gstr1-doc-line gstr1-doc-muted">Generated On: ${generatedOn}</div>
            </div>
          </div>
          <div class="gstr1-divider"></div>
          <div class="gstr1-action-bar">
            <button type="button" class="gstr1-btn-outline btn-gstr1-export-excel">⬇ Export to Excel</button>
            <button type="button" class="gstr1-btn-outline btn-gstr1-export-pdf">⬇ Export to PDF</button>
            <button type="button" class="gstr1-btn-outline btn-gstr1-print">🖨 Print</button>
          </div>
          <div class="gstr1-summary-strip">
            <span><strong>Total Invoices:</strong> ${totalInvoices}</span>
            <span class="gstr1-summary-sep">|</span>
            <span><strong>Taxable Amount:</strong> ₹${formatNum(totalTaxable)}</span>
            <span class="gstr1-summary-sep">|</span>
            <span><strong>CGST:</strong> ₹${formatNum(totalCGST)}</span>
            <span class="gstr1-summary-sep">|</span>
            <span><strong>SGST:</strong> ₹${formatNum(totalSGST)}</span>
            <span class="gstr1-summary-sep">|</span>
            <span><strong>IGST:</strong> ₹${formatNum(totalIGST)}</span>
            <span class="gstr1-summary-sep">|</span>
            <span><strong>Grand Total:</strong> ₹${formatNum(grandTotal)}</span>
          </div>
          <div class="gstr1-table-wrap">
            <table class="gstr1-table">
              <thead>
                <tr>
                  <th class="gstr1-col-frozen">GSTIN</th>
                  <th class="gstr1-col-frozen">Customer Name</th>
                  <th>State Code</th>
                  <th>State</th>
                  <th>Invoice No</th>
                  <th>Invoice Date</th>
                  <th class="gstr1-th-num">Invoice Value</th>
                  <th class="gstr1-th-num">Tax %</th>
                  <th class="gstr1-th-num">Taxable Amount</th>
                  <th class="gstr1-th-num">CGST</th>
                  <th class="gstr1-th-num">SGST</th>
                  <th class="gstr1-th-num">IGST</th>
                  <th class="gstr1-th-num">CESS</th>
                  <th class="gstr1-th-num">Total Tax</th>
                </tr>
              </thead>
              <tbody>${salesRows}</tbody>
              <tfoot>
                <tr class="gstr1-total-row">
                  <td colspan="6" class="gstr1-total-label"><strong>Total</strong></td>
                  <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(grandTotal)}</td>
                  <td class="gstr1-num">—</td>
                  <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(totalTaxable)}</td>
                  <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(totalCGST)}</td>
                  <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(totalSGST)}</td>
                  <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(totalIGST)}</td>
                  <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(totalCESS)}</td>
                  <td class="gstr1-num gstr1-num-bold">₹ ${formatNum(totalTax)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      `;
      window._reportExportData = { type: 'gstr1', company, sales: data || [], fromDate, toDate };
    }

    wrap.innerHTML = tableHtml;
    wrap?.classList.remove('hidden');

  } catch (err) {
    loading?.classList.add('hidden');
    empty?.classList.remove('hidden');
    empty.innerHTML = `
      <div class="reports-empty-icon">⚠</div>
      <p>Failed to load report</p>
      <p class="reports-empty-hint">${escapeHtml(err?.message || 'Please try again.')}</p>
    `;
    window.showSnackbar(err?.message || 'Failed to load report', 'error');
  }
}
