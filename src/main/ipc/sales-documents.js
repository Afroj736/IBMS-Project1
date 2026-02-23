/**
 * IPC Handlers for Sales Documents (Quotations)
 * Reuses tax/totals logic via billingCalc; convert to invoice via invoiceService
 */

const { getDatabase } = require('../../database/init');
const { processItems } = require('../lib/billingCalc');
const invoiceService = require('../services/invoiceService');

function getNextQuotationNo(db, companyId) {
  const cid = companyId || 1;
  let row = db.prepare('SELECT last_number FROM quotation_sequences WHERE company_id = ?').get(cid);
  if (!row) {
    db.prepare('INSERT INTO quotation_sequences (company_id, last_number) VALUES (?, 0)').run(cid);
    row = { last_number: 0 };
  }
  const nextNo = row.last_number + 1;
  db.prepare('UPDATE quotation_sequences SET last_number = ? WHERE company_id = ?').run(nextNo, cid);
  return 'Q-' + String(nextNo).padStart(3, '0');
}

function getNextQuotationNoPreview(db, companyId) {
  const cid = companyId || 1;
  let row = db.prepare('SELECT last_number FROM quotation_sequences WHERE company_id = ?').get(cid);
  if (!row) row = { last_number: 0 };
  const nextNo = row.last_number + 1;
  return 'Q-' + String(nextNo).padStart(3, '0');
}

module.exports = function(ipcMain) {
  ipcMain.handle('salesDocuments:getNextQuotationNoPreview', async (event, companyId) => {
    const db = getDatabase();
    return getNextQuotationNoPreview(db, companyId);
  });

  ipcMain.handle('salesDocuments:createQuotation', async (event, payload) => {
    const db = getDatabase();
    const cid = payload.companyId || 1;
    const company = db.prepare('SELECT * FROM company WHERE id = ?').get(cid);
    const companyState = company?.state || '';

    const partyCheck = db.prepare('SELECT id FROM parties WHERE id = ? AND company_id = ?').get(payload.partyId, cid);
    if (!partyCheck) return { success: false, error: 'Invalid party for this company' };

    const items = payload.items || [];
    for (const it of items) {
      const itemCheck = db.prepare('SELECT id FROM items WHERE id = ? AND company_id = ?').get(it.itemId, cid);
      if (!itemCheck) return { success: false, error: 'Invalid item for this company' };
    }

    const documentNumber = getNextQuotationNo(db, cid);
    const placeOfSupply = payload.placeOfSupply || payload.partyState || companyState;
    const discountAmount = Math.max(0, parseFloat(payload.discountAmount) || 0);

    const {
      processedItems,
      subtotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      roundOff,
      totalAmount,
      amountInWords
    } = processItems(items, {
      invoiceType: payload.invoiceType || 'Retail',
      companyState,
      placeOfSupply,
      discountAmount
    });

    const validityDays = Math.max(1, parseInt(payload.validityDays, 10) || 30);
    const docDate = payload.documentDate || new Date().toISOString().split('T')[0];
    const validUntil = new Date(docDate);
    validUntil.setDate(validUntil.getDate() + validityDays);
    const validUntilStr = validUntil.toISOString().split('T')[0];

    const insertDoc = db.prepare(`
      INSERT INTO sales_documents (company_id, document_number, document_type, party_id, invoice_type, document_date,
        place_of_supply, buyer_gstin, subtotal, cgst_amount, sgst_amount, igst_amount, discount_amount, total_amount,
        round_off, amount_in_words, notes, status, validity_days, valid_until, created_by)
      VALUES (?, ?, 'quotation', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
    `);
    insertDoc.run(
      cid,
      documentNumber,
      payload.partyId,
      payload.invoiceType || 'Retail',
      docDate,
      placeOfSupply,
      payload.buyerGstin || '',
      subtotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      discountAmount,
      totalAmount,
      roundOff,
      amountInWords,
      payload.notes || '',
      validityDays,
      validUntilStr,
      payload.createdBy || null
    );
    const docId = db.prepare('SELECT last_insert_rowid() as id').get().id;

    const insertItem = db.prepare(`
      INSERT INTO sales_document_items (sales_document_id, item_id, quantity, rate, taxable_value, gst_rate, cgst_amount, sgst_amount, igst_amount, total_amount, hsn_code, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of processedItems) {
      insertItem.run(docId, it.itemId, it.quantity, it.rate, it.taxableValue, it.gstRate, it.cgstAmount, it.sgstAmount, it.igstAmount, it.totalAmount, it.hsnCode || null, it.description || null);
    }

    return { success: true, id: docId, documentNumber };
  });

  ipcMain.handle('salesDocuments:getQuotations', async (event, filters = {}) => {
    const db = getDatabase();
    const cid = filters.companyId || 1;
    let sql = `
      SELECT s.*, p.name as party_name, p.phone as party_phone, p.gstin as party_gstin, p.state as party_state,
        COALESCE(s.converted_invoice_type, inv.invoice_type) as converted_invoice_type
      FROM sales_documents s
      JOIN parties p ON s.party_id = p.id AND p.company_id = ?
      LEFT JOIN invoices inv ON s.converted_to_invoice_id = inv.id
      WHERE s.company_id = ? AND s.document_type = 'quotation'
    `;
    const params = [cid, cid];
    if (filters.status) {
      sql += ' AND s.status = ?';
      params.push(filters.status);
    }
    if (filters.fromDate) {
      sql += ' AND s.document_date >= ?';
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      sql += ' AND s.document_date <= ?';
      params.push(filters.toDate);
    }
    sql += ' ORDER BY s.document_date DESC, s.id DESC LIMIT 500';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('salesDocuments:getQuotationById', async (event, id, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const doc = db.prepare(`
      SELECT s.*, p.name as party_name, p.gstin as party_gstin, p.address as party_address, p.state as party_state, p.phone as party_phone
      FROM sales_documents s
      JOIN parties p ON s.party_id = p.id
      WHERE s.id = ? AND s.company_id = ? AND s.document_type = 'quotation'
    `).get(id, cid);
    if (!doc) return null;
    doc.items = db.prepare(`
      SELECT si.*, it.name as item_name, it.item_code as item_code, COALESCE(si.hsn_code, it.hsn_code) as hsn_code, it.unit, si.description
      FROM sales_document_items si
      JOIN items it ON si.item_id = it.id
      WHERE si.sales_document_id = ?
    `).all(id);
    return doc;
  });

  ipcMain.handle('salesDocuments:convertQuotationToInvoice', async (event, quotationId, companyId, userId, invoiceType) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const q = db.prepare(`
      SELECT * FROM sales_documents WHERE id = ? AND company_id = ? AND document_type = 'quotation'
    `).get(quotationId, cid);
    if (!q) return { success: false, error: 'Quotation not found' };
    if (q.status !== 'pending') return { success: false, error: 'Only pending quotations can be converted' };
    const validUntil = q.valid_until;
    if (validUntil) {
      const today = new Date().toISOString().split('T')[0];
      if (validUntil < today) return { success: false, error: 'Quotation has expired. Cannot convert.' };
    }

    const typeParam = String(invoiceType || '').trim().toUpperCase();
    const chosenType = (typeParam === 'GST') ? 'GST' : 'Retail';

    const items = db.prepare(`
      SELECT item_id as itemId, quantity, rate, gst_rate as gstRate, hsn_code as hsnCode, description
      FROM sales_document_items WHERE sales_document_id = ?
    `).all(quotationId);

    const invoicePayload = {
      companyId: cid,
      invoiceType: chosenType,
      invoiceDate: new Date().toISOString().split('T')[0],
      partyId: q.party_id,
      placeOfSupply: q.place_of_supply,
      buyerGstin: q.buyer_gstin,
      createdBy: userId,
      receivedAmount: 0,
      items
    };

    const result = invoiceService.doCreateInvoice(db, invoicePayload);
    if (!result.success) return result;

    db.prepare(`
      UPDATE sales_documents SET status = 'converted', converted_to_invoice_id = ?, converted_invoice_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ?
    `).run(result.id, chosenType, quotationId, cid);

    return { success: true, invoiceId: result.id, invoiceNo: result.invoiceNo };
  });

  ipcMain.handle('salesDocuments:updateQuotation', async (event, id, payload, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const doc = db.prepare('SELECT * FROM sales_documents WHERE id = ? AND company_id = ? AND document_type = ?').get(id, cid, 'quotation');
    if (!doc) return { success: false, error: 'Quotation not found' };
    if (doc.status !== 'pending') return { success: false, error: 'Only pending quotations can be edited' };

    const company = db.prepare('SELECT * FROM company WHERE id = ?').get(cid);
    const companyState = company?.state || '';
    const placeOfSupply = payload.placeOfSupply || payload.partyState || companyState;
    const discountAmount = Math.max(0, parseFloat(payload.discountAmount) || 0);
    const items = payload.items || [];

    const { processedItems, subtotal, cgstTotal, sgstTotal, igstTotal, roundOff, totalAmount, amountInWords } = processItems(
      items,
      { invoiceType: payload.invoiceType || 'Retail', companyState, placeOfSupply, discountAmount }
    );

    const validityDays = Math.max(1, parseInt(payload.validityDays, 10) || 30);
    const docDate = payload.documentDate || doc.document_date;
    const validUntil = new Date(docDate);
    validUntil.setDate(validUntil.getDate() + validityDays);
    const validUntilStr = validUntil.toISOString().split('T')[0];

    db.prepare(`
      UPDATE sales_documents SET party_id = ?, invoice_type = ?, document_date = ?, place_of_supply = ?, buyer_gstin = ?,
        subtotal = ?, cgst_amount = ?, sgst_amount = ?, igst_amount = ?, discount_amount = ?, total_amount = ?, round_off = ?, amount_in_words = ?, notes = ?, validity_days = ?, valid_until = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND company_id = ?
    `).run(
      payload.partyId,
      payload.invoiceType || 'Retail',
      docDate,
      placeOfSupply,
      payload.buyerGstin || '',
      subtotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      discountAmount,
      totalAmount,
      roundOff,
      amountInWords,
      payload.notes || '',
      validityDays,
      validUntilStr,
      id,
      cid
    );

    db.prepare('DELETE FROM sales_document_items WHERE sales_document_id = ?').run(id);
    const insertItem = db.prepare(`
      INSERT INTO sales_document_items (sales_document_id, item_id, quantity, rate, taxable_value, gst_rate, cgst_amount, sgst_amount, igst_amount, total_amount, hsn_code, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of processedItems) {
      insertItem.run(id, it.itemId, it.quantity, it.rate, it.taxableValue, it.gstRate, it.cgstAmount, it.sgstAmount, it.igstAmount, it.totalAmount, it.hsnCode || null, it.description || null);
    }

    return { success: true };
  });

  ipcMain.handle('salesDocuments:deleteQuotation', async (event, quotationId, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const doc = db.prepare(`
      SELECT id, status FROM sales_documents WHERE id = ? AND company_id = ? AND document_type = 'quotation'
    `).get(quotationId, cid);
    if (!doc) return { success: false, error: 'Quotation not found' };
    if (doc.status === 'converted') return { success: false, error: 'Cannot delete a converted quotation.' };
    db.prepare('DELETE FROM sales_documents WHERE id = ? AND company_id = ?').run(quotationId, cid);
    return { success: true };
  });

  ipcMain.handle('salesDocuments:duplicateQuotation', async (event, quotationId, companyId, userId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const doc = db.prepare(`
      SELECT * FROM sales_documents WHERE id = ? AND company_id = ? AND document_type = 'quotation'
    `).get(quotationId, cid);
    if (!doc) return { success: false, error: 'Quotation not found' };

    const items = db.prepare(`
      SELECT item_id as itemId, quantity, rate, gst_rate as gstRate, hsn_code as hsnCode, description
      FROM sales_document_items WHERE sales_document_id = ?
    `).all(quotationId);

    const payload = {
      companyId: cid,
      partyId: doc.party_id,
      invoiceType: doc.invoice_type,
      documentDate: new Date().toISOString().split('T')[0],
      placeOfSupply: doc.place_of_supply,
      buyerGstin: doc.buyer_gstin,
      discountAmount: doc.discount_amount || 0,
      validityDays: doc.validity_days || 30,
      notes: doc.notes || '',
      createdBy: userId,
      items
    };

    const partyCheck = db.prepare('SELECT id FROM parties WHERE id = ? AND company_id = ?').get(payload.partyId, cid);
    if (!partyCheck) return { success: false, error: 'Party no longer valid' };

    const documentNumber = getNextQuotationNo(db, cid);
    const company = db.prepare('SELECT * FROM company WHERE id = ?').get(cid);
    const companyState = company?.state || '';
    const placeOfSupply = payload.placeOfSupply || companyState;

    const { processedItems, subtotal, cgstTotal, sgstTotal, igstTotal, roundOff, totalAmount, amountInWords } = processItems(
      items,
      { invoiceType: payload.invoiceType, companyState, placeOfSupply, discountAmount: payload.discountAmount }
    );

    const validityDays = payload.validityDays || 30;
    const validUntil = new Date(payload.documentDate);
    validUntil.setDate(validUntil.getDate() + validityDays);
    const validUntilStr = validUntil.toISOString().split('T')[0];

    const insertDoc = db.prepare(`
      INSERT INTO sales_documents (company_id, document_number, document_type, party_id, invoice_type, document_date,
        place_of_supply, buyer_gstin, subtotal, cgst_amount, sgst_amount, igst_amount, discount_amount, total_amount,
        round_off, amount_in_words, notes, status, validity_days, valid_until, created_by)
      VALUES (?, ?, 'quotation', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
    `);
    insertDoc.run(
      cid, documentNumber, payload.partyId, payload.invoiceType, payload.documentDate, placeOfSupply, payload.buyerGstin || '',
      subtotal, cgstTotal, sgstTotal, igstTotal, payload.discountAmount, totalAmount, roundOff, amountInWords, payload.notes || '',
      validityDays, validUntilStr, payload.createdBy
    );
    const docId = db.prepare('SELECT last_insert_rowid() as id').get().id;

    const insertItem = db.prepare(`
      INSERT INTO sales_document_items (sales_document_id, item_id, quantity, rate, taxable_value, gst_rate, cgst_amount, sgst_amount, igst_amount, total_amount, hsn_code, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of processedItems) {
      insertItem.run(docId, it.itemId, it.quantity, it.rate, it.taxableValue, it.gstRate, it.cgstAmount, it.sgstAmount, it.igstAmount, it.totalAmount, it.hsnCode || null, it.description || null);
    }

    return { success: true, id: docId, documentNumber };
  });
};
