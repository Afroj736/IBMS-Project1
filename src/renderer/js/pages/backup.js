/**
 * Backup & Restore - Modern SaaS-style design
 */

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatTimeAgo(date) {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now - d;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? '' : 's'} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
  return d.toLocaleDateString();
}

function formatDateTime(date) {
  const d = new Date(date);
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

async function renderBackup() {
  const listResult = await window.ibms.backupList(window.currentUser?.companyId);
  const backups = listResult?.backups || [];
  const lastBackup = backups[0];

  return `
    <div class="backup-page">
      <div class="backup-header">
        <h1 class="backup-title">Backup & Restore</h1>
        <p class="backup-subtitle">Protect your data with secure backups and recovery.</p>
      </div>

      <div class="backup-grid">
        <div class="backup-col-left">
          <div class="backup-card">
            <h3 class="backup-card-title">Database Backup</h3>
            <p class="backup-card-desc">Create a full backup of your database. Your backup will be saved locally in your Documents folder.</p>
            <button type="button" class="backup-btn-primary" id="btn-backup">Create Backup</button>
            <div class="backup-meta">
              <span class="backup-meta-item">Last backup: ${lastBackup ? formatTimeAgo(lastBackup.date) : 'Never'}</span>
              <span class="backup-meta-item">Saved locally</span>
            </div>
          </div>

          <div class="backup-card backup-card-danger">
            <h3 class="backup-card-title">Restore Database</h3>
            <p class="backup-card-warning">This action cannot be undone. All current data will be replaced with the backup. The application will restart.</p>
            <button type="button" class="backup-btn-danger" id="btn-restore">Restore from Backup</button>
          </div>
        </div>

        <div class="backup-col-right">
          <div class="backup-card backup-card-status">
            <h3 class="backup-card-title">Backup Status</h3>
            <div class="backup-status-content">
              <div class="backup-status-icon ${lastBackup ? 'backup-status-ok' : 'backup-status-empty'}">
                ${lastBackup ? '✓' : '○'}
              </div>
              <div class="backup-status-details">
                <div class="backup-status-label">Last backup</div>
                <div class="backup-status-value">${lastBackup ? formatDateTime(lastBackup.date) : 'No backups yet'}</div>
                ${lastBackup ? `<div class="backup-status-size">${formatBytes(lastBackup.size)}</div>` : ''}
              </div>
            </div>
            <div class="backup-history">
              <div class="backup-history-title">Backup History</div>
              <ul class="backup-history-list" id="backup-history-list">
                ${backups.length ? backups.slice(0, 5).map(b => `
                  <li class="backup-history-item">
                    <span class="backup-history-time">${formatDateTime(b.date)}</span>
                    <span class="backup-history-size">${formatBytes(b.size)}</span>
                  </li>
                `).join('') : '<li class="backup-history-empty">No backups yet</li>'}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function initBackupEvents() {
  document.getElementById('btn-backup')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-backup');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Creating...';
    }
    const r = await window.ibms.backupDatabase(window.currentUser?.companyId);
    if (r.success) {
      window.showSnackbar('Backup created: ' + r.path, 'success');
      const page = document.getElementById('page-content');
      if (page && page.innerHTML.includes('backup-page')) {
        const content = await renderBackup();
        page.innerHTML = content;
        initBackupEvents();
      }
    } else {
      window.showSnackbar(r.error || 'Backup failed', 'error');
    }
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Create Backup';
    }
  });

  document.getElementById('btn-restore')?.addEventListener('click', async () => {
    const confirmed = await window.showDeleteConfirm({
      title: 'Restore Database',
      message: 'Restore will replace current data. Application will restart. Continue?',
      confirmLabel: 'Restore',
      cancelLabel: 'Cancel'
    });
    if (!confirmed) return;
    const filePath = await window.ibms.showOpenDialog();
    if (filePath) {
      const r = await window.ibms.restoreDatabase(filePath);
      if (r.success) window.showSnackbar('Restore initiated. Application will restart.', 'success');
    }
  });
}
