/**
 * IPC Handlers for Company Setup
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getDatabase } = require('../../database/init');

function generateCompanyCode(db) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  do {
    code = 'CMP-';
    const bytes = crypto.randomBytes(8);
    for (let i = 0; i < 8; i++) code += chars[bytes[i] % 36];
  } while (db.prepare('SELECT id FROM company WHERE company_code = ?').get(code));
  return code;
}

module.exports = function(ipcMain) {
  ipcMain.handle('company:getLogoAsBase64', async (event, logoPath) => {
    if (!logoPath || typeof logoPath !== 'string') return null;
    const p = path.isAbsolute(logoPath) ? logoPath : path.resolve(logoPath);
    try {
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p);
        const ext = path.extname(p).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.gif' ? 'image/gif' : 'image/png';
        return `data:${mime};base64,${buf.toString('base64')}`;
      }
    } catch (_) {}
    return null;
  });

  ipcMain.handle('company:get', async (event, companyId) => {
    const db = getDatabase();
    const id = companyId || 1;
    return db.prepare('SELECT * FROM company WHERE id = ?').get(id) || {};
  });

  ipcMain.handle('company:update', async (event, data) => {
    const db = getDatabase();
    const companyId = data.companyId || data.id || 1;
    const existing = db.prepare('SELECT id FROM company WHERE id = ?').get(companyId);
    if (existing) {
      db.prepare(`
        UPDATE company SET
          name = ?, address = ?, city = ?, state = ?, pincode = ?,
          gstin = ?, phone = ?, email = ?, financial_year = ?, logo_path = ?,
          bank_name = ?, account_holder = ?, account_no = ?, ifsc = ?, qr_path = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        data.name || '',
        data.address || '',
        data.city || '',
        data.state || '',
        data.pincode || '',
        data.gstin || '',
        data.phone || '',
        data.email || '',
        data.financialYear || '',
        data.logoPath || '',
        data.bankName ?? data.bank_name ?? '',
        data.accountHolder ?? data.account_holder ?? '',
        data.accountNo ?? data.account_no ?? '',
        data.ifsc ?? '',
        data.qrPath ?? data.qr_path ?? '',
        companyId
      );
    } else {
      const companyCode = generateCompanyCode(db);
      db.prepare(`
        INSERT INTO company (company_code, name, address, city, state, pincode, gstin, phone, email, financial_year, logo_path, bank_name, account_holder, account_no, ifsc, qr_path)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        companyCode,
        data.name || '',
        data.address || '',
        data.city || '',
        data.state || '',
        data.pincode || '',
        data.gstin || '',
        data.phone || '',
        data.email || '',
        data.financialYear || '',
        data.logoPath || '',
        data.bankName ?? data.bank_name ?? '',
        data.accountHolder ?? data.account_holder ?? '',
        data.accountNo ?? data.account_no ?? '',
        data.ifsc ?? '',
        data.qrPath ?? data.qr_path ?? ''
      );
    }
    return { success: true };
  });
};
