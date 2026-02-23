/**
 * IPC Handlers for Party Master
 */

const { getDatabase } = require('../../database/init');

function isValidGSTIN(gstin) {
  if (!gstin || String(gstin).trim() === '') return true;
  const s = String(gstin).trim().toUpperCase().replace(/\s/g, '');
  if (s.length !== 15) return false;
  return /^\d{2}[A-Z0-9]{10}\d[Z][A-Z0-9]$/.test(s);
}

module.exports = function(ipcMain) {
  ipcMain.handle('parties:getAll', async (event, type, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    let sql = 'SELECT * FROM parties WHERE company_id = ? AND is_active = 1';
    const params = [cid];
    if (type) {
      sql += ' AND party_type = ?';
      params.push(type);
    }
    sql += ' ORDER BY name';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('parties:create', async (event, party) => {
    if (party.gstin && !isValidGSTIN(party.gstin)) {
      return { success: false, error: 'Invalid GSTIN. Must be 15 characters (e.g. 22AAAAA0000A1Z5)' };
    }
    const db = getDatabase();
    const cid = party.companyId || 1;
    try {
      const r = db.prepare(`
        INSERT INTO parties (company_id, name, party_type, gstin, address, city, state, pincode, phone, email, opening_balance, balance_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        cid,
        party.name || '',
        party.partyType || 'Customer',
        party.gstin || '',
        party.address || '',
        party.city || '',
        party.state || '',
        party.pincode || '',
        party.phone || '',
        party.email || '',
        party.openingBalance || 0,
        party.balanceType || 'Debit'
      );
      const partyId = r.lastInsertRowid;
      const hasBalanceType = party.balanceType && party.balanceType !== '';
      if (hasBalanceType && (party.openingBalance || 0) !== 0) {
        const bal = Math.abs(party.openingBalance);
        const bt = party.balanceType;
        db.prepare(`
          INSERT INTO ledger_entries (company_id, party_id, entry_type, reference_no, entry_date, debit_amount, credit_amount, balance, balance_type, narration)
          VALUES (?, ?, 'Opening', 'OB', date('now'), ?, ?, ?, ?, 'Opening Balance')
        `).run(cid, partyId, bt === 'Debit' ? bal : 0, bt === 'Credit' ? bal : 0, bal, bt);
      }
      return { success: true, id: partyId };
    } catch (e) {
      throw e;
    }
  });

  ipcMain.handle('parties:update', async (event, id, party) => {
    if (party.gstin && !isValidGSTIN(party.gstin)) {
      return { success: false, error: 'Invalid GSTIN. Must be 15 characters (e.g. 22AAAAA0000A1Z5)' };
    }
    const db = getDatabase();
    const cid = party.companyId || 1;
    db.prepare(`
      UPDATE parties SET 
        name = ?, party_type = ?, gstin = ?, address = ?, city = ?, state = ?, pincode = ?, phone = ?, email = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND company_id = ?
    `).run(
      party.name || '',
      party.partyType || 'Customer',
      party.gstin || '',
      party.address || '',
      party.city || '',
      party.state || '',
      party.pincode || '',
      party.phone || '',
      party.email || '',
      id,
      cid
    );
    return { success: true };
  });

  ipcMain.handle('parties:deactivate', async (event, id, companyId) => {
    try {
      const db = getDatabase();
      const cid = companyId || 1;
      const r = db.prepare('UPDATE parties SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ?').run(id, cid);
      return { success: true, changed: r.changes };
    } catch (e) {
      return { success: false, error: e?.message || 'Failed to delete' };
    }
  });
};
