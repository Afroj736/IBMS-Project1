/**
 * IPC Handlers for Authentication
 * Role-based login: ADMIN, BILLING_USER
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { app } = require('electron');
const { getDatabase, getCurrentFinancialYear } = require('../../database/init');

const LAST_COMPANY_FILE = 'last_company.json';

function getLastCompanyPath() {
  const base = app.getPath('userData');
  const dir = path.join(base, 'ibms_data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, LAST_COMPANY_FILE);
}

module.exports = function(ipcMain) {
  // Persist company ID - survives logout and restore (stored outside database)
  ipcMain.handle('auth:saveLastCompanyCode', async (_event, companyCode) => {
    try {
      const filePath = getLastCompanyPath();
      fs.writeFileSync(filePath, JSON.stringify({ companyCode: (companyCode || '').trim() }), 'utf8');
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('auth:getLastCompanyCode', async () => {
    try {
      const filePath = getLastCompanyPath();
      if (!fs.existsSync(filePath)) return null;
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return data?.companyCode || null;
    } catch (_) {
      return null;
    }
  });
  // Check if any users exist (for first-time setup)
  ipcMain.handle('auth:hasUsers', async () => {
    const db = getDatabase();
    const result = db.prepare('SELECT COUNT(*) as count FROM users').get();
    return result.count > 0;
  });

  // Check if username is available (for create account)
  ipcMain.handle('auth:checkUsername', async (event, username) => {
    const db = getDatabase();
    const trimmed = (username || '').trim().toLowerCase();
    if (!trimmed) return { available: false, error: 'Username is required' };
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(TRIM(username)) = ?').get(trimmed);
    return { available: !existing };
  });

  // Create account with company (no auth required - for first-time setup)
  // Creates company first (unique alphanumeric company_code), then user linked to company, then session
  ipcMain.handle('auth:createWithCompany', async (event, userData, companyData) => {
    const db = getDatabase();
    const username = (userData.username || '').trim();
    if (!username) return { success: false, error: 'Username is required' };
    if (!userData.password || userData.password.length < 6) return { success: false, error: 'Password must be at least 6 characters' };
    if (!companyData.name || !(companyData.name || '').trim()) return { success: false, error: 'Company name is required' };
    try {
      const fy = getCurrentFinancialYear();
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      const generateCompanyCode = () => {
        let code = 'CMP-';
        const bytes = crypto.randomBytes(8);
        for (let i = 0; i < 8; i++) code += chars[bytes[i] % 36];
        return code;
      };
      let companyCode = generateCompanyCode();
      while (db.prepare('SELECT id FROM company WHERE company_code = ?').get(companyCode)) {
        companyCode = generateCompanyCode();
      }
      const companyResult = db.prepare(`
        INSERT INTO company (company_code, name, address, city, state, pincode, gstin, phone, email, financial_year)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        companyCode,
        (companyData.name || '').trim(),
        companyData.address || '',
        companyData.city || '',
        companyData.state || '',
        companyData.pincode || '',
        (companyData.gstin || '').trim(),
        (companyData.phone || '').trim(),
        (companyData.email || '').trim(),
        fy
      );
      const companyId = companyResult.lastInsertRowid;
      const hash = bcrypt.hashSync(userData.password, 10);
      const userCode = (() => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let c = 'ADM-';
        const b = crypto.randomBytes(6);
        for (let i = 0; i < 6; i++) c += chars[b[i] % 36];
        while (db.prepare('SELECT id FROM users WHERE user_code = ?').get(c)) {
          c = 'ADM-';
          const b2 = crypto.randomBytes(6);
          for (let i = 0; i < 6; i++) c += chars[b2[i] % 36];
        }
        return c;
      })();
      const userResult = db.prepare(`
        INSERT INTO users (username, password_hash, role, full_name, company_id, user_code)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(username, hash, 'ADMIN', (userData.fullName || username).trim(), companyId, userCode);
      const userId = userResult.lastInsertRowid;
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      db.prepare('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)').run(userId, token, expiresAt);
      const user = db.prepare('SELECT id, username, role, full_name, company_id FROM users WHERE id = ?').get(userId);
      return {
        success: true,
        token,
        companyCode,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          fullName: user.full_name,
          companyId: user.company_id
        }
      };
    } catch (e) {
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return { success: false, error: 'Username already exists. Try a different username.' };
      }
      throw e;
    }
  });

  // Create account (legacy - for additional users added by admin; requires company_id)
  ipcMain.handle('auth:createFirstUser', async (event, user) => {
    const db = getDatabase();
    const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
    let role;
    if (userCount.count === 0) {
      return { success: false, error: 'Use Create with Company for first-time setup.' };
    }
    role = 'BILLING_USER';
    const companyId = user.companyId || db.prepare('SELECT company_id FROM users WHERE role = ? LIMIT 1').get('ADMIN')?.company_id || 1;
    const username = (user.username || '').trim();
    if (!username) return { success: false, error: 'Username is required' };
    if (!user.password || user.password.length < 6) return { success: false, error: 'Password must be at least 6 characters' };
    const hash = bcrypt.hashSync(user.password, 10);
    try {
      const result = db.prepare(`
        INSERT INTO users (username, password_hash, role, full_name, company_id)
        VALUES (?, ?, ?, ?, ?)
      `).run(username, hash, role, (user.fullName || username).trim(), companyId);
      return { success: true, id: result.lastInsertRowid };
    } catch (e) {
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return { success: false, error: 'Username already exists. Try a different username.' };
      }
      throw e;
    }
  });

  // Login (companyCode optional - try company_code first, then company name; if empty and single company, use it)
  ipcMain.handle('auth:login', async (event, username, password, companyCode) => {
    const db = getDatabase();
    const trimmedUsername = (username || '').trim().toLowerCase();
    if (!trimmedUsername || !password) {
      return { success: false, error: 'Please enter username and password', invalidFields: [] };
    }
    const companyInput = (companyCode || '').trim();
    if (!companyInput) {
      return { success: false, error: 'Company ID is required.', invalidFields: ['companyId'] };
    }
    const codeUpper = companyInput.toUpperCase();
    let company = db.prepare('SELECT id FROM company WHERE company_code = ?').get(codeUpper);
    if (!company) {
      const nameMatch = companyInput.toLowerCase();
      company = db.prepare('SELECT id FROM company WHERE LOWER(TRIM(name)) = ?').get(nameMatch);
    }
    if (!company) {
      return { success: false, error: 'Invalid Company ID. Check your Company Settings for the correct ID.', invalidFields: ['companyId'] };
    }
    const companyId = company.id;
    const user = db.prepare(`
      SELECT id, username, password_hash, role, full_name, company_id, is_active 
      FROM users WHERE (LOWER(TRIM(username)) = ? OR username = ? COLLATE NOCASE) AND (company_id = ? OR company_id IS NULL) AND is_active = 1
      ORDER BY CASE WHEN company_id = ? THEN 0 ELSE 1 END
      LIMIT 1
    `).get(trimmedUsername, username.trim(), companyId, companyId);

    if (!user) {
      return { success: false, error: 'Invalid username for this Company ID.', invalidFields: ['username'] };
    }
    try {
      if (!bcrypt.compareSync(password, user.password_hash)) {
        return { success: false, error: 'Invalid password.', invalidFields: ['password'] };
      }
    } catch (e) {
      return { success: false, error: 'Invalid password.', invalidFields: ['password'] };
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    
    db.prepare(`
      INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)
    `).run(user.id, token, expiresAt);

    return {
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        fullName: user.full_name,
        companyId: user.company_id
      }
    };
  });

  // Reset password handler registered in main.js (fixes "No handler registered" in some Electron setups)

  // Logout
  ipcMain.handle('auth:logout', async (event, token) => {
    const db = getDatabase();
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return { success: true };
  });

  // Get session
  ipcMain.handle('auth:getSession', async (event) => {
    const db = getDatabase();
    const sessions = db.prepare(`
      SELECT s.token, s.expires_at, u.id, u.username, u.role, u.full_name, u.company_id
      FROM sessions s JOIN users u ON s.user_id = u.id
      WHERE s.expires_at > datetime('now') AND u.is_active = 1
    `).all();
    const s = sessions[0];
    if (!s) return null;
    return { ...s, companyId: s.company_id };
  });

  // Get all users for current company only (Admin only)
  ipcMain.handle('auth:getUsers', async (_event, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    return db.prepare(`
      SELECT id, username, role, full_name, user_code, is_active, created_at 
      FROM users WHERE company_id = ? ORDER BY created_at
    `).all(cid);
  });

  // Create user (Admin only) - uses creator's company_id
  ipcMain.handle('auth:createUser', async (event, user) => {
    const db = getDatabase();
    const username = (user.username || '').trim();
    if (!username) return { success: false, error: 'Username is required' };
    if (!user.password || user.password.length < 6) return { success: false, error: 'Password must be at least 6 characters' };
    const companyId = user.companyId || db.prepare('SELECT company_id FROM users WHERE role = ? LIMIT 1').get('ADMIN')?.company_id || 1;
    const hash = bcrypt.hashSync(user.password, 10);
    const prefix = (user.role || '').toUpperCase() === 'ADMIN' ? 'ADM' : 'STAFF';
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let userCode = prefix + '-';
    const b = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) userCode += chars[b[i] % 36];
    while (db.prepare('SELECT id FROM users WHERE user_code = ?').get(userCode)) {
      userCode = prefix + '-';
      const b2 = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) userCode += chars[b2[i] % 36];
    }
    try {
      const result = db.prepare(`
        INSERT INTO users (username, password_hash, role, full_name, company_id, user_code) 
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(username, hash, user.role, (user.fullName || username).trim(), companyId, userCode);
      return { success: true, id: result.lastInsertRowid };
    } catch (e) {
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return { success: false, error: 'Username already exists' };
      }
      throw e;
    }
  });

  // Get current user profile (full details for profile page)
  ipcMain.handle('auth:getUserProfile', async (_event, userId) => {
    const db = getDatabase();
    const id = userId || 0;
    const u = db.prepare('SELECT id, username, role, full_name, user_code, phone, email, profile_picture, company_id FROM users WHERE id = ?').get(id);
    return u || null;
  });

  // Update own profile (phone, email, profile_picture, full_name - staff can update their own)
  ipcMain.handle('auth:updateUserProfile', async (_event, userId, data) => {
    const db = getDatabase();
    const id = userId || 0;
    const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!existing) return { success: false, error: 'User not found' };
    db.prepare(`
      UPDATE users SET full_name = ?, phone = ?, email = ?, profile_picture = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(
      (data.fullName || '').trim(),
      (data.phone || '').trim(),
      (data.email || '').trim(),
      data.profilePicture || null,
      id
    );
    return { success: true };
  });

  // Update user (Admin only)
  ipcMain.handle('auth:updateUser', async (event, user) => {
    const db = getDatabase();
    let sql = `UPDATE users SET role = ?, full_name = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
    const params = [user.role, user.fullName || '', user.isActive ? 1 : 0, user.id];
    
    if (user.password && user.password.length >= 6) {
      const hash = bcrypt.hashSync(user.password, 10);
      sql = `UPDATE users SET password_hash = ?, role = ?, full_name = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
      params.splice(0, 0, hash);
      params.pop();
      params.push(user.id);
    }
    
    db.prepare(sql).run(...params);
    return { success: true };
  });
};
