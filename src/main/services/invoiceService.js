/**
 * Invoice creation service - single place for creating invoices (billing + convert from quotation)
 */

const { getCurrentFinancialYear } = require('../../database/init');
const { processItems } = require('../lib/billingCalc');

function getNextInvoiceNo(db, invoiceType, companyId) {
  const fy = getCurrentFinancialYear();
  const cid = companyId || 1;
  let seq = db.prepare('SELECT last_number FROM invoice_sequences WHERE company_id = ? AND financial_year = ? AND invoice_type = ?')
    .get(cid, fy, invoiceType);
  if (!seq) {
    db.prepare('INSERT INTO invoice_sequences (company_id, financial_year, invoice_type, last_number) VALUES (?, ?, ?, 0)')
      .run(cid, fy, invoiceType);
    seq = { last_number: 0 };
  }
  const nextNo = seq.last_number + 1;
  db.prepare('UPDATE invoice_sequences SET last_number = ? WHERE company_id = ? AND financial_year = ? AND invoice_type = ?')
    .run(nextNo, cid, fy, invoiceType);
  const prefix = invoiceType === 'GST' ? 'G' : 'R';
  return `${prefix}${String(nextNo).padStart(2, '0')}`;
}

function getNextInvoiceNoPreview(db, invoiceType, companyId) {
  const fy = getCurrentFinancialYear();
  const cid = companyId || 1;
  let seq = db.prepare('SELECT last_number FROM invoice_sequences WHERE company_id = ? AND financial_year = ? AND invoice_type = ?')
    .get(cid, fy, invoiceType);
  if (!seq) seq = { last_number: 0 };
  const nextNo = seq.last_number + 1;
  const prefix = invoiceType === 'GST' ? 'G' : 'R';
  return `${prefix}${String(nextNo).padStart(2, '0')}`;
}

/**
 * Create invoice in DB: validate, process items, insert invoice + items, update stock, ledger.
 * @param {object} db - database instance
 * @param {object} invoice - { companyId, invoiceType, invoiceDate, partyId, placeOfSupply, buyerGstin, createdBy, receivedAmount?, items: [{ itemId, quantity, rate, gstRate, hsnCode?, description? }] }
 * @returns {object} { success: true, id, invoiceNo } or { success: false, error }
 */
function doCreateInvoice(db, invoice) {
  const cid = invoice.companyId || 1;
  const company = db.prepare('SELECT * FROM company WHERE id = ?').get(cid);
  const companyState = company?.state || '';

  const partyCheck = db.prepare('SELECT id FROM parties WHERE id = ? AND company_id = ?').get(invoice.partyId, cid);
  if (!partyCheck) return { success: false, error: 'Invalid party for this company' };

  const items = invoice.items || [];
  for (const it of items) {
    const itemCheck = db.prepare('SELECT id FROM items WHERE id = ? AND company_id = ?').get(it.itemId, cid);
    if (!itemCheck) return { success: false, error: 'Invalid item for this company' };
  }

  const invoiceType = (String(invoice.invoiceType || '').trim().toUpperCase() === 'GST') ? 'GST' : 'Retail';
  const invoiceNo = getNextInvoiceNo(db, invoiceType, cid);
  const placeOfSupply = invoice.placeOfSupply || invoice.partyState || companyState;

  const { processedItems, subtotal, cgstTotal, sgstTotal, igstTotal, roundOff, totalAmount, amountInWords } = processItems(
    items,
    { invoiceType, companyState, placeOfSupply, discountAmount: 0 }
  );

  const receivedAmount = parseFloat(invoice.receivedAmount) || 0;
  const balanceAmount = Math.max(0, totalAmount - receivedAmount);

  const insertInv = db.prepare(`
    INSERT INTO invoices (company_id, invoice_no, invoice_type, invoice_date, party_id, place_of_supply, buyer_gstin,
      subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, round_off, amount_in_words, notes, received_amount, balance_amount, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertInv.run(
    cid,
    invoiceNo,
    invoiceType,
    invoice.invoiceDate || new Date().toISOString().split('T')[0],
    invoice.partyId,
    placeOfSupply,
    invoice.buyerGstin || '',
    subtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalAmount,
    roundOff,
    amountInWords,
    invoice.notes || '',
    receivedAmount,
    balanceAmount,
    invoice.createdBy || null
  );
  const invoiceId = db.prepare('SELECT last_insert_rowid() as id').get().id;

  const insertItem = db.prepare(`
    INSERT INTO invoice_items (invoice_id, item_id, quantity, rate, taxable_value, gst_rate, cgst_amount, sgst_amount, igst_amount, total_amount, hsn_code, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateStock = db.prepare('UPDATE items SET current_stock = current_stock - ? WHERE id = ?');

  for (const it of processedItems) {
    insertItem.run(invoiceId, it.itemId, it.quantity, it.rate, it.taxableValue, it.gstRate, it.cgstAmount, it.sgstAmount, it.igstAmount, it.totalAmount, it.hsnCode || null, it.description || null);
    updateStock.run(it.quantity, it.itemId);
  }

  const party = db.prepare('SELECT * FROM parties WHERE id = ?').get(invoice.partyId);
  const prevEntry = db.prepare(`
    SELECT balance, balance_type FROM ledger_entries WHERE party_id = ? ORDER BY id DESC LIMIT 1
  `).get(invoice.partyId);

  let prevBal = prevEntry?.balance || 0;
  let prevType = prevEntry?.balance_type || 'Debit';
  if (party?.opening_balance && !prevEntry) {
    prevBal = Math.abs(party.opening_balance);
    prevType = party.balance_type || 'Debit';
  }

  let newBal = prevBal + totalAmount;
  let newType = 'Debit';
  if (prevType === 'Credit') {
    if (totalAmount > prevBal) {
      newBal = totalAmount - prevBal;
      newType = 'Debit';
    } else {
      newBal = prevBal - totalAmount;
      newType = 'Credit';
    }
  }

  db.prepare(`
    INSERT INTO ledger_entries (company_id, party_id, entry_type, reference_id, reference_no, entry_date, debit_amount, credit_amount, balance, balance_type, narration, invoice_type)
    VALUES (?, ?, 'Invoice', ?, ?, ?, ?, 0, ?, ?, ?, ?)
  `).run(cid, invoice.partyId, invoiceId, invoiceNo, invoice.invoiceDate, totalAmount, newBal, newType, `Invoice ${invoiceNo}`, invoiceType);

  if (receivedAmount > 0) {
    let payBal;
    let payType;
    if (newType === 'Debit') {
      payBal = newBal - receivedAmount;
      if (payBal >= 0) {
        payType = 'Debit';
      } else {
        payType = 'Credit';
        payBal = -payBal;
      }
    } else {
      payBal = newBal - receivedAmount;
      if (payBal > 0) {
        payType = 'Credit';
      } else {
        payType = 'Debit';
        payBal = payBal < 0 ? -payBal : 0;
      }
    }
    db.prepare(`
      INSERT INTO ledger_entries (company_id, party_id, entry_type, reference_id, reference_no, entry_date, debit_amount, credit_amount, balance, balance_type, narration, invoice_type)
      VALUES (?, ?, 'Payment', ?, ?, ?, 0, ?, ?, ?, ?, ?)
    `).run(cid, invoice.partyId, invoiceId, invoiceNo, invoice.invoiceDate, receivedAmount, payBal, payType, `Payment received - ${invoiceNo}`, invoiceType);
  }

  return { success: true, id: invoiceId, invoiceNo };
}

module.exports = {
  getNextInvoiceNo,
  getNextInvoiceNoPreview,
  doCreateInvoice
};
