/**
 * IPC Handlers for Complaints Module
 * Service & Warranty complaint tracking for electronics retailers
 */

const { getDatabase } = require('../../database/init');

function getNextComplaintId(db, companyId) {
  const row = db.prepare(`
    SELECT complaint_id FROM complaints WHERE company_id = ? ORDER BY id DESC LIMIT 1
  `).get(companyId);
  if (!row || !row.complaint_id) return 'CMP-001';
  const match = (row.complaint_id || '').match(/CMP-(\d+)/i);
  const num = match ? parseInt(match[1], 10) + 1 : 1;
  return 'CMP-' + String(num).padStart(3, '0');
}

module.exports = function(ipcMain) {
  ipcMain.handle('complaints:getAll', async (event, filters = {}) => {
    const db = getDatabase();
    const cid = filters.companyId || 1;
    let sql = `SELECT c.* FROM complaints c WHERE c.company_id = ?`;
    const params = [cid];
    if (filters.status) { sql += ' AND c.status = ?'; params.push(filters.status); }
    if (filters.warrantyStatus) { sql += ' AND c.warranty_status = ?'; params.push(filters.warrantyStatus); }
    if (filters.brand) { sql += ' AND (c.brand = ? OR c.brand LIKE ?)'; params.push(filters.brand, '%' + filters.brand + '%'); }
    if (filters.fromDate) { sql += ' AND c.complaint_date >= ?'; params.push(filters.fromDate); }
    if (filters.toDate) { sql += ' AND c.complaint_date <= ?'; params.push(filters.toDate); }
    if (filters.search) {
      const q = '%' + (filters.search || '').trim() + '%';
      sql += ' AND (c.complaint_id LIKE ? OR c.invoice_no LIKE ? OR c.customer_name LIKE ? OR c.customer_phone LIKE ? OR c.serial_number LIKE ? OR c.product_name LIKE ?)';
      params.push(q, q, q, q, q, q);
    }
    sql += ' ORDER BY c.complaint_date DESC, c.id DESC LIMIT 500';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('complaints:getSummary', async (event, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const all = db.prepare('SELECT status, warranty_status FROM complaints WHERE company_id = ?').all(cid);
    const active = all.filter(c => !['Closed', 'Delivered'].includes(c.status)).length;
    const sentToCompany = all.filter(c => c.status === 'Sent to Company').length;
    const underRepair = all.filter(c => c.status === 'Repairing').length;
    const warrantyExpired = all.filter(c => c.warranty_status === 'Expired').length;
    const closed = all.filter(c => c.status === 'Closed' || c.status === 'Delivered').length;
    return { active, sentToCompany, underRepair, warrantyExpired, closed };
  });

  ipcMain.handle('complaints:getById', async (event, id, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    return db.prepare('SELECT * FROM complaints WHERE id = ? AND company_id = ?').get(id, cid);
  });

  ipcMain.handle('complaints:create', async (event, complaint) => {
    const db = getDatabase();
    const cid = complaint.companyId || 1;
    const complaintId = getNextComplaintId(db, cid);
    const today = complaint.complaintDate || new Date().toISOString().split('T')[0];
    db.prepare(`
      INSERT INTO complaints (company_id, complaint_id, complaint_date, customer_name, customer_phone, invoice_id, invoice_no, purchase_date,
        product_category, product_name, brand, serial_number, warranty_status, warranty_until, issue_type, issue_description,
        company_ticket_id, status, assigned_technician_id, image_paths, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cid, complaintId, today,
      complaint.customerName || '',
      complaint.customerPhone || null,
      complaint.invoiceId || null,
      complaint.invoiceNo || null,
      complaint.purchaseDate || null,
      complaint.productCategory || null,
      complaint.productName || null,
      complaint.brand || null,
      complaint.serialNumber || null,
      complaint.warrantyStatus || null,
      complaint.warrantyUntil || null,
      complaint.issueType || null,
      complaint.issueDescription || null,
      complaint.companyTicketId || null,
      complaint.status || 'Open',
      complaint.assignedTechnicianId || null,
      complaint.imagePaths ? JSON.stringify(complaint.imagePaths) : null,
      complaint.createdBy || null
    );
    const newId = db.prepare('SELECT last_insert_rowid() as id').get().id;
    return { success: true, id: newId, complaintId };
  });

  ipcMain.handle('complaints:update', async (event, id, complaint) => {
    const db = getDatabase();
    const cid = complaint.companyId || 1;
    db.prepare(`
      UPDATE complaints SET
        customer_name = ?, customer_phone = ?, invoice_id = ?, invoice_no = ?, purchase_date = ?,
        product_category = ?, product_name = ?, brand = ?, serial_number = ?,
        warranty_status = ?, warranty_until = ?, issue_type = ?, issue_description = ?,
        company_ticket_id = ?, status = ?, assigned_technician_id = ?, image_paths = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND company_id = ?
    `).run(
      complaint.customerName || '',
      complaint.customerPhone || null,
      complaint.invoiceId || null,
      complaint.invoiceNo || null,
      complaint.purchaseDate || null,
      complaint.productCategory || null,
      complaint.productName || null,
      complaint.brand || null,
      complaint.serialNumber || null,
      complaint.warrantyStatus || null,
      complaint.warrantyUntil || null,
      complaint.issueType || null,
      complaint.issueDescription || null,
      complaint.companyTicketId || null,
      complaint.status || 'Open',
      complaint.assignedTechnicianId || null,
      complaint.imagePaths ? JSON.stringify(complaint.imagePaths) : null,
      id, cid
    );
    return { success: true };
  });

  ipcMain.handle('complaints:updateStatus', async (event, id, status, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    db.prepare('UPDATE complaints SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ?').run(status, id, cid);
    return { success: true };
  });

  ipcMain.handle('complaints:updateStatusByInvoiceNo', async (event, invoiceNo, status, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const trimmed = (invoiceNo || '').trim();
    if (!trimmed) return { success: true, updated: 0 };
    const r = db.prepare('UPDATE complaints SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE invoice_no = ? AND company_id = ?').run(status, trimmed, cid);
    return { success: true, updated: r.changes };
  });
};
