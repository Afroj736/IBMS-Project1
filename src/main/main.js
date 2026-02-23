/**
 * IBMS - Inventory & Billing Management System
 * Electron Main Process
 * Offline-first desktop application for Indian businesses
 */

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, ipcMain, session } = require('electron');

// Initialize database before any window
const { initDatabase, getDatabase, getDatabasePath } = require('../database/init');

let mainWindow = null;
let isAppClosing = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      sandbox: false  // Fix for input/click not working on Windows
    },
    show: false
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'allow' }));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('close', (e) => {
    if (isAppClosing) return;
    e.preventDefault();
    mainWindow.webContents.send('app:close-requested');
  });
}

app.whenReady().then(async () => {
  // Clear Electron cache on startup so JS/CSS changes are picked up
  await session.defaultSession.clearCache();
  await session.defaultSession.clearStorageData({ storages: ['cachestorage'] });

  // Initialize database on app ready (use Electron userData path)
  initDatabase(app.getPath('userData'));

  // Register resetPassword FIRST (before other auth handlers - fixes "No handler registered")
  const bcrypt = require('bcryptjs');
  ipcMain.handle('ibms:resetPassword', async (_event, username, newPassword) => {
    try {
      const db = getDatabase();
      const trimmedUsername = (username || '').trim().toLowerCase();
      if (!trimmedUsername) return { success: false, error: 'Username is required' };
      if (!newPassword || newPassword.length < 6) return { success: false, error: 'Password must be at least 6 characters' };
      let user = db.prepare('SELECT id, username FROM users WHERE (LOWER(TRIM(username)) = ? OR username = ? COLLATE NOCASE) AND is_active = 1').get(trimmedUsername, trimmedUsername);
      if (!user && (trimmedUsername === 'admin' || trimmedUsername === 'administrator')) {
        user = db.prepare('SELECT id, username FROM users WHERE role = ? AND is_active = 1 ORDER BY id LIMIT 1').get('ADMIN');
      }
      if (!user) {
        const anyUser = db.prepare('SELECT COUNT(*) as c FROM users WHERE is_active = 1').get();
        return { success: false, error: anyUser.c === 0 
          ? 'No account found. Create an account first from the Create Account screen.' 
          : 'User not found. Enter your exact username, or type "admin" for the admin account.' };
      }
      const hash = bcrypt.hashSync(newPassword, 10);
      db.prepare('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(hash, user.id);
      return { success: true, message: 'Password reset successfully. You can now login.' };
    } catch (e) {
      return { success: false, error: e.message || 'Reset failed' };
    }
  });

  // Close confirmation (renderer shows custom modal, then calls this)
  ipcMain.handle('app:confirmClose', async (_event, withBackup, companyId) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return { success: false };
    if (withBackup) {
      try {
        const cid = companyId || 1;
        const dbPath = getDatabasePath();
        const userPath = app.getPath('documents');
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const backupPath = path.join(userPath, `ibms_backup_c${cid}_${timestamp}.db`);
        fs.copyFileSync(dbPath, backupPath);
        return { success: true, path: backupPath };
      } catch (err) {
        win.webContents.send('app:backup-failed', err?.message || 'Could not create backup.');
        return { success: false };
      }
    }
    isAppClosing = true;
    win.destroy();
    return { success: true };
  });

  ipcMain.handle('app:closeNow', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      isAppClosing = true;
      win.destroy();
    }
  });

  // Register IPC handlers
  require('./ipc/auth')(ipcMain);
  require('./ipc/company')(ipcMain);
  require('./ipc/inventory')(ipcMain);
  require('./ipc/parties')(ipcMain);
  require('./ipc/billing')(ipcMain);
  require('./ipc/sales-documents')(ipcMain);
  require('./ipc/ledger')(ipcMain);
  require('./ipc/reports')(ipcMain);
  require('./ipc/complaints')(ipcMain);
  require('./ipc/handover')(ipcMain);
  require('./ipc/backup')(ipcMain);

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  const db = getDatabase();
  if (db) db.close();
  app.quit();
});
