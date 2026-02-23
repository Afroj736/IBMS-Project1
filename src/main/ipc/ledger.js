/**
 * IPC Handlers for Party Ledger System
 */

const { getDatabase } = require('../../database/init');

module.exports = function(ipcMain) {
  ipcMain.handle('ledger:getLedger', async (event, partyId, fromDate, toDate, invoiceType, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    let sql = `
      SELECT le.* FROM ledger_entries le
      JOIN parties p ON le.party_id = p.id AND p.company_id = ?
      WHERE le.party_id = ? AND (le.company_id = ? OR le.company_id IS NULL)
    `;
    const params = [cid, partyId, cid];
    if (fromDate) { sql += ' AND le.entry_date >= ?'; params.push(fromDate); }
    if (toDate) { sql += ' AND le.entry_date <= ?'; params.push(toDate); }
    if (invoiceType) { sql += ' AND (le.invoice_type = ? OR le.invoice_type IS NULL)'; params.push(invoiceType); }
    sql += ' ORDER BY le.entry_date, le.id';
    return db.prepare(sql).all(...params);
  });
};
