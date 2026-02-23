/**
 * IPC Handlers for Backup, Restore, Excel Export, PDF Generation
 */

const fs = require('fs');
const path = require('path');
const { app, dialog, BrowserWindow } = require('electron');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const { getDatabase, getDatabasePath, closeDatabase } = require('../../database/init');

module.exports = function(ipcMain) {
  // List backups in Documents folder (filtered by company)
  ipcMain.handle('backup:list', async (_event, companyId) => {
    try {
      const cid = companyId || 1;
      const userPath = app.getPath('documents');
      const files = fs.readdirSync(userPath).filter(f => f.startsWith('ibms_backup_') && f.endsWith('.db'));
      const backups = files
        .filter(f => {
          // New format: ibms_backup_c{companyId}_{timestamp}.db - filter by company
          const newMatch = f.match(/^ibms_backup_c(\d+)_(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.db$/);
          if (newMatch) return parseInt(newMatch[1], 10) === cid;
          // Old format (no company): ibms_backup_{timestamp}.db - show only to company 1
          const oldMatch = f.match(/^ibms_backup_(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.db$/);
          if (oldMatch) return cid === 1;
          return false;
        })
        .map(f => {
          const filePath = path.join(userPath, f);
          const stat = fs.statSync(filePath);
          const newMatch = f.match(/^ibms_backup_c\d+_(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.db$/);
          const oldMatch = f.match(/^ibms_backup_(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.db$/);
          const match = newMatch || oldMatch;
          let mtime = stat.mtime;
          if (match) {
            const isoStr = `${match[1]}T${match[2]}:${match[3]}:${match[4]}`;
            const d = new Date(isoStr);
            if (!isNaN(d.getTime())) mtime = d;
          }
          return {
            name: f,
            path: filePath,
            date: mtime,
            size: stat.size
          };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
      return { success: true, backups };
    } catch (e) {
      return { success: false, backups: [], error: e.message };
    }
  });

  // Show file open dialog for restore
  ipcMain.handle('backup:showOpenDialog', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Select Backup File',
      filters: [{ name: 'Database', extensions: ['db'] }],
      properties: ['openFile']
    });
    return result.canceled ? null : result.filePaths[0];
  });

  // Backup database (company-scoped filename)
  ipcMain.handle('backup:create', async (_event, companyId) => {
    const cid = companyId || 1;
    const dbPath = getDatabasePath();
    const userPath = app.getPath('documents');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const backupPath = path.join(userPath, `ibms_backup_c${cid}_${timestamp}.db`);
    fs.copyFileSync(dbPath, backupPath);
    return { success: true, path: backupPath };
  });

  // Restore database
  ipcMain.handle('backup:restore', async (event, filePath) => {
    if (!filePath) return { success: false, error: 'No file selected' };
    const dbPath = getDatabasePath();
    try {
      // Close database to release file lock (required on Windows)
      closeDatabase();
      // Remove WAL/SHM files - they belong to the old session and would cause
      // SQLite to replay old journal data, reverting the restored backup
      const walPath = dbPath + '-wal';
      const shmPath = dbPath + '-shm';
      try { if (fs.existsSync(walPath)) fs.unlinkSync(walPath); } catch (_) {}
      try { if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath); } catch (_) {}
      // Copy backup over the main db file
      fs.copyFileSync(filePath, dbPath);
      app.relaunch();
      app.quit();
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message || 'Restore failed' };
    }
  });

  // Export to Excel
  ipcMain.handle('backup:exportExcel', async (event, data, filename) => {
    const wb = XLSX.utils.book_new();
    if (Array.isArray(data) && data.length > 0) {
      const ws = XLSX.utils.json_to_sheet(data);
      XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    } else if (typeof data === 'object' && data.sheets) {
      for (const [name, rows] of Object.entries(data.sheets)) {
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
      }
    }
    const userPath = app.getPath('documents');
    const filePath = path.join(userPath, filename || 'export.xlsx');
    XLSX.writeFile(wb, filePath);
    return { success: true, path: filePath };
  });

  // Show save dialog for Excel (ledger, etc.)
  ipcMain.handle('backup:showSaveExcelDialog', async (event, defaultName) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const userPath = app.getPath('documents');
    const name = (defaultName || 'export.xlsx').replace(/\.(xls|xlsx)?$/i, '.xlsx');
    const defaultPath = path.join(userPath, name);
    const result = await dialog.showSaveDialog(win || undefined, {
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

  // Export Excel to specified file path
  ipcMain.handle('backup:exportExcelToFile', async (event, data, filePath) => {
    if (!filePath) return { success: false, error: 'No file path selected' };
    try {
      const wb = XLSX.utils.book_new();
      if (Array.isArray(data)) {
        const ws = data.length > 0
          ? XLSX.utils.json_to_sheet(data)
          : XLSX.utils.json_to_sheet([{ Date: '', Particulars: '', Debit: '', Credit: '', Balance: '' }]);
        XLSX.utils.book_append_sheet(wb, ws, 'Ledger');
      } else if (typeof data === 'object' && data.sheets) {
        for (const [name, rows] of Object.entries(data.sheets)) {
          const ws = Array.isArray(rows) && rows.length > 0
            ? XLSX.utils.json_to_sheet(rows)
            : XLSX.utils.json_to_sheet([{}]);
          XLSX.utils.book_append_sheet(wb, ws, (name || 'Sheet1').slice(0, 31));
        }
      } else {
        return { success: false, error: 'Invalid data format' };
      }
      XLSX.writeFile(wb, filePath);
      return { success: true, path: filePath };
    } catch (e) {
      return { success: false, error: e.message || String(e) };
    }
  });

  // Show save dialog for PDF (ledger, etc.)
  ipcMain.handle('backup:showSavePDFDialog', async (event, defaultName) => {
    const userPath = app.getPath('documents');
    const name = (defaultName || 'export.pdf').replace(/\.html$/i, '.pdf');
    const defaultPath = path.join(userPath, name);
    const result = await dialog.showSaveDialog({
      title: 'Save Ledger as PDF',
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

  // Save PDF from base64 to file
  ipcMain.handle('backup:savePDFToFile', async (event, base64Data, filePath) => {
    if (!base64Data || !filePath) return { success: false, error: 'Missing data or path' };
    try {
      const buffer = Buffer.from(base64Data, 'base64');
      fs.writeFileSync(filePath, buffer);
      return { success: true, path: filePath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Generate PDF (invoice or ledger)
  ipcMain.handle('backup:generatePDF', async (event, type, data) => {
    return new Promise((resolve, reject) => {
      try {
        const opts = type === 'gstr1' ? { size: 'A4', layout: 'landscape', margin: 40 } : { size: 'A4', margin: 40 };
        const doc = new PDFDocument(opts);
        const chunks = [];
        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks).toString('base64')));
        doc.on('error', reject);

        if (type === 'invoice') {
          renderInvoicePDF(doc, data);
        } else if (type === 'ledger') {
          renderLedgerPDF(doc, data);
        } else if (type === 'gstr1') {
          renderGSTR1PDF(doc, data);
        } else if (type === 'tableReport') {
          renderTableReportPDF(doc, data);
        }
        doc.end();
      } catch (e) {
        reject(e);
      }
    });
  });
};

function renderInvoicePDF(doc, data) {
  const { company, invoice, party } = data;
  const font = 'Helvetica';
  
  // Header
  if (company?.name) doc.fontSize(18).font(font).text(company.name, { align: 'center' });
  if (company?.address) doc.fontSize(10).text(company.address, { align: 'center' });
  if (company?.gstin) doc.text(`GSTIN: ${company.gstin}`, { align: 'center' });
  doc.moveDown(2);

  doc.fontSize(14).text(invoice.invoice_type === 'GST' ? 'TAX INVOICE' : 'INVOICE', { align: 'center' });
  doc.moveDown(1);

  // Invoice details
  doc.fontSize(10);
  doc.text(`Invoice No: ${invoice.invoice_no}`, 50, doc.y);
  doc.text(`Date: ${invoice.invoice_date}`, 350, doc.y - 12);
  doc.moveDown(1);

  // Bill To
  doc.text('Bill To:', 50);
  doc.text(party?.name || '', 50);
  doc.text(party?.address || '', 50);
  if (party?.gstin) doc.text(`GSTIN: ${party.gstin}`, 50);
  doc.moveDown(2);

  // Table header
  const tableTop = doc.y;
  doc.font(font).fontSize(9);
  doc.text('Sr.No', 50, tableTop);
  doc.text('Item', 85, tableTop);
  doc.text('HSN', 210, tableTop);
  doc.text('Qty', 260, tableTop);
  doc.text('Rate', 300, tableTop);
  doc.text('Amount', 360, tableTop);
  doc.text('Tax', 430, tableTop);
  doc.text('Total', 490, tableTop);
  doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();
  doc.y = tableTop + 20;

  let y = doc.y;
  let srNo = 1;
  for (const it of invoice.items || []) {
    if (y > 700) { doc.addPage(); y = 40; doc.y = 40; }
    const taxAmt = (it.cgst_amount || 0) + (it.sgst_amount || 0) + (it.igst_amount || 0);
    const desc = (it.description || '').trim();
    const rowH = desc ? 28 : 18;
    doc.fontSize(9).text(String(srNo), 50, y);
    doc.text((it.item_name || '').slice(0, 22), 85, y);
    if (desc) {
      doc.fontSize(8).fillColor('#6b7280').text(desc.slice(0, 32), 85, y + 12);
      doc.fillColor('black');
    }
    const midY = desc ? y + 6 : y;
    doc.fontSize(9).text(it.hsn_code || '', 210, midY);
    doc.text(String(it.quantity), 260, midY);
    doc.text(String(it.rate), 300, midY);
    doc.text((it.taxable_value || 0).toFixed(2), 360, midY);
    doc.text(taxAmt.toFixed(2), 430, midY);
    doc.text((it.total_amount || 0).toFixed(2), 490, midY);
    srNo++;
    y += rowH;
    doc.y = y;
  }

  doc.moveDown(2);
  doc.text(`Subtotal: ${(invoice.subtotal || 0).toFixed(2)}`, 350);
  if (invoice.cgst_amount) doc.text(`CGST: ${invoice.cgst_amount.toFixed(2)}`, 350);
  if (invoice.sgst_amount) doc.text(`SGST: ${invoice.sgst_amount.toFixed(2)}`, 350);
  if (invoice.igst_amount) doc.text(`IGST: ${invoice.igst_amount.toFixed(2)}`, 350);
  doc.fontSize(11).text(`Total: ₹ ${(invoice.total_amount || 0).toFixed(2)}`, 350);
  doc.fontSize(9).text(`Amount in Words: ${invoice.amount_in_words || ''}`, 50, doc.y + 5);
  doc.moveDown(3);
  doc.text('Authorized Signatory', 400, doc.y);
}

function renderLedgerPDF(doc, data) {
  const { company, party, entries, fromDate, toDate } = data;
  const font = 'Helvetica';
  doc.font(font).fontSize(16).text(company?.name || 'Ledger Report', { align: 'center' });
  doc.fontSize(12).text(party?.name || 'Ledger', { align: 'center' });
  if (fromDate || toDate) {
    doc.fontSize(10).text(`Period: ${fromDate || ''} to ${toDate || ''}`, { align: 'center' });
  }
  doc.moveDown(2);
  doc.fontSize(10);
  const tableTop = doc.y;
  const colDate = 50;
  const colParticulars = 120;
  const colDebit = 350;
  const colCredit = 420;
  const colBalance = 480;
  const rightAlign = { width: 80, align: 'right' };
  doc.text('Date', colDate, tableTop);
  doc.text('Particulars', colParticulars, tableTop);
  doc.text('Debit', colDebit, tableTop);
  doc.text('Credit', colCredit, tableTop);
  doc.text('Balance', colBalance, tableTop);
  doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();
  let y = tableTop + 20;
  const rowHeight = 16;
  const pageBottom = 750;
  for (const e of entries || []) {
    if (y > pageBottom) { doc.addPage({ size: 'A4', margin: 40 }); y = 40; doc.y = 40; }
    const debitStr = e.debit_amount ? e.debit_amount.toFixed(2) : '';
    const creditStr = e.credit_amount ? e.credit_amount.toFixed(2) : '';
    const balanceStr = `${e.balance_type === 'Credit' ? '-' : ''}${(e.balance ?? 0).toFixed(2)}`;
    doc.text(e.entry_date || '-', colDate, y);
    doc.text((e.narration || e.reference_no || '-').slice(0, 40), colParticulars, y);
    doc.text(debitStr, colDebit, y, { width: 65, align: 'right' });
    doc.text(creditStr, colCredit, y, { width: 55, align: 'right' });
    doc.text(balanceStr, colBalance, y, { width: 70, align: 'right' });
    y += rowHeight;
    doc.y = y;
  }
}

function renderTableReportPDF(doc, data) {
  const { title, headers, rows, fromDate, toDate } = data;
  const font = 'Helvetica';
  doc.font(font).fontSize(18).text(title || 'Report', { align: 'center' });
  doc.moveDown(0.5);
  if (fromDate || toDate) {
    doc.fontSize(10).text(`Date Range: ${fromDate || ''} to ${toDate || ''}`, { align: 'center' });
    doc.moveDown(1);
  }
  doc.fontSize(9);
  const colCount = (headers || []).length;
  const pageW = doc.page.width - 80;
  const colW = colCount > 0 ? Math.min(pageW / colCount, 80) : 60;
  let x = 50;
  (headers || []).forEach(h => { doc.text(String(h).slice(0, 15), x, doc.y, { width: colW }); x += colW; });
  doc.moveTo(50, doc.y + 12).lineTo(50 + colCount * colW, doc.y + 12).stroke();
  doc.y += 16;
  let y = doc.y;
  for (const row of rows || []) {
    if (y > 720) { doc.addPage({ size: 'A4', margin: 40 }); y = 40; doc.y = 40; doc.fontSize(9); }
    x = 50;
    const vals = Array.isArray(row) ? row : Object.values(row);
    vals.forEach((v, i) => { doc.text(String(v ?? '').slice(0, 18), x, y, { width: colW }); x += colW; });
    y += 14;
    doc.y = y;
  }
}

function renderGSTR1PDF(doc, data) {
  const { company, sales, fromDate, toDate } = data;
  const font = 'Helvetica';
  const margin = 40;
  const rowH = 16;
  const fontSize = 7;

  doc.font(font).fontSize(14).text('GSTR-1 (Sales)', { align: 'center' });
  doc.moveDown(0.5);
  doc.fontSize(9);
  doc.text(company?.name || '', margin);
  doc.text(company?.phone ? `Mobile: ${company.phone}` : '', margin);
  doc.text(company?.gstin ? `GST No: ${company.gstin}` : '', margin);
  doc.text(`Date Range: ${fromDate || ''} to ${toDate || ''}`, margin);
  doc.moveDown(1);
  doc.fontSize(10).text('Sales', margin);
  doc.moveDown(0.5);

  doc.font(font).fontSize(fontSize);
  const colW = [82, 50, 24, 40, 34, 30, 36, 22, 36, 30, 30, 30, 22, 34];
  const totalColW = colW.reduce((a, b) => a + b, 0);
  const headers = ['GSTIN', 'Customer', 'StCd', 'State', 'Inv No', 'Date', 'Value', 'Tax%', 'Taxable', 'CGST', 'SGST', 'IGST', 'CESS', 'Total'];

  function truncateToFit(str, maxW) {
    let s = String(str || '');
    while (s.length > 0 && doc.widthOfString(s) > maxW) s = s.slice(0, -1);
    return s;
  }

  function drawTableRow(y, vals) {
    let x = margin;
    vals.forEach((v, i) => {
      const align = i >= 6 ? 'right' : 'left';
      const pad = 4;
      const cellW = colW[i] - pad * 2;
      const textX = x + pad;
      const str = String(v);
      const displayVal = (i === 0 && str.length <= 15) ? str : truncateToFit(str, cellW);
      doc.text(displayVal, textX, y + 5, { width: cellW, align });
      x += colW[i];
    });
  }

  function drawTableGrid(startY, endY, drawTop) {
    let x = margin;
    for (let i = 0; i <= colW.length; i++) {
      doc.moveTo(x, startY).lineTo(x, endY).stroke();
      if (i < colW.length) x += colW[i];
    }
    if (drawTop) doc.moveTo(margin, startY).lineTo(margin + totalColW, startY).stroke();
    doc.moveTo(margin, endY).lineTo(margin + totalColW, endY).stroke();
  }

  const headerY = doc.y;
  drawTableRow(headerY, headers);
  const headerBottom = headerY + rowH;
  drawTableGrid(headerY, headerBottom, true);
  doc.y = headerBottom + 2;

  let y = doc.y;
  for (const r of sales || []) {
    if (y > 520) {
      doc.addPage({ size: 'A4', layout: 'landscape', margin });
      y = margin;
      doc.y = margin;
      doc.fontSize(fontSize);
    }
    const igstVal = ((r.integratedTax || 0) > 0 ? (r.integratedTax || 0) : 0).toFixed(2);
    const vals = [
      (r.gstin || '').slice(0, 15),
      (r.customerName || '').slice(0, 14),
      (r.stateCode || '').slice(0, 4),
      (r.stateName || '').slice(0, 12),
      (r.invoiceNo || '').slice(0, 10),
      (r.invoiceDate || '').slice(0, 10),
      (r.invoiceValue || 0).toFixed(2),
      (r.taxPct || '') + '%',
      (r.taxableValue || 0).toFixed(2),
      (r.centralTax || 0).toFixed(2),
      (r.stateTax || 0).toFixed(2),
      igstVal,
      (r.cess || 0).toFixed(2),
      (r.totalTax || 0).toFixed(2)
    ];
    drawTableRow(y, vals);
    drawTableGrid(y, y + rowH, false);
    y += rowH;
    doc.y = y;
  }

  doc.moveDown(1.5);
  doc.fontSize(9).text('Sales Return', margin);
  doc.moveDown(0.3);
  doc.fontSize(fontSize).text('No data', margin);
  doc.moveDown(1);
  doc.fontSize(9).text('Purchase Return', margin);
  doc.moveDown(0.3);
  doc.fontSize(fontSize).text('No data', margin);
}
