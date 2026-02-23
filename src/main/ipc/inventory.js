/**
 * IPC Handlers for Inventory (Brands, Categories, Items)
 * All company-scoped operations use ensureCompanyId() so company_id is never null/undefined.
 */

const { getDatabase } = require('../../database/init');

/**
 * Always returns a valid company id (>= 1). Prevents NOT NULL constraint failures.
 * Valid ids (numeric >= 1) are returned unchanged – does not affect normal multi-company behavior.
 * Only when value is null, undefined, empty, NaN, or < 1 do we fall back to 1.
 */
function ensureCompanyId(value) {
  if (value != null && value !== '' && !isNaN(Number(value))) {
    const n = Number(value);
    if (n >= 1) return Math.floor(n);
  }
  return 1;
}

module.exports = function(ipcMain) {
  // Brands (company-scoped)
  ipcMain.handle('inventory:getBrands', async (event, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    return db.prepare('SELECT * FROM brands WHERE company_id = ? AND is_active = 1 ORDER BY name').all(cid);
  });

  ipcMain.handle('inventory:createBrand', async (event, name, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    const trimmed = name.trim();
    db.prepare('DELETE FROM brands WHERE company_id = ? AND name = ? AND is_active = 0').run(cid, trimmed);
    const existing = db.prepare('SELECT id FROM brands WHERE company_id = ? AND name = ? AND is_active = 1').get(cid, trimmed);
    if (existing) return { success: false, error: 'Brand already exists' };
    try {
      const r = db.prepare('INSERT INTO brands (company_id, name) VALUES (?, ?)').run(cid, trimmed);
      return { success: true, id: r.lastInsertRowid };
    } catch (e) {
      const msg = (e.message || '').toLowerCase();
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT' || msg.includes('unique')) return { success: false, error: 'Brand already exists' };
      throw e;
    }
  });

  ipcMain.handle('inventory:updateBrand', async (event, id, name, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    db.prepare('UPDATE brands SET name = ? WHERE id = ? AND company_id = ?').run(name.trim(), id, cid);
    return { success: true };
  });

  ipcMain.handle('inventory:deleteBrand', async (event, id, companyId) => {
    try {
      const db = getDatabase();
      if (!db) return { success: false, error: 'Database not initialized' };
      const numId = parseInt(String(id), 10);
      const cid = ensureCompanyId(companyId);
      if (isNaN(numId)) return { success: false, error: 'Invalid brand id' };
      db.prepare('UPDATE items SET brand_id = NULL WHERE brand_id = ? AND company_id = ?').run(numId, cid);
      db.prepare('DELETE FROM brands WHERE id = ? AND company_id = ?').run(numId, cid);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message || 'Failed to delete brand' };
    }
  });

  // Categories (company-scoped)
  ipcMain.handle('inventory:getCategories', async (event, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    return db.prepare('SELECT * FROM categories WHERE company_id = ? AND is_active = 1 ORDER BY name').all(cid);
  });

  ipcMain.handle('inventory:createCategory', async (event, name, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    const trimmed = name.trim();
    db.prepare('DELETE FROM categories WHERE company_id = ? AND name = ? AND is_active = 0').run(cid, trimmed);
    const existing = db.prepare('SELECT id FROM categories WHERE company_id = ? AND name = ? AND is_active = 1').get(cid, trimmed);
    if (existing) return { success: false, error: 'Category already exists' };
    try {
      const r = db.prepare('INSERT INTO categories (company_id, name) VALUES (?, ?)').run(cid, trimmed);
      return { success: true, id: r.lastInsertRowid };
    } catch (e) {
      const msg = (e.message || '').toLowerCase();
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT' || msg.includes('unique')) return { success: false, error: 'Category already exists' };
      throw e;
    }
  });

  ipcMain.handle('inventory:updateCategory', async (event, id, name, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    db.prepare('UPDATE categories SET name = ? WHERE id = ? AND company_id = ?').run(name.trim(), id, cid);
    return { success: true };
  });

  ipcMain.handle('inventory:deleteCategory', async (event, id, companyId) => {
    try {
      const db = getDatabase();
      if (!db) return { success: false, error: 'Database not initialized' };
      const numId = parseInt(String(id), 10);
      const cid = ensureCompanyId(companyId);
      if (isNaN(numId)) return { success: false, error: 'Invalid category id' };
      db.prepare('UPDATE items SET category_id = NULL WHERE category_id = ? AND company_id = ?').run(numId, cid);
      db.prepare('DELETE FROM categories WHERE id = ? AND company_id = ?').run(numId, cid);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message || 'Failed to delete category' };
    }
  });

  // Items (company-scoped)
  ipcMain.handle('inventory:getItems', async (event, sortOrder, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    let orderBy = 'i.id DESC';
    if (sortOrder === 'name_asc') orderBy = 'i.name ASC';
    else if (sortOrder === 'name_desc') orderBy = 'i.name DESC';
    else if (sortOrder === 'code_asc') orderBy = 'i.item_code ASC';
    else if (sortOrder === 'code_desc') orderBy = 'i.item_code DESC';
    else if (sortOrder === 'code_num_asc') orderBy = `(CASE WHEN i.item_code GLOB '[0-9]*' AND i.item_code NOT GLOB '*[^0-9]*' THEN CAST(i.item_code AS INTEGER) ELSE 999999999 END) ASC, i.item_code ASC`;
    else if (sortOrder === 'code_num_desc') orderBy = `(CASE WHEN i.item_code GLOB '[0-9]*' AND i.item_code NOT GLOB '*[^0-9]*' THEN CAST(i.item_code AS INTEGER) ELSE -1 END) DESC, i.item_code DESC`;
    else orderBy = 'i.id DESC';
    return db.prepare(`
      SELECT i.*, b.name as brand_name, c.name as category_name 
      FROM items i 
      LEFT JOIN brands b ON i.brand_id = b.id AND b.company_id = ?
      LEFT JOIN categories c ON i.category_id = c.id AND c.company_id = ?
      WHERE i.company_id = ? AND i.is_active = 1 ORDER BY ${orderBy}
    `).all(cid, cid, cid);
  });

  ipcMain.handle('inventory:getNextItemCode', async (event, companyId) => {
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    const row = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM items WHERE company_id = ?').get(cid);
    return String(row.next_id);
  });

  ipcMain.handle('inventory:getItemByBarcode', async (event, barcode, companyId) => {
    if (!barcode || !barcode.trim()) return null;
    const db = getDatabase();
    const cid = ensureCompanyId(companyId);
    return db.prepare(`
      SELECT i.*, b.name as brand_name, c.name as category_name 
      FROM items i 
      LEFT JOIN brands b ON i.brand_id = b.id 
      LEFT JOIN categories c ON i.category_id = c.id 
      WHERE i.company_id = ? AND (i.barcode = ? OR i.item_code = ?) AND i.is_active = 1
    `).get(cid, barcode.trim(), barcode.trim());
  });

  ipcMain.handle('inventory:createItem', async (event, item) => {
    const db = getDatabase();
    if (!item || typeof item !== 'object') return { success: false, error: 'Invalid item data' };
    const cid = ensureCompanyId(item.companyId ?? item.company_id);
    if (!item.brandId) return { success: false, error: 'Brand is required' };
    if (item.gstRate === undefined || item.gstRate === null || isNaN(item.gstRate)) return { success: false, error: 'GST % is required' };
    try {
      const r = db.prepare(`
        INSERT INTO items (company_id, item_code, barcode, name, brand_id, category_id, hsn_code, gst_rate, 
          purchase_price, selling_price, unit, opening_stock, current_stock)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        cid,
        item.itemCode || item.item_code || '',
        item.barcode || '',
        item.name || '',
        item.brandId || null,
        item.categoryId || null,
        item.hsnCode || '9983',
        item.gstRate || 0,
        item.purchasePrice || 0,
        item.sellingPrice || 0,
        item.unit || 'pcs',
        item.openingStock || 0,
        (item.openingStock || 0) + (item.currentStock || 0)
      );
      return { success: true, id: r.lastInsertRowid };
    } catch (e) {
      const msg = (e.message || '').toLowerCase();
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT' || msg.includes('unique')) return { success: false, error: 'Item code already exists' };
      throw e;
    }
  });

  ipcMain.handle('inventory:deleteItem', async (event, id, companyId) => {
    try {
      const db = getDatabase();
      if (!db) return { success: false, error: 'Database not initialized' };
      const numId = parseInt(String(id), 10);
      const cid = ensureCompanyId(companyId);
      if (isNaN(numId)) return { success: false, error: 'Invalid item id' };
      db.prepare('UPDATE items SET is_active = 0 WHERE id = ? AND company_id = ?').run(numId, cid);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message || 'Failed to delete item' };
    }
  });

  ipcMain.handle('inventory:updateItem', async (event, id, item) => {
    const db = getDatabase();
    if (!item || typeof item !== 'object') return { success: false, error: 'Invalid item data' };
    const cid = ensureCompanyId(item.companyId ?? item.company_id);
    if (!item.brandId) return { success: false, error: 'Brand is required' };
    if (item.gstRate === undefined || item.gstRate === null || isNaN(item.gstRate)) return { success: false, error: 'GST % is required' };
    const stockVal = parseFloat(item.openingStock ?? item.currentStock ?? 0);
    const stock = isNaN(stockVal) ? 0 : Math.max(0, stockVal);
    const numId = parseInt(String(id), 10);
    if (isNaN(numId) || numId < 1) return { success: false, error: 'Invalid item id' };
    try {
      db.prepare(`
        UPDATE items SET 
          item_code = ?, barcode = ?, name = ?, brand_id = ?, category_id = ?, hsn_code = ?,
          gst_rate = ?, purchase_price = ?, selling_price = ?, unit = ?,
          current_stock = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND company_id = ?
      `).run(
        item.itemCode || item.item_code || '',
        item.barcode || '',
        item.name || '',
        item.brandId || null,
        item.categoryId || null,
        item.hsnCode || '9983',
        item.gstRate || 0,
        item.purchasePrice || 0,
        item.sellingPrice || 0,
        item.unit || 'pcs',
        stock,
        numId,
        cid
      );
      return { success: true };
    } catch (e) {
      const msg = (e.message || '').toLowerCase();
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT' || msg.includes('unique')) return { success: false, error: 'Item code already exists. Please use a different code.' };
      throw e;
    }
  });
};
