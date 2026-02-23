/**
 * Database initialization module
 * Creates SQLite database and runs schema
 */

const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const DEFAULT_ADMIN_USERNAME = 'admin';
const DEFAULT_ADMIN_PASSWORD = 'admin123';

let db = null;
let _userDataPath = null;

/**
 * Get database path - stores in user data directory for Electron
 * @param {string} userDataPath - Electron app.getPath('userData') or fallback
 */
function getDbPath(userDataPath) {
  const basePath = userDataPath || process.env.ELECTRON_USER_DATA || path.join(process.cwd(), 'data');
  const dataDir = path.join(basePath, 'ibms_data');
  
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  
  return path.join(dataDir, 'ibms.db');
}

/**
 * Initialize database and run schema
 * @param {string} userDataPath - Electron app.getPath('userData') or fallback
 */
function initDatabase(userDataPath) {
  if (db) return db;
  _userDataPath = userDataPath;

  const dbPath = getDbPath(userDataPath);
  db = new Database(dbPath);
  
  // Enable WAL mode for better concurrent access
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Run schema
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schema);

  // Migrate old company (id=1) to new structure with AUTOINCREMENT (one-time)
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)`);
    const done = db.prepare('SELECT 1 FROM _migrations WHERE name = ?').get('company_autoincrement_v1');
    if (!done) {
      const info = db.prepare("PRAGMA table_info(company)").all();
      const hasCheckId = info.some(c => c.name === 'id');
      const companyRow = db.prepare('SELECT * FROM company WHERE id = 1').get();
      if (companyRow) {
        db.pragma('foreign_keys = OFF');
        db.exec(`CREATE TABLE company_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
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
        )`);
        db.prepare(`INSERT INTO company_new (id, name, address, city, state, pincode, gstin, phone, email, financial_year, logo_path)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          companyRow.id, companyRow.name || '', companyRow.address || '', companyRow.city || '',
          companyRow.state || '', companyRow.pincode || '', companyRow.gstin || '',
          companyRow.phone || '', companyRow.email || '', companyRow.financial_year || getCurrentFinancialYear(),
          companyRow.logo_path || ''
        );
        db.exec('DROP TABLE company');
        db.exec('ALTER TABLE company_new RENAME TO company');
        db.pragma('foreign_keys = ON');
      }
      try {
        db.prepare('ALTER TABLE users ADD COLUMN company_id INTEGER REFERENCES company(id)').run();
        db.prepare('UPDATE users SET company_id = 1 WHERE company_id IS NULL').run();
      } catch (_) { /* column may exist */ }
      db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)').run('company_autoincrement_v1');
    }
  } catch (_) { /* ignore */ }

  // Add company_code (alphanumeric unique ID) to company - migration + backfill
  try {
    const cols = db.prepare("PRAGMA table_info(company)").all();
    if (!cols.some(c => c.name === 'company_code')) {
      db.prepare('ALTER TABLE company ADD COLUMN company_code TEXT').run();
    }
    const crypto = require('crypto');
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const generateCode = () => {
      let code = 'CMP-';
      const bytes = crypto.randomBytes(8);
      for (let i = 0; i < 8; i++) code += chars[bytes[i] % 36];
      return code;
    };
    const companiesWithoutCode = db.prepare('SELECT id FROM company WHERE company_code IS NULL OR company_code = ?').all('');
    for (const c of companiesWithoutCode) {
      let code = generateCode();
      while (db.prepare('SELECT id FROM company WHERE company_code = ?').get(code)) {
        code = generateCode();
      }
      db.prepare('UPDATE company SET company_code = ? WHERE id = ?').run(code, c.id);
    }
    try { db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_company_code ON company(company_code)').run(); } catch (_) {}
  } catch (_) { /* ignore */ }

  // Add account details and QR code columns to company
  try {
    const cols = db.prepare("PRAGMA table_info(company)").all();
    const add = (name) => { if (!cols.some(c => c.name === name)) db.prepare(`ALTER TABLE company ADD COLUMN ${name} TEXT`).run(); };
    add('bank_name');
    add('account_holder');
    add('account_no');
    add('ifsc');
    add('qr_path');
  } catch (_) { /* ignore */ }

  // Do NOT insert default company - company is created during registration

  // Ensure handover tables exist (for databases created before handover feature)
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS handover_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      handover_date DATE NOT NULL,
      consignee_name TEXT,
      consignee_phone TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (company_id) REFERENCES company(id)
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS handover_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      handover_id INTEGER NOT NULL,
      invoice_no TEXT,
      company_ticket_id TEXT,
      model_number TEXT,
      serial_number TEXT,
      FOREIGN KEY (handover_id) REFERENCES handover_records(id) ON DELETE CASCADE
    )`);
    db.prepare('CREATE INDEX IF NOT EXISTS idx_handover_records_company ON handover_records(company_id)').run();
    db.prepare('CREATE INDEX IF NOT EXISTS idx_handover_records_date ON handover_records(handover_date)').run();
    db.prepare('CREATE INDEX IF NOT EXISTS idx_handover_items_handover ON handover_items(handover_id)').run();
  } catch (_) { /* ignore */ }

  // Clean up orphaned soft-deleted brands/categories (from old soft-delete era)
  try {
    db.prepare('UPDATE items SET brand_id = NULL WHERE brand_id IN (SELECT id FROM brands WHERE is_active = 0)').run();
    db.prepare('DELETE FROM brands WHERE is_active = 0').run();
    db.prepare('UPDATE items SET category_id = NULL WHERE category_id IN (SELECT id FROM categories WHERE is_active = 0)').run();
    db.prepare('DELETE FROM categories WHERE is_active = 0').run();
  } catch (_) { /* ignore if columns don't exist */ }

  // Sales documents (quotations) - create tables if missing (e.g. old schema)
  try {
    const hasSalesDocs = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sales_documents'").get();
    if (!hasSalesDocs) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS sales_documents (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          company_id INTEGER NOT NULL,
          document_number TEXT NOT NULL,
          document_type TEXT NOT NULL,
          party_id INTEGER NOT NULL,
          invoice_type TEXT NOT NULL,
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
      `);
    }
  } catch (_) { /* ignore */ }

  // Add converted_invoice_type to sales_documents (for status display: GST vs Retail)
  try {
    const sdCols = db.prepare("PRAGMA table_info(sales_documents)").all();
    if (sdCols.some(c => c.name === 'converted_invoice_type')) { /* already there */ } else {
      db.prepare('ALTER TABLE sales_documents ADD COLUMN converted_invoice_type TEXT').run();
    }
  } catch (_) { /* ignore */ }

  // Add hsn_code to invoice_items for custom HSN per line (one-time migration)
  try {
    const cols = db.prepare("PRAGMA table_info(invoice_items)").all();
    const hasHsn = cols.some(c => c.name === 'hsn_code');
    if (!hasHsn) {
      db.exec('ALTER TABLE invoice_items ADD COLUMN hsn_code TEXT');
    }
  } catch (_) { /* ignore */ }

  // Add description to invoice_items for serial no, notes, etc. (one-time migration)
  try {
    const cols = db.prepare("PRAGMA table_info(invoice_items)").all();
    if (!cols.some(c => c.name === 'description')) {
      db.exec('ALTER TABLE invoice_items ADD COLUMN description TEXT');
    }
  } catch (_) { /* ignore */ }

  // Add received_amount and balance_amount to invoices for payment info
  try {
    const invCols = db.prepare("PRAGMA table_info(invoices)").all();
    if (!invCols.some(c => c.name === 'received_amount')) {
      db.exec('ALTER TABLE invoices ADD COLUMN received_amount REAL DEFAULT 0');
    }
    if (!invCols.some(c => c.name === 'balance_amount')) {
      db.exec('ALTER TABLE invoices ADD COLUMN balance_amount REAL DEFAULT 0');
    }
  } catch (_) { /* ignore */ }

  // Add user_code (Staff ID / Admin ID), phone, email, profile_picture to users
  try {
    const uCols = db.prepare("PRAGMA table_info(users)").all();
    const addCol = (name, def) => {
      if (!uCols.some(c => c.name === name)) {
        db.prepare(`ALTER TABLE users ADD COLUMN ${name} TEXT`).run();
      }
    };
    addCol('user_code', null);
    addCol('phone', null);
    addCol('email', null);
    addCol('profile_picture', null);
    const crypto = require('crypto');
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const genCode = (prefix) => {
      let code = prefix + '-';
      const bytes = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) code += chars[bytes[i] % 36];
      return code;
    };
    const withoutCode = db.prepare('SELECT id, role FROM users WHERE user_code IS NULL OR user_code = ?').all('');
    for (const u of withoutCode) {
      const prefix = (u.role || '').toUpperCase() === 'ADMIN' ? 'ADM' : 'STAFF';
      let code = genCode(prefix);
      while (db.prepare('SELECT id FROM users WHERE user_code = ?').get(code)) code = genCode(prefix);
      db.prepare('UPDATE users SET user_code = ? WHERE id = ?').run(code, u.id);
    }
  } catch (_) { /* ignore */ }

  // Revert 4 roles to 2: convert MANAGER/STAFF/OTHER -> BILLING_USER (one-time, if migration was run)
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)`);
    const done4Roles = db.prepare('SELECT 1 FROM _migrations WHERE name = ?').get('users_4_roles_v1');
    if (done4Roles) {
      const hasCompanyId = db.prepare("PRAGMA table_info(users)").all().some(c => c.name === 'company_id');
      db.pragma('foreign_keys = OFF');
      db.exec(`CREATE TABLE users_new (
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
      )`);
      if (hasCompanyId) {
        db.prepare(`INSERT INTO users_new (id, username, password_hash, role, full_name, company_id, is_active, created_at, updated_at)
          SELECT id, username, password_hash,
            CASE WHEN role = 'ADMIN' THEN 'ADMIN' ELSE 'BILLING_USER' END,
            full_name, company_id, is_active, created_at, updated_at FROM users`).run();
      } else {
        db.prepare(`INSERT INTO users_new (id, username, password_hash, role, full_name, company_id, is_active, created_at, updated_at)
          SELECT id, username, password_hash,
            CASE WHEN role = 'ADMIN' THEN 'ADMIN' ELSE 'BILLING_USER' END,
            full_name, 1, is_active, created_at, updated_at FROM users`).run();
      }
      db.exec('DROP TABLE users');
      db.exec('ALTER TABLE users_new RENAME TO users');
      db.pragma('foreign_keys = ON');
      db.prepare('DELETE FROM _migrations WHERE name = ?').run('users_4_roles_v1');
    }
  } catch (_) { /* ignore */ }

  // Add company_id to all data tables - multi-tenant data isolation (one-time)
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)`);
    const done = db.prepare('SELECT 1 FROM _migrations WHERE name = ?').get('company_scoped_data_v1');
    if (!done) {
      const defaultCompanyId = db.prepare('SELECT id FROM company ORDER BY id LIMIT 1').get()?.id || 1;
      db.pragma('foreign_keys = OFF');

      // brands - recreate to replace UNIQUE(name) with UNIQUE(company_id, name)
      const bCols = db.prepare("PRAGMA table_info(brands)").all();
      if (!bCols.some(c => c.name === 'company_id')) {
        db.exec(`CREATE TABLE brands_new (id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER NOT NULL, name TEXT NOT NULL, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (company_id) REFERENCES company(id), UNIQUE(company_id, name))`);
        db.prepare('INSERT INTO brands_new (id, company_id, name, is_active, created_at) SELECT id, ?, name, is_active, created_at FROM brands').run(defaultCompanyId);
        db.exec('DROP TABLE brands');
        db.exec('ALTER TABLE brands_new RENAME TO brands');
      }

      // categories
      const cCols = db.prepare("PRAGMA table_info(categories)").all();
      if (!cCols.some(c => c.name === 'company_id')) {
        db.exec(`CREATE TABLE categories_new (id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER NOT NULL, name TEXT NOT NULL, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (company_id) REFERENCES company(id), UNIQUE(company_id, name))`);
        db.prepare('INSERT INTO categories_new (id, company_id, name, is_active, created_at) SELECT id, ?, name, is_active, created_at FROM categories').run(defaultCompanyId);
        db.exec('DROP TABLE categories');
        db.exec('ALTER TABLE categories_new RENAME TO categories');
      }

      // items - recreate to replace UNIQUE(item_code) with UNIQUE(company_id, item_code)
      const iCols = db.prepare("PRAGMA table_info(items)").all();
      if (!iCols.some(c => c.name === 'company_id')) {
        const itemCols = db.prepare("PRAGMA table_info(items)").all().map(c => c.name);
        const hasHsn = itemCols.includes('hsn_code');
        db.exec(`CREATE TABLE items_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER NOT NULL, item_code TEXT NOT NULL, barcode TEXT, name TEXT NOT NULL,
          brand_id INTEGER, category_id INTEGER, hsn_code TEXT DEFAULT '9983', gst_rate REAL DEFAULT 0, purchase_price REAL DEFAULT 0,
          selling_price REAL DEFAULT 0, unit TEXT DEFAULT 'pcs', opening_stock REAL DEFAULT 0, current_stock REAL DEFAULT 0,
          is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (company_id) REFERENCES company(id), FOREIGN KEY (brand_id) REFERENCES brands(id), FOREIGN KEY (category_id) REFERENCES categories(id), UNIQUE(company_id, item_code))`);
        db.prepare(`INSERT INTO items_new (id, company_id, item_code, barcode, name, brand_id, category_id, hsn_code, gst_rate, purchase_price, selling_price, unit, opening_stock, current_stock, is_active, created_at, updated_at)
          SELECT id, ?, item_code, barcode, name, brand_id, category_id, ${hasHsn ? 'hsn_code' : "'9983'"}, gst_rate, purchase_price, selling_price, unit, opening_stock, current_stock, is_active, created_at, updated_at FROM items`).run(defaultCompanyId);
        db.exec('DROP TABLE items');
        db.exec('ALTER TABLE items_new RENAME TO items');
      }

      // parties
      const pCols = db.prepare("PRAGMA table_info(parties)").all();
      if (!pCols.some(c => c.name === 'company_id')) {
        db.prepare('ALTER TABLE parties ADD COLUMN company_id INTEGER').run();
        db.prepare('UPDATE parties SET company_id = ? WHERE company_id IS NULL').run(defaultCompanyId);
      }

      // invoices - recreate to replace UNIQUE(invoice_no) with UNIQUE(company_id, invoice_no)
      const invCols = db.prepare("PRAGMA table_info(invoices)").all();
      if (!invCols.some(c => c.name === 'company_id')) {
        db.exec(`CREATE TABLE invoices_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER NOT NULL, invoice_no TEXT NOT NULL, invoice_type TEXT NOT NULL,
          invoice_date DATE NOT NULL, party_id INTEGER NOT NULL, place_of_supply TEXT, buyer_gstin TEXT, subtotal REAL DEFAULT 0,
          cgst_amount REAL DEFAULT 0, sgst_amount REAL DEFAULT 0, igst_amount REAL DEFAULT 0, total_amount REAL DEFAULT 0,
          round_off REAL DEFAULT 0, amount_in_words TEXT, notes TEXT, received_amount REAL DEFAULT 0, balance_amount REAL DEFAULT 0,
          is_cancelled INTEGER DEFAULT 0, cancelled_by INTEGER, cancelled_at DATETIME, created_by INTEGER, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (company_id) REFERENCES company(id), FOREIGN KEY (party_id) REFERENCES parties(id),
          FOREIGN KEY (created_by) REFERENCES users(id), FOREIGN KEY (cancelled_by) REFERENCES users(id),
          UNIQUE(company_id, invoice_no))`);
        const hasReceived = invCols.some(c => c.name === 'received_amount');
        const hasBalance = invCols.some(c => c.name === 'balance_amount');
        const invColList = 'id, company_id, invoice_no, invoice_type, invoice_date, party_id, place_of_supply, buyer_gstin, subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, round_off, amount_in_words, notes, received_amount, balance_amount, is_cancelled, cancelled_by, cancelled_at, created_by, created_at';
        const selColList = (hasReceived && hasBalance)
          ? 'id, ?, invoice_no, invoice_type, invoice_date, party_id, place_of_supply, buyer_gstin, subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, round_off, amount_in_words, notes, received_amount, balance_amount, is_cancelled, cancelled_by, cancelled_at, created_by, created_at'
          : 'id, ?, invoice_no, invoice_type, invoice_date, party_id, place_of_supply, buyer_gstin, subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, round_off, amount_in_words, notes, 0, 0, is_cancelled, cancelled_by, cancelled_at, created_by, created_at';
        db.prepare(`INSERT INTO invoices_new (${invColList}) SELECT ${selColList} FROM invoices`).run(defaultCompanyId);
        db.exec('DROP TABLE invoices');
        db.exec('ALTER TABLE invoices_new RENAME TO invoices');
      }

      // ledger_entries
      const lCols = db.prepare("PRAGMA table_info(ledger_entries)").all();
      if (!lCols.some(c => c.name === 'company_id')) {
        db.prepare('ALTER TABLE ledger_entries ADD COLUMN company_id INTEGER').run();
        db.prepare(`UPDATE ledger_entries SET company_id = (SELECT company_id FROM parties WHERE parties.id = ledger_entries.party_id) WHERE company_id IS NULL`).run();
        db.prepare('UPDATE ledger_entries SET company_id = ? WHERE company_id IS NULL').run(defaultCompanyId);
      }

      // invoice_sequences - recreate to replace UNIQUE(fy, type) with UNIQUE(company_id, fy, type)
      const seqCols = db.prepare("PRAGMA table_info(invoice_sequences)").all();
      if (!seqCols.some(c => c.name === 'company_id')) {
        db.exec(`CREATE TABLE invoice_sequences_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER NOT NULL, financial_year TEXT NOT NULL,
          invoice_type TEXT NOT NULL, last_number INTEGER DEFAULT 0, prefix TEXT DEFAULT 'INV',
          FOREIGN KEY (company_id) REFERENCES company(id), UNIQUE(company_id, financial_year, invoice_type))`);
        db.prepare('INSERT INTO invoice_sequences_new (id, company_id, financial_year, invoice_type, last_number, prefix) SELECT id, ?, financial_year, invoice_type, last_number, prefix FROM invoice_sequences').run(defaultCompanyId);
        db.exec('DROP TABLE invoice_sequences');
        db.exec('ALTER TABLE invoice_sequences_new RENAME TO invoice_sequences');
      }

      db.pragma('foreign_keys = ON');
      db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)').run('company_scoped_data_v1');
    }
  } catch (_) { /* ignore */ }

  // Complaints: add 'Open' status (recreate table with new CHECK for existing DBs)
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)`);
    const done = db.prepare('SELECT 1 FROM _migrations WHERE name = ?').get('complaints_open_status_v1');
    if (!done) {
      const hasComplaints = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='complaints'").get();
      if (hasComplaints) {
        db.pragma('foreign_keys = OFF');
        db.exec(`CREATE TABLE complaints_new (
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
        )`);
        db.prepare(`INSERT INTO complaints_new SELECT id, company_id, complaint_id, complaint_date, customer_name, customer_phone,
          invoice_id, invoice_no, purchase_date, product_category, product_name, brand, serial_number, warranty_status, warranty_until,
          issue_type, issue_description, company_ticket_id,
          CASE WHEN status = 'Pending' THEN 'Open' ELSE status END,
          assigned_technician_id, image_paths, days_in_service, created_at, updated_at, created_by FROM complaints`).run();
        db.exec('DROP TABLE complaints');
        db.exec('ALTER TABLE complaints_new RENAME TO complaints');
        db.exec('CREATE INDEX IF NOT EXISTS idx_complaints_company ON complaints(company_id)');
        db.exec('CREATE INDEX IF NOT EXISTS idx_complaints_date ON complaints(complaint_date)');
        db.exec('CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status)');
        db.pragma('foreign_keys = ON');
        db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)').run('complaints_open_status_v1');
      }
    }
  } catch (_) { /* ignore */ }

  // Reset invoice sequences to start from G01/R01 (one-time migration from old format)
  try {
    const done = db.prepare('SELECT 1 FROM _migrations WHERE name = ?').get('invoice_seq_reset_v1');
    if (!done) {
      const fy = getCurrentFinancialYear();
      db.prepare('UPDATE invoice_sequences SET last_number = 0 WHERE financial_year = ? AND invoice_type IN (?, ?)')
        .run(fy, 'GST', 'Retail');
      try {
        db.prepare('INSERT INTO invoice_sequences (financial_year, invoice_type, last_number) VALUES (?, ?, 0)').run(fy, 'GST');
      } catch (_) { /* row may exist */ }
      try {
        db.prepare('INSERT INTO invoice_sequences (financial_year, invoice_type, last_number) VALUES (?, ?, 0)').run(fy, 'Retail');
      } catch (_) { /* row may exist */ }
      db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)').run('invoice_seq_reset_v1');
    }
  } catch (_) { /* ignore */ }

  return db;
}

/**
 * Get current Indian financial year (April - March)
 */
function getCurrentFinancialYear() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  if (month >= 3) {
    return `${year}-${String(year + 1).slice(-2)}`;
  }
  return `${year - 1}-${String(year).slice(-2)}`;
}

/**
 * Get database instance
 */
function getDatabase() {
  if (!db) {
    initDatabase(_userDataPath);
  }
  return db;
}

/**
 * Get database path for backup
 */
function getDatabasePath() {
  return getDbPath(_userDataPath);
}

/**
 * Close database connection (for restore - releases file lock)
 */
function closeDatabase() {
  if (db) {
    try {
      db.close();
    } catch (_) { /* ignore */ }
    db = null;
  }
}

/**
 * Ensure admin user exists - create if missing
 */
function ensureAdminUser(database) {
  const d = database || db;
  if (!d) return;
  try {
    const adminUser = d.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(DEFAULT_ADMIN_USERNAME);
    if (!adminUser) {
      const hash = bcrypt.hashSync(DEFAULT_ADMIN_PASSWORD, 10);
      d.prepare('INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, ?, ?)')
        .run(DEFAULT_ADMIN_USERNAME, hash, 'ADMIN', 'Administrator');
    }
  } catch (e) {
    console.error('ensureAdminUser error:', e);
  }
}

module.exports = {
  initDatabase,
  getDatabase,
  getDatabasePath,
  closeDatabase,
  getCurrentFinancialYear,
  ensureAdminUser
};
