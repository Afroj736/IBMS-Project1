# IBMS - Changelog

## Invoice Print Updates (Latest)

All fixes and updates to the printable bill/invoice view. **Do not modify these without reverting this changelog.**

### Print Bill Layout & Features

1. **Print Window Fix** – Replaced `document.write` with Blob URL to fix white screen when clicking Print. Print opens in a new window with proper HTML content.

2. **Header Layout**
   - **TAX INVOICE** – Centered heading (always shows "TAX INVOICE")
   - **Company logo** – Top right corner
   - **ORIGINAL FOR RECIPIENT** – Small box below title
   - **Invoice No & Date** – In rectangular boxes above the horizontal grey line (below header), Invoice No left, Date right

3. **Shop & Customer Section**
   - **Vertical grey line** – Between shop details (left) and Bill To customer (right)
   - **Left:** Shop name, full address, phone, GSTIN
   - **Right:** Bill To heading, customer name, address, GSTIN, phone

4. **Table**
   - **Columns:** Item | HSN | Qty | Rate | Tax | Amount (Taxable column removed)
   - **Tax column format:** `₹ 10.00 (10%)` – amount with tax % in brackets
   - **Column headers** – Centered text

5. **Totals Section**
   - Subtotal, CGST, SGST, Total (IGST removed from display)
   - For interstate invoices: IGST split 50-50 into CGST/SGST for display

6. **Logo Support** – Added `company:getLogoAsBase64` IPC to load logo from file path for print view

7. **Electron** – Added `setWindowOpenHandler` in main.js to allow print window to open

### Modified Files

- `src/renderer/js/pages/billing.js` – Print layout, viewInvoice, buildPrintBillHTML
- `src/main/ipc/company.js` – getLogoAsBase64 handler
- `src/main/preload.js` – getLogoAsBase64 exposure
- `src/main/main.js` – setWindowOpenHandler
