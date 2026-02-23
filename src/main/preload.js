/**
 * IBMS - Electron Preload Script
 * Exposes safe APIs to renderer process via contextBridge
 */

const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods to renderer
contextBridge.exposeInMainWorld('ibms', {
  // Auth
  hasUsers: () => ipcRenderer.invoke('auth:hasUsers'),
  checkUsername: (username) => ipcRenderer.invoke('auth:checkUsername', username),
  createFirstUser: (user) => ipcRenderer.invoke('auth:createFirstUser', user),
  createWithCompany: (userData, companyData) => ipcRenderer.invoke('auth:createWithCompany', userData, companyData),
  login: (username, password, companyCode) => ipcRenderer.invoke('auth:login', username, password, companyCode),
  resetPassword: (username, newPassword) => ipcRenderer.invoke('ibms:resetPassword', username, newPassword),
  logout: (token) => ipcRenderer.invoke('auth:logout', token),
  getSession: () => ipcRenderer.invoke('auth:getSession'),
  saveLastCompanyCode: (companyCode) => ipcRenderer.invoke('auth:saveLastCompanyCode', companyCode),
  getLastCompanyCode: () => ipcRenderer.invoke('auth:getLastCompanyCode'),
  getUsers: (companyId) => ipcRenderer.invoke('auth:getUsers', companyId),
  createUser: (user) => ipcRenderer.invoke('auth:createUser', user),
  updateUser: (user) => ipcRenderer.invoke('auth:updateUser', user),
  getUserProfile: (userId) => ipcRenderer.invoke('auth:getUserProfile', userId),
  updateUserProfile: (userId, data) => ipcRenderer.invoke('auth:updateUserProfile', userId, data),
  
  // Company
  getCompany: (companyId) => ipcRenderer.invoke('company:get', companyId),
  getLogoAsBase64: (logoPath) => ipcRenderer.invoke('company:getLogoAsBase64', logoPath),
  updateCompany: (data) => ipcRenderer.invoke('company:update', data),
  
  // Inventory
  getBrands: (companyId) => ipcRenderer.invoke('inventory:getBrands', companyId),
  createBrand: (name, companyId) => ipcRenderer.invoke('inventory:createBrand', name, companyId),
  updateBrand: (id, name, companyId) => ipcRenderer.invoke('inventory:updateBrand', id, name, companyId),
  deleteBrand: (id, companyId) => ipcRenderer.invoke('inventory:deleteBrand', id, companyId),
  getCategories: (companyId) => ipcRenderer.invoke('inventory:getCategories', companyId),
  createCategory: (name, companyId) => ipcRenderer.invoke('inventory:createCategory', name, companyId),
  updateCategory: (id, name, companyId) => ipcRenderer.invoke('inventory:updateCategory', id, name, companyId),
  deleteCategory: (id, companyId) => ipcRenderer.invoke('inventory:deleteCategory', id, companyId),
  getItems: (sortOrder, companyId) => ipcRenderer.invoke('inventory:getItems', sortOrder, companyId),
  getNextItemCode: (companyId) => ipcRenderer.invoke('inventory:getNextItemCode', companyId),
  getItemByBarcode: (barcode, companyId) => ipcRenderer.invoke('inventory:getItemByBarcode', barcode, companyId),
  createItem: (item) => ipcRenderer.invoke('inventory:createItem', item),
  updateItem: (id, item) => ipcRenderer.invoke('inventory:updateItem', id, item),
  deleteItem: (id, companyId) => ipcRenderer.invoke('inventory:deleteItem', id, companyId),
  
  // Parties
  getParties: (type, companyId) => ipcRenderer.invoke('parties:getAll', type, companyId),
  createParty: (party) => ipcRenderer.invoke('parties:create', party),
  updateParty: (id, party) => ipcRenderer.invoke('parties:update', id, party),
  deactivateParty: (id) => ipcRenderer.invoke('parties:deactivate', id),
  
  // Billing
  createInvoice: (invoice) => ipcRenderer.invoke('billing:createInvoice', invoice),
  getInvoices: (filters) => ipcRenderer.invoke('billing:getInvoices', filters),
  getInvoiceById: (id, companyId) => ipcRenderer.invoke('billing:getInvoiceById', id, companyId),
  recordPayment: (invoiceId, companyId, receivedAmount) => ipcRenderer.invoke('billing:recordPayment', invoiceId, companyId, receivedAmount),
  cancelInvoice: (id, userId, restoreStock, companyId) => ipcRenderer.invoke('billing:cancelInvoice', id, userId, restoreStock, companyId),
  getNextInvoiceNo: (type, companyId) => ipcRenderer.invoke('billing:getNextInvoiceNo', type, companyId),
  getNextInvoiceNoPreview: (type, companyId) => ipcRenderer.invoke('billing:getNextInvoiceNoPreview', type, companyId),

  // Sales documents (quotations)
  getNextQuotationNoPreview: (companyId) => ipcRenderer.invoke('salesDocuments:getNextQuotationNoPreview', companyId),
  createQuotation: (payload) => ipcRenderer.invoke('salesDocuments:createQuotation', payload),
  getQuotations: (filters) => ipcRenderer.invoke('salesDocuments:getQuotations', filters),
  getQuotationById: (id, companyId) => ipcRenderer.invoke('salesDocuments:getQuotationById', id, companyId),
  convertQuotationToInvoice: (quotationId, companyId, userId, invoiceType) => ipcRenderer.invoke('salesDocuments:convertQuotationToInvoice', quotationId, companyId, userId, invoiceType),
  updateQuotation: (id, payload, companyId) => ipcRenderer.invoke('salesDocuments:updateQuotation', id, payload, companyId),
  deleteQuotation: (quotationId, companyId) => ipcRenderer.invoke('salesDocuments:deleteQuotation', quotationId, companyId),
  duplicateQuotation: (quotationId, companyId, userId) => ipcRenderer.invoke('salesDocuments:duplicateQuotation', quotationId, companyId, userId),

  // Ledger
  getLedger: (partyId, fromDate, toDate, invoiceType, companyId) => 
    ipcRenderer.invoke('ledger:getLedger', partyId, fromDate, toDate, invoiceType, companyId),

  // Complaints
  getComplaints: (filters) => ipcRenderer.invoke('complaints:getAll', filters),
  getComplaintsSummary: (companyId) => ipcRenderer.invoke('complaints:getSummary', companyId),
  getComplaintById: (id, companyId) => ipcRenderer.invoke('complaints:getById', id, companyId),
  createComplaint: (complaint) => ipcRenderer.invoke('complaints:create', complaint),
  updateComplaint: (id, complaint) => ipcRenderer.invoke('complaints:update', id, complaint),
  updateComplaintStatus: (id, status, companyId) => ipcRenderer.invoke('complaints:updateStatus', id, status, companyId),
  updateComplaintStatusByInvoiceNo: (invoiceNo, status, companyId) => ipcRenderer.invoke('complaints:updateStatusByInvoiceNo', invoiceNo, status, companyId),
  
  // Handover
  createHandover: (data) => ipcRenderer.invoke('handover:create', data),
  getHandoverCount: (companyId) => ipcRenderer.invoke('handover:getCount', companyId),
  getHandovers: (companyId) => ipcRenderer.invoke('handover:getAll', companyId),
  
  // Reports
  getPartyLedgerReport: (partyId, fromDate, toDate, companyId) => 
    ipcRenderer.invoke('reports:partyLedger', partyId, fromDate, toDate, companyId),
  getItemWiseSales: (fromDate, toDate, companyId) => 
    ipcRenderer.invoke('reports:itemWiseSales', fromDate, toDate, companyId),
  getStockSummary: (companyId) => ipcRenderer.invoke('reports:stockSummary', companyId),
  getGSTSummary: (fromDate, toDate, companyId) => ipcRenderer.invoke('reports:gstSummary', fromDate, toDate, companyId),
  getRetailSummary: (fromDate, toDate, companyId) => ipcRenderer.invoke('reports:retailSummary', fromDate, toDate, companyId),
  getOutstandingBalances: (companyId) => ipcRenderer.invoke('reports:outstandingBalances', companyId),
  getOutstandingReport: (companyId, filters) => ipcRenderer.invoke('reports:outstandingReport', companyId, filters),
  getGSTR1Report: (fromDate, toDate, companyId) => ipcRenderer.invoke('reports:getGSTR1Report', fromDate, toDate, companyId),
  
  // App close / backup
  onCloseRequested: (callback) => {
    const fn = () => callback();
    ipcRenderer.on('app:close-requested', fn);
    return () => ipcRenderer.removeListener('app:close-requested', fn);
  },
  onBackupFailed: (callback) => {
    ipcRenderer.on('app:backup-failed', (_e, msg) => callback(msg));
  },
  confirmClose: (withBackup, companyId) => ipcRenderer.invoke('app:confirmClose', withBackup, companyId),
  closeNow: () => ipcRenderer.invoke('app:closeNow'),

  // Backup
  backupDatabase: (companyId) => ipcRenderer.invoke('backup:create', companyId),
  backupList: (companyId) => ipcRenderer.invoke('backup:list', companyId),
  restoreDatabase: (filePath) => ipcRenderer.invoke('backup:restore', filePath),
  showOpenDialog: () => ipcRenderer.invoke('backup:showOpenDialog'),
  showSaveInvoiceDialog: (defaultName) => ipcRenderer.invoke('billing:showSaveInvoiceDialog', defaultName),
  saveInvoiceToPDF: (html, filePath) => ipcRenderer.invoke('billing:saveInvoiceToPDF', html, filePath),
  printHTML: (html) => ipcRenderer.invoke('billing:printHTML', html),
  exportToExcel: (data, filename) => ipcRenderer.invoke('backup:exportExcel', data, filename),
  showSaveExcelDialog: (defaultName) => ipcRenderer.invoke('billing:showSaveExcelDialog', defaultName),
  exportExcelToFile: (data, filePath) => ipcRenderer.invoke('backup:exportExcelToFile', data, filePath),
  generatePDF: (type, data) => ipcRenderer.invoke('backup:generatePDF', type, data),
  showSavePDFDialog: (defaultName) => ipcRenderer.invoke('backup:showSavePDFDialog', defaultName),
  savePDFToFile: (base64Data, filePath) => ipcRenderer.invoke('backup:savePDFToFile', base64Data, filePath)
});
