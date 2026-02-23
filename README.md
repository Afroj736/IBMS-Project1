# IBMS - Inventory & Billing Management System

Offline-first desktop application for Indian businesses built with Electron. Supports GST-compliant invoicing, inventory management, party ledger, and reports.

## Features

- **User Authentication**: Role-based login (ADMIN, BILLING_USER) with bcrypt password hashing
- **Company Setup**: Company details, GSTIN, state, financial year
- **Inventory**: Brands, categories, items with barcode, HSN, GST%, stock
- **Parties**: Customers and vendors with GSTIN, address, opening balance
- **Billing**: GST Invoice and Retail Invoice with automatic tax calculation (CGST/SGST/IGST)
- **Barcode Support**: USB barcode scanner - scan to add items to invoice
- **Ledger**: Party-wise ledger with date range and invoice type filters
- **Reports**: Item-wise sales, stock summary, GST summary, outstanding balances
- **PDF & Print**: A4 size invoice PDF generation
- **Excel Export**: Export ledger and reports to .xlsx
- **Backup & Restore**: Database backup and restore

## Tech Stack

- **Desktop**: Electron
- **Frontend**: HTML, CSS, Vanilla JavaScript
- **Backend**: Node.js
- **Database**: SQLite (better-sqlite3)
- **PDF**: PDFKit
- **Excel**: xlsx (SheetJS)

## Installation

```bash
# Install dependencies
npm install

# Start application
npm start
```

## Default Login

- **Username**: admin
- **Password**: admin123

Change the password after first login.

## Project Structure

```
IBMS/
├── package.json
├── src/
│   ├── main/
│   │   ├── main.js          # Electron main process
│   │   ├── preload.js       # Context bridge
│   │   └── ipc/             # IPC handlers
│   │       ├── auth.js
│   │       ├── company.js
│   │       ├── inventory.js
│   │       ├── parties.js
│   │       ├── billing.js
│   │       ├── ledger.js
│   │       ├── reports.js
│   │       └── backup.js
│   ├── database/
│   │   ├── schema.sql       # SQLite schema
│   │   └── init.js          # DB initialization
│   └── renderer/
│       ├── index.html
│       ├── css/styles.css
│       └── js/
│           ├── app.js
│           └── pages/       # Page modules
├── data/                    # Created at runtime - SQLite DB
└── README.md
```

## Database Location

- **Windows**: `%APPDATA%/ibms/ibms_data/ibms.db`
- **macOS**: `~/Library/Application Support/ibms/ibms_data/ibms.db`
- **Linux**: `~/.config/ibms/ibms_data/ibms.db`

## Barcode Scanner

USB barcode scanners typically act as keyboard input. Focus the barcode input field and scan - the scanner sends the code followed by Enter. The app will look up the item by barcode or item code and add it to the cart.

## GST Calculation

- **Same State** (company state = place of supply): CGST + SGST (half of GST rate each)
- **Different State**: IGST (full GST rate)

## License

MIT
