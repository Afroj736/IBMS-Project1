/**
 * IPC Handlers for Company Handover Records
 * Tracks items sent to company for warranty claim
 */

const { getDatabase } = require('../../database/init');

module.exports = function(ipcMain) {
  ipcMain.handle('handover:create', async (event, data) => {
    const db = getDatabase();
    const cid = data.companyId || 1;
    const { handoverDate, consigneeName, consigneePhone, items } = data;
    if (!items || items.length === 0) return { success: false, error: 'No items' };
    db.prepare(`
      INSERT INTO handover_records (company_id, handover_date, consignee_name, consignee_phone)
      VALUES (?, ?, ?, ?)
    `).run(cid, handoverDate || new Date().toISOString().split('T')[0], consigneeName || null, consigneePhone || null);
    const handoverId = db.prepare('SELECT last_insert_rowid() as id').get().id;
    const insertItem = db.prepare(`
      INSERT INTO handover_items (handover_id, invoice_no, company_ticket_id, model_number, serial_number)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const it of items) {
      insertItem.run(handoverId, it.invoice_no || null, it.company_ticket_id || null, it.product_name || null, it.serial_number || null);
    }
    return { success: true, id: handoverId };
  });

  ipcMain.handle('handover:getCount', async (event, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const row = db.prepare('SELECT COUNT(*) as c FROM handover_records WHERE company_id = ?').get(cid);
    return row?.c ?? 0;
  });

  ipcMain.handle('handover:getAll', async (event, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const records = db.prepare(`
      SELECT * FROM handover_records WHERE company_id = ? ORDER BY handover_date DESC, id DESC LIMIT 200
    `).all(cid);
    if (records.length === 0) return [];
    const ids = records.map(r => r.id).join(',');
    const items = db.prepare(`SELECT * FROM handover_items WHERE handover_id IN (${ids})`).all();
    const itemsByHandover = {};
    for (const it of items) {
      if (!itemsByHandover[it.handover_id]) itemsByHandover[it.handover_id] = [];
      itemsByHandover[it.handover_id].push(it);
    }
    return records.map(r => ({
      ...r,
      items: itemsByHandover[r.id] || []
    }));
  });
};
