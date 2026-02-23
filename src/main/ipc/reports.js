/**
 * IPC Handlers for Reports
 */

const { getDatabase } = require('../../database/init');

// GST State codes for GSTR-1 (India)
const STATE_CODES = {
  'Jammu and Kashmir': '01', 'Jammu & Kashmir': '01', 'Himachal Pradesh': '02', 'Punjab': '03',
  'Chandigarh': '04', 'Uttarakhand': '05', 'Haryana': '06', 'Delhi': '07', 'Rajasthan': '08',
  'Uttar Pradesh': '09', 'Bihar': '10', 'Sikkim': '11', 'Arunachal Pradesh': '12', 'Nagaland': '13',
  'Manipur': '14', 'Mizoram': '15', 'Tripura': '16', 'Meghalaya': '17', 'Assam': '18',
  'West Bengal': '19', 'Jharkhand': '20', 'Odisha': '21', 'Chhattisgarh': '22', 'Madhya Pradesh': '23',
  'Gujarat': '24', 'Dadra and Nagar Haveli': '26', 'Dadra & Nagar Haveli': '26', 'Maharashtra': '27',
  'Karnataka': '29', 'Goa': '30', 'Lakshadweep': '31', 'Kerala': '32', 'Tamil Nadu': '33',
  'Puducherry': '34', 'Andaman and Nicobar': '35', 'Andaman & Nicobar': '35', 'Telangana': '36',
  'Andhra Pradesh': '37', 'Ladakh': '38', 'Other Territory': '97'
};

function getStateCode(stateName) {
  if (!stateName) return '';
  const s = String(stateName).trim();
  return STATE_CODES[s] || STATE_CODES[s.replace(/\s*&\s*/g, ' and ')] || '';
}

module.exports = function(ipcMain) {
  ipcMain.handle('reports:partyLedger', async (event, partyId, fromDate, toDate, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    let sql = `SELECT * FROM ledger_entries le JOIN parties p ON le.party_id = p.id WHERE p.company_id = ? AND le.party_id = ?`;
    const params = [cid, partyId];
    if (fromDate) { sql += ' AND le.entry_date >= ?'; params.push(fromDate); }
    if (toDate) { sql += ' AND le.entry_date <= ?'; params.push(toDate); }
    sql += ' ORDER BY le.entry_date, le.id';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('reports:itemWiseSales', async (event, fromDate, toDate, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    let sql = `
      SELECT it.name as item_name, it.item_code, SUM(ii.quantity) as total_qty, SUM(ii.taxable_value) as total_value, SUM(ii.total_amount) as total_amount
      FROM invoice_items ii 
      JOIN items it ON ii.item_id = it.id AND it.company_id = ?
      JOIN invoices i ON ii.invoice_id = i.id AND i.company_id = ?
      WHERE i.is_cancelled = 0
    `;
    const params = [cid, cid];
    if (fromDate) { sql += ' AND i.invoice_date >= ?'; params.push(fromDate); }
    if (toDate) { sql += ' AND i.invoice_date <= ?'; params.push(toDate); }
    sql += ' GROUP BY ii.item_id ORDER BY total_qty DESC';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('reports:stockSummary', async (event, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    return db.prepare(`
      SELECT i.id, i.item_code, i.name, i.current_stock, i.unit, b.name as brand_name, c.name as category_name
      FROM items i
      LEFT JOIN brands b ON i.brand_id = b.id AND b.company_id = ?
      LEFT JOIN categories c ON i.category_id = c.id AND c.company_id = ?
      WHERE i.company_id = ? AND i.is_active = 1
      ORDER BY i.current_stock ASC
    `).all(cid, cid, cid);
  });

  ipcMain.handle('reports:gstSummary', async (event, fromDate, toDate, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    let sql = `
      SELECT i.invoice_date, it.name AS "item_name",
        COUNT(DISTINCT i.id) as count,
        SUM(ii.taxable_value) as taxable_value,
        SUM(ii.cgst_amount) as cgst, SUM(ii.sgst_amount) as sgst, SUM(ii.igst_amount) as igst,
        SUM(ii.total_amount) as total
      FROM invoice_items ii
      JOIN invoices i ON ii.invoice_id = i.id AND i.company_id = ? AND i.is_cancelled = 0 AND i.invoice_type = 'GST'
      JOIN items it ON ii.item_id = it.id AND it.company_id = ?
    `;
    const params = [cid, cid];
    if (fromDate) { sql += ' AND i.invoice_date >= ?'; params.push(fromDate); }
    if (toDate) { sql += ' AND i.invoice_date <= ?'; params.push(toDate); }
    sql += ' GROUP BY i.invoice_date, ii.item_id ORDER BY i.invoice_date DESC, it.name ASC';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('reports:retailSummary', async (event, fromDate, toDate, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    let sql = `
      SELECT i.invoice_date, it.name AS "item_name", it.item_code,
        SUM(ii.quantity) as quantity,
        SUM(ii.taxable_value) as taxable_value,
        SUM(ii.cgst_amount) as cgst_amount, SUM(ii.sgst_amount) as sgst_amount, SUM(ii.total_amount) as total
      FROM invoice_items ii
      JOIN invoices i ON ii.invoice_id = i.id AND i.company_id = ? AND i.is_cancelled = 0 AND i.invoice_type = 'Retail'
      JOIN items it ON ii.item_id = it.id AND it.company_id = ?
    `;
    const params = [cid, cid];
    if (fromDate) { sql += ' AND i.invoice_date >= ?'; params.push(fromDate); }
    if (toDate) { sql += ' AND i.invoice_date <= ?'; params.push(toDate); }
    sql += ' GROUP BY i.invoice_date, ii.item_id ORDER BY i.invoice_date DESC, it.name ASC';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('reports:outstandingBalances', async (event, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const parties = db.prepare('SELECT id, name, party_type FROM parties WHERE company_id = ? AND is_active = 1').all(cid);
    const result = [];
    for (const p of parties) {
      const last = db.prepare('SELECT balance, balance_type FROM ledger_entries WHERE party_id = ? ORDER BY id DESC LIMIT 1').get(p.id);
      if (!last) continue;
      const bal = last.balance_type === 'Debit' ? last.balance : -last.balance;
      if (bal > 0) result.push({ ...p, balance: bal, balanceType: last.balance_type });
    }
    return result.sort((a, b) => b.balance - a.balance);
  });

  const CREDIT_DAYS = 30;
  function addDays(dateStr, days) {
    const d = new Date(dateStr + 'T12:00:00');
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  }
  function daysBetween(fromStr, toStr) {
    const a = new Date(fromStr + 'T12:00:00');
    const b = new Date(toStr + 'T12:00:00');
    return Math.floor((b - a) / (24 * 60 * 60 * 1000));
  }

  ipcMain.handle('reports:outstandingReport', async (event, companyId, filters = {}) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const today = new Date().toISOString().split('T')[0];
    const partySearch = (filters.partySearch || '').trim().toLowerCase();
    const invoiceNoSearch = (filters.invoiceNoSearch || '').trim();
    const statusFilter = (filters.statusFilter || '').trim();
    const amountMin = parseFloat(filters.amountGreaterThan) || 0;
    const fromDate = filters.fromDate || null;
    const toDate = filters.toDate || null;

    let parties = db.prepare('SELECT id, name, party_type FROM parties WHERE company_id = ? AND is_active = 1').all(cid);
    if (partySearch) {
      parties = parties.filter(p => (p.name || '').toLowerCase().includes(partySearch));
    }

    const result = [];
    let grandTotalOutstanding = 0;
    let grandTotalOverdue = 0;

    for (const p of parties) {
      let sql = `
        SELECT id, invoice_no, invoice_date, total_amount, received_amount, balance_amount
        FROM invoices
        WHERE party_id = ? AND company_id = ? AND is_cancelled = 0
      `;
      const params = [p.id, cid];
      if (fromDate) { sql += ' AND invoice_date >= ?'; params.push(fromDate); }
      if (toDate) { sql += ' AND invoice_date <= ?'; params.push(toDate); }
      sql += ' ORDER BY invoice_date ASC, id ASC';
      const rows = db.prepare(sql).all(...params);

      const invoices = [];
      for (const row of rows) {
        const total = parseFloat(row.total_amount) || 0;
        const received = parseFloat(row.received_amount) || 0;
        const balance = (row.balance_amount != null && row.balance_amount !== '') ? parseFloat(row.balance_amount) : Math.max(0, total - received);
        if (balance <= 0) continue;
        const dueDate = addDays(row.invoice_date, CREDIT_DAYS);
        const daysOverdue = daysBetween(dueDate, today);
        const isOverdue = daysOverdue > 0;
        let status = 'Unpaid';
        if (balance <= 0) status = 'Paid';
        else if (received > 0) status = isOverdue ? 'Overdue' : 'Partially Paid';
        else status = isOverdue ? 'Overdue' : 'Unpaid';

        if (invoiceNoSearch && !(row.invoice_no || '').toLowerCase().includes(invoiceNoSearch.toLowerCase())) continue;
        if (statusFilter && status !== statusFilter) continue;
        if (amountMin > 0 && balance < amountMin) continue;

        invoices.push({
          id: row.id,
          invoice_no: row.invoice_no || '',
          invoice_date: row.invoice_date || '',
          due_date: dueDate,
          total_amount: total,
          received_amount: received,
          balance_amount: balance,
          status,
          days_overdue: isOverdue ? daysOverdue : 0
        });
      }

      if (invoices.length === 0) continue;

      const totalOutstanding = invoices.reduce((s, inv) => s + inv.balance_amount, 0);
      const totalOverdue = invoices.filter(inv => inv.status === 'Overdue').reduce((s, inv) => s + inv.balance_amount, 0);
      const oldestDue = invoices.length ? invoices.reduce((min, inv) => (!min || inv.due_date < min) ? inv.due_date : min, null) : null;
      const due_days = invoices.reduce((s, inv) => s + (inv.days_overdue || 0), 0);
      const count31_plus = invoices.filter(inv => inv.days_overdue > 30).length;
      const hasOverdue = totalOverdue > 0;
      const agingStatus = hasOverdue ? 'Overdue' : 'Current';

      grandTotalOutstanding += totalOutstanding;
      grandTotalOverdue += totalOverdue;

      result.push({
        party_id: p.id,
        party_name: p.name || '',
        party_type: p.party_type || '',
        total_invoices: invoices.length,
        total_outstanding: totalOutstanding,
        oldest_due_date: oldestDue,
        aging_status: agingStatus,
        due_days,
        count_31_plus: count31_plus,
        total_overdue: totalOverdue,
        invoices
      });
    }

    result.sort((a, b) => b.total_outstanding - a.total_outstanding);
    return {
      parties: result,
      grandTotalOutstanding,
      grandTotalOverdue
    };
  });

  ipcMain.handle('reports:getGSTR1Report', async (event, fromDate, toDate, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    let sql = `
      SELECT i.id, i.invoice_no, i.invoice_date, i.subtotal, i.cgst_amount, i.sgst_amount, i.igst_amount, i.total_amount,
        i.place_of_supply, i.buyer_gstin,
        p.name as party_name, p.gstin as party_gstin, p.state as party_state
      FROM invoices i
      JOIN parties p ON i.party_id = p.id AND p.company_id = ?
      WHERE i.company_id = ? AND i.is_cancelled = 0 AND i.invoice_type = 'GST'
    `;
    const params = [cid, cid];
    if (fromDate) { sql += ' AND i.invoice_date >= ?'; params.push(fromDate); }
    if (toDate) { sql += ' AND i.invoice_date <= ?'; params.push(toDate); }
    sql += ' ORDER BY i.invoice_date, i.id';
    const rows = db.prepare(sql).all(...params);

    return rows.map(r => {
      const stateName = (r.place_of_supply || r.party_state || '').trim();
      const taxableValue = r.subtotal || 0;
      const totalTax = (r.cgst_amount || 0) + (r.sgst_amount || 0) + (r.igst_amount || 0);
      const gstRate = taxableValue > 0 ? totalTax / taxableValue * 100 : 0;
      const halfRate = gstRate / 2;
      const cgst = Math.round(taxableValue * halfRate / 100 * 100) / 100;
      const sgst = Math.round((totalTax - cgst) * 100) / 100;
      return {
        gstin: r.buyer_gstin || r.party_gstin || '',
        customerName: r.party_name || '',
        stateCode: getStateCode(stateName),
        stateName,
        invoiceNo: r.invoice_no || '',
        invoiceDate: r.invoice_date || '',
        invoiceValue: r.total_amount || 0,
        taxPct: Math.round(gstRate),
        taxableValue,
        centralTax: cgst,
        stateTax: sgst,
        integratedTax: 0,
        cess: 0,
        totalTax
      };
    });
  });
};
