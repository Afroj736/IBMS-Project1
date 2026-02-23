/**
 * Reset Admin Password - Run this if you forgot your admin password
 * Usage: node reset-admin-password.js [new_password]
 * Or: node reset-admin-password.js
 * (will prompt for new password)
 */

const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const readline = require('readline');

function getDbPath() {
  // Electron userData on Windows: %APPDATA%\ibms
  const paths = [
    path.join(process.env.APPDATA || '', 'ibms', 'ibms_data', 'ibms.db'),
    path.join(process.env.LOCALAPPDATA || '', 'ibms', 'ibms_data', 'ibms.db'),
    path.join(process.cwd(), 'ibms_data', 'ibms.db'),
    path.join(process.cwd(), 'data', 'ibms_data', 'ibms.db'),
  ];
  for (const p of paths) {
    if (p && fs.existsSync(p)) return p;
  }
  const defaultPath = path.join(process.env.APPDATA || process.cwd(), 'ibms', 'ibms_data', 'ibms.db');
  return defaultPath;
}

async function main() {
  const newPassword = process.argv[2];
  let pwd = newPassword;
  if (!pwd) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    pwd = await new Promise(resolve => rl.question('Enter new admin password (min 6 chars): ', resolve));
    rl.close();
  }
  if (!pwd || pwd.length < 6) {
    console.error('Password must be at least 6 characters');
    process.exit(1);
  }
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    console.error('Database not found at:', dbPath);
    console.error('Make sure you have run the app at least once.');
    process.exit(1);
  }
  const db = new Database(dbPath);
  const admin = db.prepare('SELECT id, username FROM users WHERE role = ? AND is_active = 1').get('ADMIN');
  if (!admin) {
    console.error('No admin user found. Create an account from the app first.');
    db.close();
    process.exit(1);
  }
  const hash = bcrypt.hashSync(pwd, 10);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(hash, admin.id);
  console.log('Password reset successfully for user:', admin.username);
  db.close();
}

main().catch(e => { console.error(e); process.exit(1); });
