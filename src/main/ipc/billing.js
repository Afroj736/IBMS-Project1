/**
 * IPC Handlers for Billing Module
 * GST Invoice & Retail Invoice with tax calculations
 */

const fs = require('fs');
const path = require('path');
const { app, dialog, BrowserWindow } = require('electron');
const { getDatabase } = require('../../database/init');
const invoiceService = require('../services/invoiceService');

module.exports = function(ipcMain) {
  ipcMain.handle('billing:getNextInvoiceNo', async (event, type, companyId) => {
    const db = getDatabase();
    return invoiceService.getNextInvoiceNo(db, type, companyId);
  });

  ipcMain.handle('billing:getNextInvoiceNoPreview', async (event, type, companyId) => {
    const db = getDatabase();
    return invoiceService.getNextInvoiceNoPreview(db, type, companyId);
  });

  ipcMain.handle('billing:createInvoice', async (event, invoice) => {
    const db = getDatabase();
    return invoiceService.doCreateInvoice(db, invoice);
  });

  ipcMain.handle('billing:getInvoices', async (event, filters = {}) => {
    const db = getDatabase();
    const cid = filters.companyId || 1;
    let sql = `
      SELECT i.*, p.name as party_name, p.phone as party_phone, p.gstin as party_gstin, p.state as party_state
      FROM invoices i JOIN parties p ON i.party_id = p.id AND p.company_id = ?
      WHERE i.company_id = ? AND i.is_cancelled = 0
    `;
    const params = [cid, cid];
    if (filters.invoiceNo) { sql += ' AND i.invoice_no LIKE ?'; params.push('%' + filters.invoiceNo + '%'); }
    if (filters.fromDate) { sql += ' AND i.invoice_date >= ?'; params.push(filters.fromDate); }
    if (filters.toDate) { sql += ' AND i.invoice_date <= ?'; params.push(filters.toDate); }
    if (filters.partyId) { sql += ' AND i.party_id = ?'; params.push(filters.partyId); }
    if (filters.invoiceType) { sql += ' AND i.invoice_type = ?'; params.push(filters.invoiceType); }
    sql += ' ORDER BY i.invoice_date DESC, i.id DESC LIMIT 500';
    return db.prepare(sql).all(...params);
  });

  ipcMain.handle('billing:getInvoiceById', async (event, id, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const inv = db.prepare(`
      SELECT i.*, p.name as party_name, p.gstin as party_gstin, p.address as party_address, p.state as party_state, p.phone as party_phone
      FROM invoices i JOIN parties p ON i.party_id = p.id
      WHERE i.id = ? AND i.company_id = ?
    `).get(id, cid);
    if (!inv) return null;
    const received = inv.received_amount ?? inv.receivedAmount ?? 0;
    const total = inv.total_amount ?? 0;
    inv.received_amount = parseFloat(received) || 0;
    inv.balance_amount = Math.max(0, total - inv.received_amount);
    inv.receivedAmount = inv.received_amount;
    inv.balanceAmount = inv.balance_amount;
    inv.items = db.prepare(`
      SELECT ii.*, it.name as item_name, it.item_code as item_code, COALESCE(ii.hsn_code, it.hsn_code) as hsn_code, it.unit, ii.description
      FROM invoice_items ii JOIN items it ON ii.item_id = it.id
      WHERE ii.invoice_id = ?
    `).all(id);
    return inv;
  });

  ipcMain.handle('billing:showSaveInvoiceDialog', async (event, defaultName) => {
    const userPath = app.getPath('documents');
    const name = (defaultName || 'Invoice.pdf').replace(/\.html$/i, '.pdf');
    const defaultPath = path.join(userPath, name);
    const result = await dialog.showSaveDialog({
      title: 'Save Invoice as PDF',
      defaultPath,
      filterIndex: 0,
      filters: [
        { name: 'PDF Files', extensions: ['pdf'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (result.canceled || !result.filePath) return null;
    return result.filePath.endsWith('.pdf') ? result.filePath : result.filePath + '.pdf';
  });

  ipcMain.handle('billing:showSaveExcelDialog', async (event, defaultName) => {
    const userPath = app.getPath('documents');
    const name = (defaultName || 'export.xlsx').replace(/\.(xls|xlsx)?$/i, '.xlsx');
    const defaultPath = path.join(userPath, name);
    const result = await dialog.showSaveDialog({
      title: 'Save Ledger as Excel',
      defaultPath,
      filterIndex: 0,
      filters: [
        { name: 'Excel Files', extensions: ['xlsx'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (result.canceled || !result.filePath) return null;
    return result.filePath.endsWith('.xlsx') ? result.filePath : result.filePath + '.xlsx';
  });

  ipcMain.handle('billing:saveInvoiceToPDF', async (event, html, filePath) => {
    if (!filePath || !html) return { success: false, error: 'Missing path or content' };
    try {
      const win = new BrowserWindow({ show: false, webPreferences: { sandbox: false } });
      const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
      await win.loadURL(dataUrl);
      const pdfData = await win.webContents.printToPDF({
        printBackground: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
        pageSize: 'A4'
      });
      win.close();
      fs.writeFileSync(filePath, pdfData);
      return { success: true, path: filePath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('billing:printHTML', async (event, html) => {
    if (!html) return { success: false, error: 'Missing content' };
    try {
      const win = new BrowserWindow({ show: false, webPreferences: { sandbox: false } });
      const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
      await win.loadURL(dataUrl);
      win.webContents.print({ silent: false, printBackground: true }, (success, err) => {
        win.close();
      });
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('billing:recordPayment', async (event, invoiceId, companyId, receivedAmount) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const inv = db.prepare('SELECT id, invoice_no, party_id, invoice_date, total_amount, received_amount, balance_amount, invoice_type FROM invoices WHERE id = ? AND company_id = ? AND is_cancelled = 0').get(invoiceId, cid);
    if (!inv) return { success: false, error: 'Invoice not found or cancelled' };
    const total = parseFloat(inv.total_amount) || 0;
    const newReceived = Math.max(0, Math.min(total, parseFloat(receivedAmount) || 0));
    const newBalance = Math.max(0, total - newReceived);
    const oldReceived = parseFloat(inv.received_amount) || 0;
    const paymentAmount = Math.round((newReceived - oldReceived) * 100) / 100;

    const entryDate = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();

    const run = db.transaction(() => {
      db.prepare('UPDATE invoices SET received_amount = ?, balance_amount = ? WHERE id = ? AND company_id = ?').run(newReceived, newBalance, invoiceId, cid);

      if (paymentAmount > 0) {
        const prevEntry = db.prepare(
          'SELECT balance, balance_type FROM ledger_entries WHERE party_id = ? AND (company_id = ? OR company_id IS NULL) ORDER BY id DESC LIMIT 1'
        ).get(inv.party_id, cid);
        const prevBal = prevEntry?.balance || 0;
        const prevType = prevEntry?.balance_type || 'Debit';
        const numericBal = prevType === 'Debit' ? prevBal : -prevBal;
        const newNumeric = numericBal - paymentAmount;
        const payBal = Math.round(Math.abs(newNumeric) * 100) / 100;
        const payType = newNumeric >= 0 ? 'Debit' : 'Credit';
        const creditAmt = Math.round(paymentAmount * 100) / 100;
        db.prepare(`
          INSERT INTO ledger_entries (company_id, party_id, entry_type, reference_id, reference_no, entry_date, debit_amount, credit_amount, balance, balance_type, narration, invoice_type)
          VALUES (?, ?, 'Payment', ?, ?, ?, 0, ?, ?, ?, ?, ?)
        `).run(cid, inv.party_id, invoiceId, inv.invoice_no, entryDate, creditAmt, payBal, payType, `Payment received - ${inv.invoice_no}`, inv.invoice_type || null);
      }
    });
    run();
    return { success: true };
  });

  ipcMain.handle('billing:cancelInvoice', async (event, id, userId, restoreStock = false, companyId) => {
    const db = getDatabase();
    const cid = companyId || 1;
    const inv = db.prepare('SELECT * FROM invoices WHERE id = ? AND company_id = ? AND is_cancelled = 0').get(id, cid);
    if (!inv) return { success: false, error: 'Invoice not found or already cancelled' };
    
    if (restoreStock) {
      const items = db.prepare('SELECT item_id, quantity FROM invoice_items WHERE invoice_id = ?').all(id);
      const updateStock = db.prepare('UPDATE items SET current_stock = current_stock + ? WHERE id = ? AND company_id = ?');
      for (const it of items) {
        const qty = parseFloat(it.quantity) || 0;
        if (qty > 0) updateStock.run(qty, it.item_id, cid);
      }
    }
    
    db.prepare('UPDATE invoices SET is_cancelled = 1, cancelled_by = ?, cancelled_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ?').run(userId, id, cid);
    
    const prevEntry = db.prepare('SELECT balance, balance_type FROM ledger_entries WHERE party_id = ? ORDER BY id DESC LIMIT 1').get(inv.party_id);
    let newBal = (prevEntry?.balance || 0) - inv.total_amount;
    let newType = newBal >= 0 ? 'Debit' : 'Credit';
    newBal = Math.abs(newBal);
    
    db.prepare(`
      INSERT INTO ledger_entries (company_id, party_id, entry_type, reference_id, reference_no, entry_date, debit_amount, credit_amount, balance, balance_type, narration, invoice_type)
      VALUES (?, ?, 'Adjustment', ?, ?, date('now'), 0, ?, ?, ?, 'Invoice Cancelled - ' || ?, ?)
    `).run(cid, inv.party_id, id, inv.invoice_no, inv.total_amount, newBal, newType, inv.invoice_no, inv.invoice_type);
    
    return { success: true };
  });
};
