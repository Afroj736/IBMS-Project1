-- ============================================
-- IBMS - Inventory & Billing Management System
-- SQLite Database Schema
-- Offline-first for Indian businesses
-- ============================================

-- Enable foreign keys
PRAGMA foreign_keys = ON;

-- ============================================
-- 1. COMPANY SETUP (created first - users reference it)
-- ============================================
CREATE TABLE IF NOT EXISTS company (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_code TEXT UNIQUE,
    name TEXT NOT NULL,
    address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    gstin TEXT,
    phone TEXT,
    email TEXT,
    financial_year TEXT,
    logo_path TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 2. USER AUTHENTICATION
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('ADMIN', 'BILLING_USER')),
    full_name TEXT,
    company_id INTEGER,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id)
);

-- Sessions for offline session management
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- ============================================
-- 3. INVENTORY MASTER (company-scoped)
-- ============================================
CREATE TABLE IF NOT EXISTS brands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id),
    UNIQUE(company_id, name)
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id),
    UNIQUE(company_id, name)
);

CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    item_code TEXT NOT NULL,
    barcode TEXT,
    name TEXT NOT NULL,
    brand_id INTEGER,
    category_id INTEGER,
    hsn_code TEXT DEFAULT '9983',
    gst_rate REAL DEFAULT 0,
    purchase_price REAL DEFAULT 0,
    selling_price REAL DEFAULT 0,
    unit TEXT DEFAULT 'pcs',
    opening_stock REAL DEFAULT 0,
    current_stock REAL DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (brand_id) REFERENCES brands(id),
    FOREIGN KEY (category_id) REFERENCES categories(id),
    UNIQUE(company_id, item_code)
);

-- ============================================
-- 4. PARTY MASTER (company-scoped)
-- ============================================
CREATE TABLE IF NOT EXISTS parties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    party_type TEXT NOT NULL CHECK(party_type IN ('Customer', 'Vendor')),
    gstin TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    phone TEXT,
    email TEXT,
    opening_balance REAL DEFAULT 0,
    balance_type TEXT DEFAULT 'Debit' CHECK(balance_type IN ('Debit', 'Credit')),
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id)
);

-- ============================================
-- 5. BILLING - Invoice Headers (company-scoped)
-- ============================================
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    invoice_no TEXT NOT NULL,
    invoice_type TEXT NOT NULL CHECK(invoice_type IN ('GST', 'Retail')),
    invoice_date DATE NOT NULL,
    party_id INTEGER NOT NULL,
    place_of_supply TEXT,
    buyer_gstin TEXT,
    subtotal REAL DEFAULT 0,
    cgst_amount REAL DEFAULT 0,
    sgst_amount REAL DEFAULT 0,
    igst_amount REAL DEFAULT 0,
    total_amount REAL DEFAULT 0,
    round_off REAL DEFAULT 0,
    amount_in_words TEXT,
    notes TEXT,
    received_amount REAL DEFAULT 0,
    balance_amount REAL DEFAULT 0,
    is_cancelled INTEGER DEFAULT 0,
    cancelled_by INTEGER,
    cancelled_at DATETIME,
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (party_id) REFERENCES parties(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (cancelled_by) REFERENCES users(id),
    UNIQUE(company_id, invoice_no)
);

-- Invoice line items
CREATE TABLE IF NOT EXISTS invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    quantity REAL NOT NULL,
    rate REAL NOT NULL,
    taxable_value REAL NOT NULL,
    gst_rate REAL DEFAULT 0,
    cgst_amount REAL DEFAULT 0,
    sgst_amount REAL DEFAULT 0,
    igst_amount REAL DEFAULT 0,
    total_amount REAL NOT NULL,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
);

-- ============================================
-- 6. LEDGER ENTRIES (company-scoped via party)
-- ============================================
CREATE TABLE IF NOT EXISTS ledger_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    party_id INTEGER NOT NULL,
    entry_type TEXT NOT NULL CHECK(entry_type IN ('Invoice', 'Payment', 'Receipt', 'Opening', 'Adjustment')),
    reference_id INTEGER,
    reference_no TEXT,
    entry_date DATE NOT NULL,
    debit_amount REAL DEFAULT 0,
    credit_amount REAL DEFAULT 0,
    balance REAL DEFAULT 0,
    balance_type TEXT DEFAULT 'Debit' CHECK(balance_type IN ('Debit', 'Credit')),
    narration TEXT,
    invoice_type TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (party_id) REFERENCES parties(id)
);

-- ============================================
-- 7. INVOICE NUMBER SEQUENCE (per company, Financial Year)
-- ============================================
CREATE TABLE IF NOT EXISTS invoice_sequences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    financial_year TEXT NOT NULL,
    invoice_type TEXT NOT NULL,
    last_number INTEGER DEFAULT 0,
    prefix TEXT DEFAULT 'INV',
    FOREIGN KEY (company_id) REFERENCES company(id),
    UNIQUE(company_id, financial_year, invoice_type)
);

-- ============================================
-- 7b. SALES DOCUMENTS (Quotations - unified with invoice-like structure)
-- ============================================
CREATE TABLE IF NOT EXISTS sales_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    document_number TEXT NOT NULL,
    document_type TEXT NOT NULL CHECK(document_type IN ('invoice', 'quotation')),
    party_id INTEGER NOT NULL,
    invoice_type TEXT NOT NULL CHECK(invoice_type IN ('GST', 'Retail')),
    document_date DATE NOT NULL,
    place_of_supply TEXT,
    buyer_gstin TEXT,
    subtotal REAL DEFAULT 0,
    cgst_amount REAL DEFAULT 0,
    sgst_amount REAL DEFAULT 0,
    igst_amount REAL DEFAULT 0,
    discount_amount REAL DEFAULT 0,
    total_amount REAL DEFAULT 0,
    round_off REAL DEFAULT 0,
    amount_in_words TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    validity_days INTEGER,
    valid_until DATE,
    converted_to_invoice_id INTEGER,
    converted_invoice_type TEXT,
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (party_id) REFERENCES parties(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (converted_to_invoice_id) REFERENCES invoices(id),
    UNIQUE(company_id, document_number)
);

CREATE TABLE IF NOT EXISTS sales_document_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sales_document_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    quantity REAL NOT NULL,
    rate REAL NOT NULL,
    taxable_value REAL NOT NULL,
    gst_rate REAL DEFAULT 0,
    cgst_amount REAL DEFAULT 0,
    sgst_amount REAL DEFAULT 0,
    igst_amount REAL DEFAULT 0,
    total_amount REAL NOT NULL,
    hsn_code TEXT,
    description TEXT,
    FOREIGN KEY (sales_document_id) REFERENCES sales_documents(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
);

CREATE TABLE IF NOT EXISTS quotation_sequences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    last_number INTEGER DEFAULT 0,
    FOREIGN KEY (company_id) REFERENCES company(id),
    UNIQUE(company_id)
);

CREATE INDEX IF NOT EXISTS idx_sales_documents_company ON sales_documents(company_id);
CREATE INDEX IF NOT EXISTS idx_sales_documents_type ON sales_documents(document_type);
CREATE INDEX IF NOT EXISTS idx_sales_documents_status ON sales_documents(status);
CREATE INDEX IF NOT EXISTS idx_sales_document_items_doc ON sales_document_items(sales_document_id);

-- ============================================
-- 8. COMPLAINTS (Service & Warranty - company-scoped)
-- ============================================
CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    complaint_id TEXT NOT NULL,
    complaint_date DATE NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT,
    invoice_id INTEGER,
    invoice_no TEXT,
    purchase_date DATE,
    product_category TEXT,
    product_name TEXT,
    brand TEXT,
    serial_number TEXT,
    warranty_status TEXT CHECK(warranty_status IN ('Under', 'Expired')),
    warranty_until DATE,
    issue_type TEXT,
    issue_description TEXT,
    company_ticket_id TEXT,
    status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'Pending', 'Sent to Company', 'Repairing', 'Ready', 'Delivered', 'Closed')),
    assigned_technician_id INTEGER,
    image_paths TEXT,
    days_in_service INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (invoice_id) REFERENCES invoices(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    UNIQUE(company_id, complaint_id)
);

CREATE INDEX IF NOT EXISTS idx_complaints_company ON complaints(company_id);
CREATE INDEX IF NOT EXISTS idx_complaints_date ON complaints(complaint_date);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);

-- ============================================
-- 9. COMPANY HANDOVER RECORDS (items sent to company for warranty)
-- ============================================
CREATE TABLE IF NOT EXISTS handover_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    handover_date DATE NOT NULL,
    consignee_name TEXT,
    consignee_phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(id)
);

CREATE TABLE IF NOT EXISTS handover_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    handover_id INTEGER NOT NULL,
    invoice_no TEXT,
    company_ticket_id TEXT,
    model_number TEXT,
    serial_number TEXT,
    FOREIGN KEY (handover_id) REFERENCES handover_records(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_handover_records_company ON handover_records(company_id);
CREATE INDEX IF NOT EXISTS idx_handover_records_date ON handover_records(handover_date);
CREATE INDEX IF NOT EXISTS idx_handover_items_handover ON handover_items(handover_id);

-- ============================================
-- INDEXES for performance
-- ============================================
CREATE INDEX IF NOT EXISTS idx_items_barcode ON items(barcode);
CREATE INDEX IF NOT EXISTS idx_items_item_code ON items(item_code);
CREATE INDEX IF NOT EXISTS idx_invoices_party ON invoices(party_id);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_type ON invoices(invoice_type);
CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger_entries(party_id);
CREATE INDEX IF NOT EXISTS idx_ledger_date ON ledger_entries(entry_date);
