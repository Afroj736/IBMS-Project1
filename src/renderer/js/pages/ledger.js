/**
 * Party Ledger - Modern enterprise-level transaction history
 */

function formatLedgerDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T12:00:00');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const day = String(d.getDate()).padStart(2, '0');
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

function formatAmount(n) {
  if (n == null || n === '' || isNaN(n)) return '—';
  return parseFloat(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function renderLedger() {
  const cid = window.currentUser?.companyId;
  const parties = await window.ibms.getParties('Customer', cid);
  const today = new Date().toISOString().split('T')[0];
  const firstDay = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];

  const defaultPartyId = window._searchOpenLedgerPartyId ? String(window._searchOpenLedgerPartyId) : '';

  return `
    <div class="ledger-page">
      <div class="ledger-header">
        <div>
          <h1 class="ledger-title">Party Ledger</h1>
          <p class="ledger-subtitle">View and export detailed transaction history</p>
        </div>
      </div>

      <div class="ledger-summary-cards" id="ledger-summary-cards">
        <div class="ledger-summary-card">
          <span class="ledger-summary-label">Total Debit</span>
          <span class="ledger-summary-value" id="ledger-total-debit">₹0.00</span>
        </div>
        <div class="ledger-summary-card">
          <span class="ledger-summary-label">Total Credit</span>
          <span class="ledger-summary-value" id="ledger-total-credit">₹0.00</span>
        </div>
        <div class="ledger-summary-card">
          <span class="ledger-summary-label">Closing Balance</span>
          <span class="ledger-summary-value" id="ledger-closing-balance">₹0.00</span>
        </div>
      </div>

      <div class="ledger-filter-card">
        <div class="ledger-filter-grid">
          <div class="ledger-filter-group ledger-filter-party">
            <label>Party</label>
            <select id="ledger-party">
              <option value="">Select Party</option>
              ${parties.map(p => `<option value="${p.id}" ${String(p.id) === defaultPartyId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="ledger-filter-group">
            <label>From Date</label>
            <input type="date" id="ledger-from" value="${firstDay}" min="1900-01-01" max="2099-12-31">
          </div>
          <div class="ledger-filter-group">
            <label>To Date</label>
            <input type="date" id="ledger-to" value="${today}" min="1900-01-01" max="2099-12-31">
          </div>
          <div class="ledger-filter-group">
            <label>Invoice Type</label>
            <select id="ledger-type">
              <option value="">All</option>
              <option value="GST">GST</option>
              <option value="Retail">Retail</option>
            </select>
          </div>
          <div class="ledger-filter-group ledger-filter-btn-wrap">
            <button type="button" class="ledger-btn-primary" id="btn-load-ledger">Load Ledger</button>
          </div>
        </div>
      </div>

      <div class="ledger-actions-bar" id="ledger-actions-bar" style="display: none;">
        <button type="button" class="ledger-btn-secondary" id="btn-export-excel">
          <span class="ledger-btn-icon">📊</span> Export to Excel
        </button>
        <button type="button" class="ledger-btn-secondary" id="btn-export-pdf">
          <span class="ledger-btn-icon">📄</span> Export to PDF
        </button>
      </div>

      <div class="ledger-table-card" id="ledger-table-card">
        <div class="ledger-table-header" id="ledger-table-header" style="display: none;">
          <h3 class="ledger-party-name" id="ledger-party-name"></h3>
          <p class="ledger-period" id="ledger-period"></p>
        </div>
        <div class="ledger-table-wrap" id="ledger-table-wrap">
          <div class="ledger-empty" id="ledger-empty">
            <div class="ledger-empty-icon">📒</div>
            <p>Select a party and click Load Ledger to view transactions</p>
          </div>
          <div class="ledger-loading hidden" id="ledger-loading">
            <div class="ledger-skeleton">
              ${[1,2,3,4,5,6,7].map(() => `
                <div class="ledger-skeleton-row">
                  <div class="ledger-skeleton-cell ledger-skeleton-date"></div>
                  <div class="ledger-skeleton-cell ledger-skeleton-particulars"></div>
                  <div class="ledger-skeleton-cell ledger-skeleton-amount"></div>
                  <div class="ledger-skeleton-cell ledger-skeleton-amount"></div>
                  <div class="ledger-skeleton-cell ledger-skeleton-amount"></div>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="ledger-table-container hidden" id="ledger-table-container">
            <div class="ledger-summary-bar hidden" id="ledger-summary-bar">
              <span class="ledger-summary-bar-item"><strong>Total Invoices:</strong> <span id="ledger-bar-invoices">0</span></span>
              <span class="ledger-summary-bar-sep"></span>
              <span class="ledger-summary-bar-item"><strong>Total Debits:</strong> <span id="ledger-bar-debits">₹0.00</span></span>
              <span class="ledger-summary-bar-sep"></span>
              <span class="ledger-summary-bar-item"><strong>Total Credits:</strong> <span id="ledger-bar-credits">₹0.00</span></span>
              <span class="ledger-summary-bar-sep"></span>
              <span class="ledger-summary-bar-item"><strong>Balance Total:</strong> <span id="ledger-bar-balance">₹0.00</span></span>
            </div>
            <table class="ledger-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Particulars</th>
                  <th class="ledger-th-num">Debit (₹)</th>
                  <th class="ledger-th-num">Credit (₹)</th>
                  <th class="ledger-th-num">Balance (₹)</th>
                </tr>
              </thead>
              <tbody id="ledger-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

function initLedgerEvents() {
  if (window._searchOpenLedgerPartyId) {
    window._searchOpenLedgerPartyId = null;
    setTimeout(() => loadLedger(), 150);
  }
  document.getElementById('btn-load-ledger')?.addEventListener('click', loadLedger);
  document.getElementById('btn-export-excel')?.addEventListener('click', exportLedgerExcel);
  document.getElementById('btn-export-pdf')?.addEventListener('click', exportLedgerPDF);
}

async function loadLedger() {
  const partyId = document.getElementById('ledger-party')?.value;
  if (!partyId) {
    window.showSnackbar('Select a party', 'error');
    return;
  }

  const fromDate = document.getElementById('ledger-from')?.value;
  const toDate = document.getElementById('ledger-to')?.value;
  const invoiceType = document.getElementById('ledger-type')?.value || null;

  const emptyEl = document.getElementById('ledger-empty');
  const loadingEl = document.getElementById('ledger-loading');
  const tableEl = document.getElementById('ledger-table-container');
  const actionsBar = document.getElementById('ledger-actions-bar');
  const tableHeader = document.getElementById('ledger-table-header');
  const summaryBar = document.getElementById('ledger-summary-bar');

  emptyEl?.classList.add('hidden');
  loadingEl?.classList.remove('hidden');
  tableEl?.classList.add('hidden');

  try {
    const cid = window.currentUser?.companyId;
    const entries = await window.ibms.getLedger(parseInt(partyId), fromDate, toDate, invoiceType, cid);
    const parties = await window.ibms.getParties(null, cid);
    const party = parties.find(p => p.id === parseInt(partyId));

    loadingEl?.classList.add('hidden');

    const totalDebit = entries.reduce((s, e) => s + (parseFloat(e.debit_amount) || 0), 0);
    const totalCredit = entries.reduce((s, e) => s + (parseFloat(e.credit_amount) || 0), 0);
    const totalInvoices = entries.filter(e => (e.entry_type || '') === 'Invoice').length;
    const lastEntry = entries[entries.length - 1];
    const closingBalance = lastEntry ? (parseFloat(lastEntry.balance) || 0) : 0;
    const closingType = lastEntry?.balance_type || 'Debit';
    const balanceDisplay = closingType === 'Credit' ? -closingBalance : closingBalance;

    document.getElementById('ledger-total-debit').textContent = '₹' + formatAmount(totalDebit);
    document.getElementById('ledger-total-credit').textContent = '₹' + formatAmount(totalCredit);
    document.getElementById('ledger-closing-balance').textContent = '₹' + formatAmount(balanceDisplay);

    if (summaryBar) {
      summaryBar.innerHTML = `
        <span class="ledger-summary-bar-item"><strong>Total Invoices:</strong> <span id="ledger-bar-invoices">${totalInvoices}</span></span>
        <span class="ledger-summary-bar-sep"></span>
        <span class="ledger-summary-bar-item"><strong>Total Debits:</strong> <span id="ledger-bar-debits">₹${formatAmount(totalDebit)}</span></span>
        <span class="ledger-summary-bar-sep"></span>
        <span class="ledger-summary-bar-item"><strong>Total Credits:</strong> <span id="ledger-bar-credits">₹${formatAmount(totalCredit)}</span></span>
        <span class="ledger-summary-bar-sep"></span>
        <span class="ledger-summary-bar-item"><strong>Balance Total:</strong> <span id="ledger-bar-balance">₹${formatAmount(balanceDisplay)}</span></span>
      `;
    }

    if (entries.length === 0) {
      emptyEl?.classList.remove('hidden');
      emptyEl.innerHTML = `
        <div class="ledger-empty-icon">📒</div>
        <p>No transactions found</p>
        <p class="ledger-empty-hint">Try adjusting the date range or filters.</p>
      `;
      tableEl?.classList.add('hidden');
      tableHeader?.style.setProperty('display', 'none');
      actionsBar?.style.setProperty('display', 'none');
      summaryBar?.classList.add('hidden');
    } else {
      emptyEl?.classList.add('hidden');
      tableHeader?.style.setProperty('display', 'block');
      tableHeader.querySelector('#ledger-party-name').textContent = party?.name || 'Ledger';
      tableHeader.querySelector('#ledger-period').textContent = `Period: ${formatLedgerDate(fromDate)} – ${formatLedgerDate(toDate)}`;
      summaryBar?.classList.remove('hidden');

      const rows = entries.map(e => {
        const debit = e.debit_amount ? parseFloat(e.debit_amount) : null;
        const credit = e.credit_amount ? parseFloat(e.credit_amount) : null;
        const balance = parseFloat(e.balance) || 0;
        const balType = e.balance_type || 'Debit';
        const debitHtml = debit != null ? `<span class="ledger-debit">${formatAmount(debit)}</span>` : '—';
        const creditHtml = credit != null ? `<span class="ledger-credit">${formatAmount(credit)}</span>` : '—';
        const balanceHtml = `<span class="ledger-balance">${balType === 'Credit' ? '-' : ''}${formatAmount(balance)}</span>`;
        const particulars = escapeHtml(e.narration || e.reference_no || '-');
        return `
          <tr>
            <td>${formatLedgerDate(e.entry_date)}</td>
            <td>${particulars}</td>
            <td class="ledger-num">${debitHtml}</td>
            <td class="ledger-num">${creditHtml}</td>
            <td class="ledger-num ledger-balance-cell">${balanceHtml}</td>
          </tr>
        `;
      }).join('');

      document.getElementById('ledger-tbody').innerHTML = rows;
      tableEl?.classList.remove('hidden');
      actionsBar?.style.setProperty('display', 'flex');
    }

    window._ledgerData = { entries, party, fromDate, toDate, invoiceType };
  } catch (err) {
    loadingEl?.classList.add('hidden');
    emptyEl?.classList.remove('hidden');
    emptyEl.innerHTML = `
      <div class="ledger-empty-icon">⚠</div>
      <p>Failed to load ledger</p>
      <p class="ledger-empty-hint">${escapeHtml(err?.message || 'Please try again.')}</p>
    `;
    window.showSnackbar(err?.message || 'Failed to load ledger', 'error');
  }
}

async function exportLedgerExcel() {
  const data = window._ledgerData;
  if (!data) {
    window.showSnackbar('Load ledger first', 'error');
    return;
  }
  try {
    const rows = (data.entries || []).map(e => ({
      Date: e.entry_date || '',
      Particulars: (e.narration || e.reference_no || '').toString(),
      Debit: e.debit_amount ?? '',
      Credit: e.credit_amount ?? '',
      Balance: (e.balance_type === 'Credit' ? '-' : '') + (e.balance ?? '')
    }));
    const safeName = (data.party?.name || 'ledger').replace(/[/\\?*:|"]/g, '_');
    const defaultName = `ledger_${safeName}_${data.fromDate || ''}_${data.toDate || ''}.xlsx`.replace(/__/g, '_').replace(/\.xlsx\.xlsx$/i, '.xlsx');
    const filePath = await window.ibms.showSaveExcelDialog(defaultName);
    if (!filePath) return;
    const result = await window.ibms.exportExcelToFile(rows, filePath);
    if (result?.success) {
      window.showSnackbar('Ledger saved to: ' + result.path, 'success');
    } else {
      window.showSnackbar(result?.error || 'Failed to save Excel', 'error');
    }
  } catch (err) {
    window.showSnackbar(err?.message || 'Export failed', 'error');
  }
}

async function exportLedgerPDF() {
  const data = window._ledgerData;
  if (!data) {
    window.showSnackbar('Load ledger first', 'error');
    return;
  }
  try {
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    const pdfData = await window.ibms.generatePDF('ledger', {
      company,
      party: data.party,
      entries: data.entries,
      fromDate: data.fromDate,
      toDate: data.toDate
    });
    if (!pdfData) {
      window.showSnackbar('Failed to generate PDF', 'error');
      return;
    }
    const safeName = (data.party?.name || 'ledger').replace(/[/\\?*:|"]/g, '_');
    const defaultName = `ledger_${safeName}_${data.fromDate || ''}_${data.toDate || ''}.pdf`.replace(/__/g, '_');
    const filePath = await window.ibms.showSavePDFDialog(defaultName);
    if (!filePath) return;
    const result = await window.ibms.savePDFToFile(pdfData, filePath);
    if (result?.success) {
      window.showSnackbar('Ledger saved to: ' + result.path, 'success');
    } else {
      window.showSnackbar(result?.error || 'Failed to save PDF', 'error');
    }
  } catch (err) {
    window.showSnackbar(err?.message || 'Export failed', 'error');
  }
}
