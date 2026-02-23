/**
 * Reset database - deletes the database file for a fresh start
 * Run: node reset-database.js
 * Then start the app - create your first account (choose Admin or Staff role)
 */

const path = require('path');
const fs = require('fs');

function getDbPath() {
  const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming');
  const dbPath = path.join(appData, 'ibms', 'ibms_data', 'ibms.db');
  return dbPath;
}

const dbPath = getDbPath();
if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log('Database deleted:', dbPath);
  console.log('Start the app - create your first account (choose Admin or Staff role)');
} else {
  console.log('Database not found at:', dbPath);
  console.log('The app will create a new database when you start it.');
}
