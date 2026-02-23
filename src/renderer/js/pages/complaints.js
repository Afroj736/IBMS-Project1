/**
 * Complaints - Service & Warranty tracking for electronics retailers
 * Modern SaaS-style dashboard
 */

const COMPLAINT_STATUSES = ['Open', 'Sent to Company', 'Repairing', 'Ready', 'Delivered', 'Closed'];
const PRODUCT_CATEGORIES = ['Inverter', 'Battery', 'UPS', 'Solar Panel', 'Stabilizer', 'Other Electronics'];
const ISSUE_TYPES = ['Not Powering On', 'Battery Not Charging', 'Backup Issue', 'Noise / Beeping', 'Overheating', 'Physical Damage', 'Installation Issue', 'Other'];

function escapeHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getStatusClass(status) {
  const m = { Open: 'complaint-status-open', Pending: 'complaint-status-pending', 'Sent to Company': 'complaint-status-sent', Repairing: 'complaint-status-repairing', Ready: 'complaint-status-ready', Delivered: 'complaint-status-delivered', Closed: 'complaint-status-closed' };
  return m[status] || 'complaint-status-open';
}

function formatDate(d) {
  if (!d) return '—';
  const x = new Date(d + 'T12:00:00');
  return x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

async function renderComplaints() {
  const cid = window.currentUser?.companyId;
  if (!cid) return '<p class="error">Please log in.</p>';
  const [complaints, summary, handoverCount, invoices, parties, users, inventoryBrands] = await Promise.all([
    window.ibms.getComplaints({ companyId: cid }),
    window.ibms.getComplaintsSummary(cid),
    window.ibms.getHandoverCount(cid),
    window.ibms.getInvoices({ companyId: cid }),
    window.ibms.getParties('Customer', cid),
    window.ibms.getUsers ? window.ibms.getUsers(cid) : [],
    window.ibms.getBrands(cid)
  ]);
  const summaryWithHandover = { ...summary, handoverCount: handoverCount ?? 0 };
  const today = new Date().toISOString().split('T')[0];
  const firstDay = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
  const brands = (inventoryBrands || []).map(b => b.name).filter(Boolean);

  return `
    <div class="complaints-page">
      <div class="complaints-header">
        <h1 class="complaints-title">Service & Warranty Complaints</h1>
        <div style="display:flex;gap:0.5rem;align-items:center;">
          <button type="button" class="complaints-btn-primary" id="btn-company-handover">Company Handover</button>
          <button type="button" class="complaints-btn-primary" id="btn-register-complaint">+ Register Complaint</button>
        </div>
      </div>

      <div class="complaints-summary-cards">
        <div class="complaints-summary-card complaints-card-active">
          <span class="complaints-card-icon">📋</span>
          <div>
            <span class="complaints-card-count" id="complaint-count-active">${summaryWithHandover?.active ?? 0}</span>
            <span class="complaints-card-label">Active Complaints</span>
          </div>
        </div>
        <div class="complaints-summary-card complaints-card-sent">
          <span class="complaints-card-icon">📤</span>
          <div>
            <span class="complaints-card-count" id="complaint-count-sent">${summaryWithHandover?.sentToCompany ?? 0}</span>
            <span class="complaints-card-label">Sent to Company</span>
          </div>
        </div>
        <div class="complaints-summary-card complaints-card-repair">
          <span class="complaints-card-icon">🔧</span>
          <div>
            <span class="complaints-card-count" id="complaint-count-repair">${summaryWithHandover?.underRepair ?? 0}</span>
            <span class="complaints-card-label">Under Repair</span>
          </div>
        </div>
        <div class="complaints-summary-card complaints-card-handover" id="complaint-card-handover" data-list-type="handover" role="button" tabindex="0">
          <span class="complaints-card-icon">📦</span>
          <div>
            <span class="complaints-card-count" id="complaint-count-handover">${summaryWithHandover?.handoverCount ?? 0}</span>
            <span class="complaints-card-label">Company Handover Lists</span>
          </div>
        </div>
        <div class="complaints-summary-card complaints-card-closed">
          <span class="complaints-card-icon">✅</span>
          <div>
            <span class="complaints-card-count" id="complaint-count-closed">${summaryWithHandover?.closed ?? 0}</span>
            <span class="complaints-card-label">Closed Cases</span>
          </div>
        </div>
      </div>

      <div class="complaints-filter-card">
        <div class="complaints-search-wrap complaints-filter-for-complaints">
          <span class="complaints-search-icon">🔍</span>
          <input type="text" id="complaints-search" class="complaints-search-input" placeholder="Search by Invoice No, Serial Number, Customer Name, or Phone">
        </div>
        <select id="complaints-list-type" class="complaints-filter-select">
          <option value="complaints">Register Complaint List</option>
          <option value="handover">Company Handover List</option>
        </select>
        <select id="complaints-filter-brand" class="complaints-filter-select complaints-filter-for-complaints">
          <option value="">All Brands</option>
          ${brands.map(b => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join('')}
        </select>
        <input type="date" id="complaints-from" class="complaints-filter-date complaints-filter-for-complaints" value="${firstDay}">
        <input type="date" id="complaints-to" class="complaints-filter-date complaints-filter-for-complaints" value="${today}">
        <button type="button" class="complaints-btn-filter" id="btn-complaints-load">Apply</button>
      </div>

      <div id="complaints-list-container" class="complaints-table-card">
        <table class="complaints-table" id="complaints-table">
          <thead>
            <tr>
              <th>Complaint ID</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Product</th>
              <th>Serial No</th>
              <th>Warranty</th>
              <th>Company Ticket</th>
              <th>Status</th>
              <th>Days</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="complaints-tbody">
            ${complaints.length === 0
              ? '<tr><td colspan="10" class="complaints-empty-cell">No complaints yet. Click "+ Register Complaint" to add one.</td></tr>'
              : complaints.map(c => `
              <tr class="complaints-row" data-id="${c.id}">
                <td><strong>${escapeHtml(c.complaint_id || '—')}</strong></td>
                <td>${formatDate(c.complaint_date)}</td>
                <td><span title="${escapeHtml(c.customer_phone || '')}">${escapeHtml((c.customer_name || '').slice(0, 25))}${(c.customer_name || '').length > 25 ? '…' : ''}</span></td>
                <td>${escapeHtml((c.product_name || c.brand || '—').slice(0, 30))}${(c.product_name || c.brand || '').length > 30 ? '…' : ''}</td>
                <td>${escapeHtml(c.serial_number || '—')}</td>
                <td><span class="complaints-badge complaints-warranty-${(c.warranty_status || 'Under').toLowerCase()}">${c.warranty_status === 'Expired' ? 'Expired' : 'Under'}</span></td>
                <td>${escapeHtml(c.company_ticket_id || '—')}</td>
                <td><span class="complaints-badge ${getStatusClass(c.status)}">${escapeHtml(c.status || 'Open')}</span></td>
                <td>${c.days_in_service ?? 0}</td>
                <td>
                  <div class="complaints-actions">
                    <button type="button" class="complaints-action-btn" data-id="${c.id}" data-action="view" title="View">👁</button>
                    <button type="button" class="complaints-action-btn" data-id="${c.id}" data-action="edit" title="Edit">✎</button>
                    <button type="button" class="complaints-action-btn" data-id="${c.id}" data-action="status" title="Update Status">↻</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div id="complaints-handover-list-container" class="complaints-table-card hidden">
        <table class="complaints-table" id="handover-table">
          <thead>
            <tr>
              <th style="width:50px">Sr. No</th>
              <th>Handover Date</th>
              <th>Consignee</th>
              <th>Products Sent</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="handover-tbody">
          </tbody>
        </table>
      </div>

    <div id="handover-view-modal" class="modal hidden">
      <div class="modal-backdrop" id="handover-view-backdrop"></div>
      <div class="modal-content" style="max-width:700px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="margin:0;">Handover Details – Products Sent to Company</h3>
          <button type="button" class="btn-modal-close" id="handover-view-close">×</button>
        </div>
        <div id="handover-view-body"></div>
      </div>
    </div>
    </div>

    <div id="complaints-drawer" class="complaints-drawer">
      <div class="complaints-drawer-backdrop" id="complaints-drawer-backdrop"></div>
      <div class="complaints-drawer-panel">
        <div class="complaints-drawer-header">
          <h2 id="complaints-drawer-title">Register New Complaint</h2>
          <button type="button" class="complaints-drawer-close" id="complaints-drawer-close">×</button>
        </div>
        <form id="complaint-form" class="complaints-drawer-form">
          <input type="hidden" id="complaint-id">
          <input type="hidden" id="complaint-invoice-id">
          <div class="complaints-form-section">
            <h3 class="complaints-section-title">Customer Details</h3>
            <div class="complaints-form-grid">
              <div class="complaints-form-group">
                <label>Customer Name</label>
                <input type="text" id="complaint-customer-name" class="complaints-input" placeholder="Start typing..." list="complaint-customers-list" required>
                <datalist id="complaint-customers-list"></datalist>
              </div>
              <div class="complaints-form-group">
                <label>Phone Number</label>
                <input type="text" id="complaint-customer-phone" class="complaints-input" placeholder="Phone">
              </div>
              <div class="complaints-form-group complaints-invoice-wrap">
                <label>Invoice Number</label>
                <div class="complaints-invoice-input-wrap">
                  <input type="text" id="complaint-invoice-no" class="complaints-input" placeholder="Type to search or enter manually" autocomplete="off">
                  <div id="complaint-invoice-dropdown" class="complaints-invoice-dropdown hidden"></div>
                </div>
                <span class="complaints-helper">Start typing to search invoices (exact or partial match), or enter manually.</span>
              </div>
              <div class="complaints-form-group">
                <label>Purchase Date</label>
                <input type="date" id="complaint-purchase-date" class="complaints-input">
              </div>
            </div>
          </div>
          <div class="complaints-form-section">
            <h3 class="complaints-section-title">Product Information</h3>
            <div class="complaints-form-grid">
              <div class="complaints-form-group">
                <label>Product Category</label>
                <select id="complaint-product-category" class="complaints-select">
                  <option value="">Select</option>
                  ${PRODUCT_CATEGORIES.map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('')}
                </select>
              </div>
              <div class="complaints-form-group">
                <label>Product Name / Model</label>
                <input type="text" id="complaint-product-name" class="complaints-input" placeholder="e.g. Luminous Inverter 5.5kVA">
              </div>
              <div class="complaints-form-group">
                <label>Brand / Company</label>
                <select id="complaint-brand" class="complaints-select">
                  <option value="">Select Brand</option>
                  ${brands.map(b => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join('')}
                </select>
                <span class="complaints-helper">Brands from Inventory. Add new brands in Inventory first.</span>
              </div>
              <div class="complaints-form-group">
                <label>Serial Number <span class="complaints-optional">(Optional)</span></label>
                <input type="text" id="complaint-serial" class="complaints-input" placeholder="Serial no if available">
              </div>
              <div class="complaints-form-group">
                <label>Warranty Status</label>
                <select id="complaint-warranty-status" class="complaints-select">
                  <option value="">—</option>
                  <option value="Under">Under Warranty</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>
              <div class="complaints-form-group">
                <label>Warranty Until <span class="complaints-optional">(Optional)</span></label>
                <input type="date" id="complaint-warranty-until" class="complaints-input">
              </div>
            </div>
            <div id="complaint-warranty-indicator" class="complaints-warranty-indicator hidden"></div>
          </div>
          <div class="complaints-form-section">
            <h3 class="complaints-section-title">Complaint Details</h3>
            <div class="complaints-form-grid">
              <div class="complaints-form-group complaints-form-full">
                <label>Issue Type</label>
                <select id="complaint-issue-type" class="complaints-select">
                  <option value="">Select</option>
                  ${ISSUE_TYPES.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
                </select>
              </div>
              <div class="complaints-form-group complaints-form-full">
                <label>Issue Description <span class="complaints-required">*</span></label>
                <textarea id="complaint-issue-desc" class="complaints-textarea" rows="5" placeholder="Describe the problem in detail — what happened, when it started, any warning lights, sounds, or behavior." required></textarea>
              </div>
              <div class="complaints-form-group complaints-form-full">
                <label>Company Ticket ID <span class="complaints-optional">(Optional)</span></label>
                <input type="text" id="complaint-company-ticket" class="complaints-input" placeholder="Ticket number from manufacturer">
                <span class="complaints-helper">Enter the ticket number provided by the manufacturer after registering the complaint.</span>
              </div>
              <div class="complaints-form-group">
                <label>Status</label>
                <select id="complaint-status" class="complaints-select">
                  ${COMPLAINT_STATUSES.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
                </select>
              </div>
              <div class="complaints-form-group">
                <label>Assign Technician</label>
                <select id="complaint-technician" class="complaints-select">
                  <option value="">—</option>
                  ${(users || []).map(u => `<option value="${u.id}">${escapeHtml(u.full_name || u.username || '')}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>
          <div class="complaints-form-actions">
            <button type="button" class="complaints-btn-secondary" id="complaint-btn-cancel">Cancel</button>
            <button type="submit" class="complaints-btn-primary">Submit Complaint</button>
          </div>
        </form>
      </div>
    </div>

    <div id="complaint-view-modal" class="modal hidden">
      <div class="modal-backdrop" id="complaint-view-backdrop"></div>
      <div class="modal-content complaint-view-content" style="max-width: 560px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="margin:0;">Complaint Details</h3>
          <button type="button" class="btn-modal-close" id="complaint-view-close" title="Close">×</button>
        </div>
        <div id="complaint-view-body" class="complaint-view-body"></div>
        <div style="margin-top:1rem;display:flex;flex-wrap:wrap;gap:0.5rem;">
          <button type="button" class="btn btn-primary" id="complaint-view-print-customer">Customer Receipt (PDF)</button>
        </div>
      </div>
    </div>

    <div id="complaint-handover-form-modal" class="modal hidden">
      <div class="modal-backdrop" id="complaint-handover-form-backdrop"></div>
      <div class="modal-content" style="max-width:620px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="margin:0;">Company Handover – Items for Warranty Claim</h3>
          <button type="button" class="btn-modal-close" id="complaint-handover-form-close">×</button>
        </div>
        <p style="font-size:0.9rem;color:#64748b;margin-bottom:1rem;">Enter all items you are sending to the company for warranty claim. Add or remove rows as needed.</p>
        <div style="display:flex;flex-direction:column;gap:0.75rem;margin-bottom:1rem;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
            <div>
              <label style="display:block;font-size:0.85rem;margin-bottom:0.25rem;">Handover Date</label>
              <input type="date" id="handover-form-date" class="complaints-input" style="width:100%;padding:0.5rem;">
            </div>
            <div>
              <label style="display:block;font-size:0.85rem;margin-bottom:0.25rem;">Consignee Name (who came for pickup)</label>
              <input type="text" id="handover-form-consignee-name" class="complaints-input" placeholder="Name" style="width:100%;padding:0.5rem;">
            </div>
          </div>
          <div>
            <label style="display:block;font-size:0.85rem;margin-bottom:0.25rem;">Consignee Phone</label>
            <input type="text" id="handover-form-consignee-phone" class="complaints-input" placeholder="Phone" style="width:100%;padding:0.5rem;max-width:200px;">
          </div>
        </div>
        <div style="overflow-x:auto;margin-bottom:1rem;">
          <table class="complaints-table" id="handover-items-table" style="font-size:0.85rem;">
            <thead>
              <tr>
                <th style="width:50px">Sr. No</th>
                <th>Invoice Number</th>
                <th>Ticket ID / Complaint ID (Company)</th>
                <th>Model Number</th>
                <th>Serial Number</th>
                <th style="width:50px"></th>
              </tr>
            </thead>
            <tbody id="handover-items-tbody">
            </tbody>
          </table>
        </div>
        <div style="margin-bottom:1rem;">
          <button type="button" class="btn btn-outline" id="handover-form-add-row">+ Add Row</button>
        </div>
        <div style="display:flex;gap:0.5rem;justify-content:flex-end;">
          <button type="button" class="btn btn-primary" id="complaint-handover-form-save-only">Save</button>
          <button type="button" class="btn btn-primary" id="complaint-handover-form-save">Save as PDF</button>
          <button type="button" class="btn btn-outline" id="complaint-handover-form-print">Print</button>
        </div>
      </div>
    </div>

    <div id="complaint-company-receipt-modal" class="modal hidden">
      <div class="modal-backdrop" id="complaint-company-receipt-backdrop"></div>
      <div class="modal-content" style="max-width:400px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="margin:0;">Company Receipt Details</h3>
          <button type="button" class="btn-modal-close" id="complaint-company-receipt-close">×</button>
        </div>
        <p style="font-size:0.9rem;color:#64748b;margin-bottom:1rem;">Enter handover details for warranty consignment.</p>
        <div style="display:flex;flex-direction:column;gap:0.75rem;">
          <div>
            <label style="display:block;font-size:0.85rem;margin-bottom:0.25rem;">Handover Date</label>
            <input type="date" id="complaint-handover-date" class="complaints-input" style="width:100%;padding:0.5rem;">
          </div>
          <div>
            <label style="display:block;font-size:0.85rem;margin-bottom:0.25rem;">Consignee Name (who came for pickup)</label>
            <input type="text" id="complaint-consignee-name" class="complaints-input" placeholder="Name" style="width:100%;padding:0.5rem;">
          </div>
          <div>
            <label style="display:block;font-size:0.85rem;margin-bottom:0.25rem;">Phone Number</label>
            <input type="text" id="complaint-consignee-phone" class="complaints-input" placeholder="Phone" style="width:100%;padding:0.5rem;">
          </div>
        </div>
        <div style="margin-top:1.25rem;display:flex;gap:0.5rem;justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="complaint-company-receipt-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="complaint-company-receipt-save">Save as PDF</button>
          <button type="button" class="btn btn-outline" id="complaint-company-receipt-print">Print</button>
        </div>
      </div>
    </div>
  `;
}

function buildComplaintReceiptHTML(company, complaint, logoDataUrl) {
  const logoHtml = logoDataUrl ? `<img src="${String(logoDataUrl).replace(/"/g, '&quot;')}" alt="Logo" style="max-height:50px;">` : '';
  const fmt = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const companyDetails = [
    company?.address ? escapeHtml(company.address) : '',
    [company?.city, company?.state, company?.pincode].filter(Boolean).join(', '),
    company?.phone ? 'Ph: ' + escapeHtml(company.phone) : '',
    company?.gstin ? 'GSTIN: ' + escapeHtml(company.gstin) : ''
  ].filter(Boolean).join(' | ');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Complaint ${escapeHtml(complaint.complaint_id || '')}</title>
<style>
@page{size:A4;margin:15mm}
*{box-sizing:border-box}
body{font-family:'Segoe UI',sans-serif;font-size:11px;margin:0;padding:20px;max-width:210mm;margin:0 auto;color:#222}
.cmp-top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px}
.cmp-name{font-size:22px;font-weight:700;margin:0;flex:1;text-align:center}
.cmp-date{font-size:11px;flex-shrink:0}
.cmp-details{font-size:10px;color:#555;line-height:1.5;text-align:center;margin-bottom:12px}
.cmp-divider{height:0;border-top:1px solid #94a3b8;margin:12px 0}
.cmp-section{margin-bottom:16px}
.cmp-section h4{font-size:12px;margin:0 0 8px 0;color:#444;border-bottom:1px solid #ddd;padding-bottom:4px}
.cmp-row{display:flex;margin:4px 0}
.cmp-label{min-width:140px;color:#666}
.cmp-value{flex:1}
.cmp-desc{background:#f8fafc;padding:10px;border-radius:4px;white-space:pre-wrap;margin-top:8px}
.cmp-footer{margin-top:24px;font-size:10px;color:#64748b;text-align:center}
@media print{body{padding:0}.no-print{display:none!important}}
</style></head><body>
<div class="cmp-top">
  <div style="width:80px"></div>
  <h1 class="cmp-name">${escapeHtml(company?.name || 'Company')}</h1>
  <div class="cmp-date"><strong>Date</strong><br>${fmt(complaint.complaint_date)}</div>
</div>
<div class="cmp-details">${companyDetails || '—'}</div>
<div class="cmp-divider"></div>
<div class="cmp-section">
  <h4>Complaint</h4>
  <div class="cmp-row"><span class="cmp-label">Complaint ID:</span><span class="cmp-value">${escapeHtml(complaint.complaint_id || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Status:</span><span class="cmp-value">${escapeHtml(complaint.status || 'Open')}</span></div>
</div>
<div class="cmp-section">
  <h4>Customer</h4>
  <div class="cmp-row"><span class="cmp-label">Name:</span><span class="cmp-value">${escapeHtml(complaint.customer_name || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Phone:</span><span class="cmp-value">${escapeHtml(complaint.customer_phone || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Invoice No:</span><span class="cmp-value">${escapeHtml(complaint.invoice_no || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Purchase Date:</span><span class="cmp-value">${fmt(complaint.purchase_date)}</span></div>
</div>
<div class="cmp-section">
  <h4>Product</h4>
  <div class="cmp-row"><span class="cmp-label">Category:</span><span class="cmp-value">${escapeHtml(complaint.product_category || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Product / Model:</span><span class="cmp-value">${escapeHtml(complaint.product_name || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Brand:</span><span class="cmp-value">${escapeHtml(complaint.brand || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Serial No:</span><span class="cmp-value">${escapeHtml(complaint.serial_number || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Warranty:</span><span class="cmp-value">${escapeHtml(complaint.warranty_status || '—')}${complaint.warranty_until ? ' until ' + fmt(complaint.warranty_until) : ''}</span></div>
</div>
<div class="cmp-section">
  <h4>Complaint Details</h4>
  <div class="cmp-row"><span class="cmp-label">Issue Type:</span><span class="cmp-value">${escapeHtml(complaint.issue_type || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Company Ticket ID:</span><span class="cmp-value">${escapeHtml(complaint.company_ticket_id || '—')}</span></div>
  <div class="cmp-row"><span class="cmp-label">Description:</span></div>
  <div class="cmp-desc">${escapeHtml(complaint.issue_description || '—')}</div>
</div>
<div class="cmp-footer">
  Generated on ${new Date().toLocaleString('en-IN')}
</div>
</body></html>`;
}

function buildCompanyHandoverReceiptHTML(company, items, handoverDate, consigneeName, consigneePhone) {
  const fmt = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const list = Array.isArray(items) ? items : [items];
  const companyDetails = [
    company?.address ? escapeHtml(company.address) : '',
    [company?.city, company?.state, company?.pincode].filter(Boolean).join(', '),
    company?.phone ? 'Ph: ' + escapeHtml(company.phone) : '',
    company?.gstin ? 'GSTIN: ' + escapeHtml(company.gstin) : ''
  ].filter(Boolean).join(' | ');
  const rows = list.map((c, i) => {
    const invoiceNo = c.invoice_no || '—';
    const ticketId = c.company_ticket_id || '—';
    const modelNo = c.product_name || c.brand || '—';
    const serialNo = c.serial_number || '—';
    return `<tr><td>${i + 1}</td><td>${escapeHtml(invoiceNo)}</td><td>${escapeHtml(ticketId)}</td><td>${escapeHtml(modelNo)}</td><td>${escapeHtml(serialNo)}</td></tr>`;
  }).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Warranty Handover Receipt</title>
<style>
@page{size:A4;margin:15mm}
*{box-sizing:border-box}
body{font-family:'Segoe UI',sans-serif;font-size:11px;margin:0;padding:20px;max-width:210mm;margin:0 auto;color:#222}
.cmp-co-top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px}
.cmp-co-name{font-size:22px;font-weight:700;margin:0;flex:1;text-align:center}
.cmp-co-date{font-size:11px;flex-shrink:0}
.cmp-co-details{font-size:10px;color:#555;line-height:1.5;text-align:center;margin-bottom:12px}
.cmp-co-divider{height:0;border-top:1px solid #94a3b8;margin:12px 0}
.cmp-co-consignee{margin-bottom:16px;font-size:11px}
.cmp-co-table{width:100%;border-collapse:collapse;margin-top:20px}
.cmp-co-table th,.cmp-co-table td{border:1px solid #333;padding:8px 10px;text-align:left}
.cmp-co-table th{background:#f1f5f9;font-weight:600;font-size:10px}
.cmp-co-table td{font-size:11px}
.cmp-co-total{text-align:right;margin-top:16px;font-weight:700;font-size:12px}
.cmp-co-received{text-align:right;margin-top:40px;padding-top:8px;border-top:1px solid #ccc;font-size:10px}
.cmp-co-received-label{font-size:10px;color:#555;margin-bottom:4px}
.cmp-co-signature-line{display:inline-block;min-width:180px;height:40px;border-bottom:1px solid #333;margin-top:4px}
@media print{body{padding:0}.no-print{display:none!important}}
</style></head><body>
<div class="cmp-co-top">
  <div style="width:80px"></div>
  <h1 class="cmp-co-name">${escapeHtml(company?.name || 'Company')}</h1>
  <div class="cmp-co-date"><strong>Date</strong><br>${fmt(handoverDate)}</div>
</div>
<div class="cmp-co-details">${companyDetails || '—'}</div>
<div class="cmp-co-divider"></div>
<div class="cmp-co-consignee">
  <strong>Consignee Name:</strong> ${escapeHtml(consigneeName || '—')}<br>
  <strong>Phone Number:</strong> ${escapeHtml(consigneePhone || '—')}
</div>
<table class="cmp-co-table">
  <thead>
    <tr>
      <th style="width:50px">Sr. No</th>
      <th>Invoice Number</th>
      <th>Ticket ID / Complaint ID (Company)</th>
      <th>Model Number</th>
      <th>Serial Number</th>
    </tr>
  </thead>
  <tbody>
    ${rows}
  </tbody>
</table>
<div class="cmp-co-total">Total Items: ${list.length}</div>
<div class="cmp-co-received">
  <div class="cmp-co-received-label">Received by (Sign manually with pen)</div>
  <div class="cmp-co-signature-line"></div>
</div>
</body></html>`;
}

function initComplaintsEvents() {
  let _complaints = [];
  let _handovers = [];
  let _invoices = [];
  let _parties = [];

  async function loadInvoicesForDrawer() {
    const cid = window.currentUser?.companyId;
    if (!cid || _invoices.length > 0) return;
    _invoices = await window.ibms.getInvoices({ companyId: cid }) || [];
  }

  function initInvoiceDropdown() {
    const input = document.getElementById('complaint-invoice-no');
    const dropdown = document.getElementById('complaint-invoice-dropdown');
    const invoiceIdInput = document.getElementById('complaint-invoice-id');
    if (!input || !dropdown) return;

    function hideDropdown() {
      dropdown.classList.add('hidden');
      dropdown.innerHTML = '';
    }

    function showMatchingInvoices() {
      const q = (input.value || '').trim().toLowerCase();
      if (!q) {
        const limited = _invoices.slice(0, 15);
        renderDropdown(limited);
        dropdown.classList.toggle('hidden', limited.length === 0);
        return;
      }
      const matches = _invoices.filter(inv => {
        const no = (inv.invoice_no || '').toLowerCase();
        const party = (inv.party_name || '').toLowerCase();
        return no.includes(q) || party.includes(q);
      }).slice(0, 15);
      renderDropdown(matches);
      dropdown.classList.remove('hidden');
    }

    function renderDropdown(invoices) {
      if (invoices.length === 0) {
        dropdown.innerHTML = '<div class="complaints-invoice-dropdown-empty">No matching invoices</div>';
        return;
      }
      dropdown.innerHTML = invoices.map(inv => {
        const no = escapeHtml(inv.invoice_no || '—');
        const party = escapeHtml((inv.party_name || '').slice(0, 30));
        const date = inv.invoice_date ? formatDate(inv.invoice_date) : '—';
        return `<div class="complaints-invoice-dropdown-item" data-id="${inv.id}" data-no="${escapeHtml(inv.invoice_no || '')}" data-party="${escapeHtml(inv.party_name || '')}" data-phone="${escapeHtml(inv.party_phone || '')}" data-date="${inv.invoice_date || ''}">${no} · ${party} · ${date}</div>`;
      }).join('');
      dropdown.querySelectorAll('.complaints-invoice-dropdown-item').forEach(el => {
        el.addEventListener('mousedown', (e) => {
          e.preventDefault();
          input.value = el.dataset.no || '';
          invoiceIdInput.value = el.dataset.id || '';
          document.getElementById('complaint-customer-name').value = el.dataset.party || '';
          document.getElementById('complaint-customer-phone').value = el.dataset.phone || '';
          document.getElementById('complaint-purchase-date').value = el.dataset.date || '';
          hideDropdown();
        });
      });
    }

    input.addEventListener('input', () => {
      invoiceIdInput.value = '';
      showMatchingInvoices();
    });
    input.addEventListener('focus', showMatchingInvoices);
    input.addEventListener('blur', () => setTimeout(hideDropdown, 150));
    dropdown.addEventListener('mousedown', (e) => e.preventDefault());
  }

  async function loadComplaints() {
    const cid = window.currentUser?.companyId;
    if (!cid) return;
    const filters = {
      companyId: cid,
      search: document.getElementById('complaints-search')?.value?.trim() || '',
      brand: document.getElementById('complaints-filter-brand')?.value || '',
      fromDate: document.getElementById('complaints-from')?.value || '',
      toDate: document.getElementById('complaints-to')?.value || ''
    };
    const [complaints, summary, handoverCount] = await Promise.all([
      window.ibms.getComplaints(filters),
      window.ibms.getComplaintsSummary(cid),
      window.ibms.getHandoverCount(cid)
    ]);
    _complaints = complaints;
    document.getElementById('complaint-count-active').textContent = summary?.active ?? 0;
    document.getElementById('complaint-count-sent').textContent = summary?.sentToCompany ?? 0;
    document.getElementById('complaint-count-repair').textContent = summary?.underRepair ?? 0;
    const handoverEl = document.getElementById('complaint-count-handover');
    if (handoverEl) handoverEl.textContent = handoverCount ?? 0;
    document.getElementById('complaint-count-closed').textContent = summary?.closed ?? 0;
    const tbody = document.getElementById('complaints-tbody');
    if (!tbody) return;
    if (complaints.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" class="complaints-empty-cell">No complaints found.</td></tr>';
    } else {
      tbody.innerHTML = complaints.map(c => `
        <tr class="complaints-row" data-id="${c.id}">
          <td><strong>${escapeHtml(c.complaint_id || '—')}</strong></td>
          <td>${formatDate(c.complaint_date)}</td>
          <td><span title="${escapeHtml(c.customer_phone || '')}">${escapeHtml((c.customer_name || '').slice(0, 25))}${(c.customer_name || '').length > 25 ? '…' : ''}</span></td>
          <td>${escapeHtml((c.product_name || c.brand || '—').slice(0, 30))}${(c.product_name || c.brand || '').length > 30 ? '…' : ''}</td>
          <td>${escapeHtml(c.serial_number || '—')}</td>
          <td><span class="complaints-badge complaints-warranty-${(c.warranty_status || 'Under').toLowerCase()}">${c.warranty_status === 'Expired' ? 'Expired' : 'Under'}</span></td>
          <td>${escapeHtml(c.company_ticket_id || '—')}</td>
          <td><span class="complaints-badge ${getStatusClass(c.status)}">${escapeHtml(c.status || 'Open')}</span></td>
          <td>${c.days_in_service ?? 0}</td>
          <td>
            <div class="complaints-actions">
              <button type="button" class="complaints-action-btn" data-id="${c.id}" data-action="view" title="View">👁</button>
              <button type="button" class="complaints-action-btn" data-id="${c.id}" data-action="edit" title="Edit">✎</button>
              <button type="button" class="complaints-action-btn" data-id="${c.id}" data-action="status" title="Update Status">↻</button>
            </div>
          </td>
        </tr>
      `).join('');
    }
    attachRowListeners();
  }

  async function loadHandoverList() {
    const cid = window.currentUser?.companyId;
    if (!cid) return;
    const handovers = await window.ibms.getHandovers(cid);
    const tbody = document.getElementById('handover-tbody');
    if (!tbody) return;
    _handovers = handovers;
    if (handovers.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="complaints-empty-cell">No handover records yet. Use Company Handover to send items to the company.</td></tr>';
    } else {
      tbody.innerHTML = handovers.map((h, idx) => {
        const dateStr = h.handover_date ? formatDate(h.handover_date) : '—';
        const consignee = [h.consignee_name, h.consignee_phone].filter(Boolean).join(' · ') || '—';
        const itemCount = (h.items || []).length;
        return `
          <tr class="handover-row" data-handover-idx="${idx}">
            <td>${idx + 1}</td>
            <td>${dateStr}</td>
            <td>${escapeHtml(consignee)}</td>
            <td>${itemCount} product${itemCount !== 1 ? 's' : ''}</td>
            <td>
              <button type="button" class="complaints-action-btn handover-view-btn" data-handover-idx="${idx}" title="View products">👁 View</button>
            </td>
          </tr>
        `;
      }).join('');
      tbody.querySelectorAll('.handover-view-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = parseInt(btn.dataset.handoverIdx, 10);
          openHandoverView(idx);
        });
      });
    }
    const handoverCountEl = document.getElementById('complaint-count-handover');
    if (handoverCountEl) handoverCountEl.textContent = handovers.length;
  }

  function openHandoverView(idx) {
    const h = _handovers && _handovers[idx];
    if (!h) return;
    const body = document.getElementById('handover-view-body');
    const modal = document.getElementById('handover-view-modal');
    if (!body || !modal) return;
    const dateStr = h.handover_date ? formatDate(h.handover_date) : '—';
    const consignee = [h.consignee_name, h.consignee_phone].filter(Boolean).join(' · ') || '—';
    const items = h.items || [];
    const rows = items.map((it, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${escapeHtml(it.invoice_no || '—')}</td>
        <td>${escapeHtml(it.company_ticket_id || '—')}</td>
        <td>${escapeHtml(it.model_number || '—')}</td>
        <td>${escapeHtml(it.serial_number || '—')}</td>
      </tr>
    `).join('');
    body.innerHTML = `
      <div style="margin-bottom:1rem;">
        <strong>Date:</strong> ${dateStr} · <strong>Consignee:</strong> ${escapeHtml(consignee)}
      </div>
      <table class="complaints-table" style="font-size:0.9rem;">
        <thead>
          <tr>
            <th style="width:40px">#</th>
            <th>Invoice No</th>
            <th>Ticket ID (Company)</th>
            <th>Model</th>
            <th>Serial No</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin-top:0.75rem;font-size:0.9rem;color:#64748b;">Total: ${items.length} product${items.length !== 1 ? 's' : ''} sent to company</p>
    `;
    modal.classList.remove('hidden');
  }

  function closeHandoverViewModal() {
    document.getElementById('handover-view-modal')?.classList.add('hidden');
  }

  function updateListVisibility() {
    const listType = document.getElementById('complaints-list-type')?.value || 'complaints';
    const complaintsContainer = document.getElementById('complaints-list-container');
    const handoverContainer = document.getElementById('complaints-handover-list-container');
    const complaintFilters = document.querySelectorAll('.complaints-filter-for-complaints');
    if (listType === 'complaints') {
      complaintsContainer?.classList.remove('hidden');
      handoverContainer?.classList.add('hidden');
      complaintFilters.forEach(el => el.classList.remove('hidden'));
      loadComplaints();
    } else {
      complaintsContainer?.classList.add('hidden');
      handoverContainer?.classList.remove('hidden');
      complaintFilters.forEach(el => el.classList.add('hidden'));
      loadHandoverList();
    }
  }

  function attachRowListeners() {
    document.querySelectorAll('.complaints-action-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.id, 10);
        const action = btn.dataset.action;
        if (action === 'view') openComplaintView(id);
        else if (action === 'edit') openComplaintEdit(id);
        else if (action === 'status') openStatusUpdate(id);
      });
    });
  }

  async function openComplaintView(id) {
    const c = await window.ibms.getComplaintById(id, window.currentUser?.companyId);
    if (!c) return;
    const modal = document.getElementById('complaint-view-modal');
    const body = document.getElementById('complaint-view-body');
    if (!modal || !body) return;
    const fmt = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    body.innerHTML = `
      <div class="complaint-view-grid">
        <div class="complaint-view-row"><span class="complaint-view-label">Complaint ID</span><span>${escapeHtml(c.complaint_id || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Date</span><span>${fmt(c.complaint_date)}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Status</span><span><span class="complaints-badge ${getStatusClass(c.status)}">${escapeHtml(c.status || 'Open')}</span></span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Customer</span><span>${escapeHtml(c.customer_name || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Phone</span><span>${escapeHtml(c.customer_phone || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Invoice No</span><span>${escapeHtml(c.invoice_no || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Purchase Date</span><span>${fmt(c.purchase_date)}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Product</span><span>${escapeHtml(c.product_name || c.brand || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Brand</span><span>${escapeHtml(c.brand || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Serial No</span><span>${escapeHtml(c.serial_number || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Warranty</span><span>${escapeHtml(c.warranty_status || '—')}${c.warranty_until ? ' until ' + fmt(c.warranty_until) : ''}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Issue Type</span><span>${escapeHtml(c.issue_type || '—')}</span></div>
        <div class="complaint-view-row"><span class="complaint-view-label">Company Ticket</span><span>${escapeHtml(c.company_ticket_id || '—')}</span></div>
        <div class="complaint-view-row complaint-view-full"><span class="complaint-view-label">Description</span></div>
        <div class="complaint-view-desc">${escapeHtml(c.issue_description || '—')}</div>
      </div>
    `;
    window._complaintViewCurrent = c;
    modal.classList.remove('hidden');
  }

  function closeComplaintViewModal() {
    document.getElementById('complaint-view-modal')?.classList.add('hidden');
    window._complaintViewCurrent = null;
  }

  async function getCustomerReceiptHTML() {
    const c = window._complaintViewCurrent;
    if (!c) return null;
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    let logoDataUrl = null;
    if (company?.logo_path) {
      logoDataUrl = company.logo_path.startsWith('data:') ? company.logo_path : await window.ibms.getLogoAsBase64(company.logo_path);
    }
    return buildComplaintReceiptHTML(company, c, logoDataUrl);
  }

  async function saveCustomerReceiptAsPDF() {
    const html = await getCustomerReceiptHTML();
    if (!html) return;
    const c = window._complaintViewCurrent;
    const defaultName = `Complaint_Customer_${(c?.complaint_id || c?.id || 'receipt').replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
    const filePath = await window.ibms.showSaveInvoiceDialog(defaultName);
    if (!filePath) return;
    const result = await window.ibms.saveInvoiceToPDF(html, filePath);
    if (result?.success) {
      window.showSnackbar('Saved to: ' + result.path, 'success');
    } else {
      window.showSnackbar(result?.error || 'Failed to save', 'error');
    }
  }

  async function printCustomerReceipt() {
    const html = await getCustomerReceiptHTML();
    if (!html) return;
    const result = await window.ibms.printHTML(html);
    if (result?.success) {
      window.showSnackbar('Print dialog opened', 'success');
    } else {
      window.showSnackbar(result?.error || 'Print failed', 'error');
    }
  }

  function openHandoverFormModal() {
    const c = window._complaintViewCurrent;
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('handover-form-date').value = today;
    document.getElementById('handover-form-consignee-name').value = '';
    document.getElementById('handover-form-consignee-phone').value = '';
    const tbody = document.getElementById('handover-items-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    const firstRow = { invoiceNo: c?.invoice_no || '', ticketId: c?.company_ticket_id || '', modelNo: c?.product_name || c?.brand || '', serialNo: c?.serial_number || '' };
    appendHandoverRow(tbody, firstRow);
    document.getElementById('complaint-handover-form-modal').classList.remove('hidden');
  }

  function appendHandoverRow(tbody, data = {}) {
    const invoiceNo = data.invoiceNo ?? '';
    const ticketId = data.ticketId ?? '';
    const modelNo = data.modelNo ?? '';
    const serialNo = data.serialNo ?? '';
    const n = tbody.querySelectorAll('tr').length + 1;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${n}</td>
      <td><input type="text" class="handover-input handover-invoice" placeholder="Invoice No" value="${escapeHtml(invoiceNo)}" style="width:100%;padding:4px 8px;border:1px solid #e2e8f0;border-radius:4px;"></td>
      <td><input type="text" class="handover-input handover-ticket" placeholder="Ticket ID" value="${escapeHtml(ticketId)}" style="width:100%;padding:4px 8px;border:1px solid #e2e8f0;border-radius:4px;"></td>
      <td><input type="text" class="handover-input handover-model" placeholder="Model" value="${escapeHtml(modelNo)}" style="width:100%;padding:4px 8px;border:1px solid #e2e8f0;border-radius:4px;"></td>
      <td><input type="text" class="handover-input handover-serial" placeholder="Serial No" value="${escapeHtml(serialNo)}" style="width:100%;padding:4px 8px;border:1px solid #e2e8f0;border-radius:4px;"></td>
      <td><button type="button" class="complaints-action-btn handover-remove-row" title="Remove">×</button></td>
    `;
    tbody.appendChild(tr);
    tr.querySelector('.handover-remove-row')?.addEventListener('click', () => {
      tr.remove();
      renumberHandoverRows();
    });
  }

  function renumberHandoverRows() {
    const tbody = document.getElementById('handover-items-tbody');
    if (!tbody) return;
    tbody.querySelectorAll('tr').forEach((tr, i) => {
      const td = tr.querySelector('td:first-child');
      if (td) td.textContent = i + 1;
    });
  }

  function getHandoverFormItems() {
    const tbody = document.getElementById('handover-items-tbody');
    if (!tbody) return [];
    const items = [];
    tbody.querySelectorAll('tr').forEach(tr => {
      const invoiceNo = tr.querySelector('.handover-invoice')?.value?.trim() || '';
      const ticketId = tr.querySelector('.handover-ticket')?.value?.trim() || '';
      const modelNo = tr.querySelector('.handover-model')?.value?.trim() || '';
      const serialNo = tr.querySelector('.handover-serial')?.value?.trim() || '';
      if (invoiceNo || ticketId || modelNo || serialNo) {
        items.push({ invoice_no: invoiceNo, company_ticket_id: ticketId, product_name: modelNo, serial_number: serialNo });
      }
    });
    return items;
  }

  function closeHandoverFormModal() {
    document.getElementById('complaint-handover-form-modal')?.classList.add('hidden');
  }

  async function updateComplaintStatusesFromHandover(items) {
    const cid = window.currentUser?.companyId;
    if (!cid) return;
    const invoiceNos = [...new Set(items.map(i => (i.invoice_no || '').trim()).filter(Boolean))];
    for (const invNo of invoiceNos) {
      await window.ibms.updateComplaintStatusByInvoiceNo(invNo, 'Sent to Company', cid);
    }
    if (invoiceNos.length > 0) loadComplaints();
  }

  async function saveHandoverToDb(items, handoverDate, consigneeName, consigneePhone) {
    const cid = window.currentUser?.companyId;
    if (!cid) return;
    const itemsForDb = items.map(i => ({
      invoice_no: i.invoice_no,
      company_ticket_id: i.company_ticket_id,
      product_name: i.product_name,
      serial_number: i.serial_number
    }));
    await window.ibms.createHandover({
      companyId: cid,
      handoverDate,
      consigneeName,
      consigneePhone,
      items: itemsForDb
    });
  }

  async function saveHandoverFormOnly() {
    const items = getHandoverFormItems();
    if (items.length === 0) {
      window.showSnackbar('Add at least one item', 'error');
      return;
    }
    const handoverDate = document.getElementById('handover-form-date')?.value || new Date().toISOString().split('T')[0];
    const consigneeName = document.getElementById('handover-form-consignee-name')?.value?.trim() || '';
    const consigneePhone = document.getElementById('handover-form-consignee-phone')?.value?.trim() || '';
    try {
      await saveHandoverToDb(items, handoverDate, consigneeName, consigneePhone);
      await updateComplaintStatusesFromHandover(items);
      closeHandoverFormModal();
      const listType = document.getElementById('complaints-list-type')?.value;
      if (listType === 'handover') loadHandoverList();
      else loadComplaints();
      window.showSnackbar('Handover saved. It will appear in Company Handover List.', 'success');
    } catch (err) {
      window.showSnackbar(err?.message || 'Failed to save', 'error');
    }
  }

  async function saveHandoverFormAsPDF() {
    const items = getHandoverFormItems();
    if (items.length === 0) {
      window.showSnackbar('Add at least one item', 'error');
      return;
    }
    const handoverDate = document.getElementById('handover-form-date')?.value || new Date().toISOString().split('T')[0];
    const consigneeName = document.getElementById('handover-form-consignee-name')?.value?.trim() || '';
    const consigneePhone = document.getElementById('handover-form-consignee-phone')?.value?.trim() || '';
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    const html = buildCompanyHandoverReceiptHTML(company, items, handoverDate, consigneeName, consigneePhone);
    const defaultName = `Company_Handover_${new Date().toISOString().split('T')[0]}.pdf`;
    const filePath = await window.ibms.showSaveInvoiceDialog(defaultName);
    if (!filePath) return;
    closeHandoverFormModal();
    const result = await window.ibms.saveInvoiceToPDF(html, filePath);
    if (result?.success) {
      await saveHandoverToDb(items, handoverDate, consigneeName, consigneePhone);
      await updateComplaintStatusesFromHandover(items);
      const listType = document.getElementById('complaints-list-type')?.value;
      if (listType === 'handover') loadHandoverList();
      window.showSnackbar('Saved to: ' + result.path, 'success');
    } else {
      window.showSnackbar(result?.error || 'Failed to save', 'error');
    }
  }

  async function printHandoverForm() {
    const items = getHandoverFormItems();
    if (items.length === 0) {
      window.showSnackbar('Add at least one item', 'error');
      return;
    }
    const handoverDate = document.getElementById('handover-form-date')?.value || new Date().toISOString().split('T')[0];
    const consigneeName = document.getElementById('handover-form-consignee-name')?.value?.trim() || '';
    const consigneePhone = document.getElementById('handover-form-consignee-phone')?.value?.trim() || '';
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    const html = buildCompanyHandoverReceiptHTML(company, items, handoverDate, consigneeName, consigneePhone);
    const result = await window.ibms.printHTML(html);
    if (result?.success) {
      await saveHandoverToDb(items, handoverDate, consigneeName, consigneePhone);
      await updateComplaintStatusesFromHandover(items);
      const listType = document.getElementById('complaints-list-type')?.value;
      if (listType === 'handover') loadHandoverList();
      window.showSnackbar('Print dialog opened', 'success');
    } else {
      window.showSnackbar(result?.error || 'Print failed', 'error');
    }
  }

  function openCompanyReceiptModal() {
    const c = window._complaintViewCurrent;
    if (!c) return;
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('complaint-handover-date').value = today;
    document.getElementById('complaint-consignee-name').value = '';
    document.getElementById('complaint-consignee-phone').value = '';
    document.getElementById('complaint-company-receipt-modal').classList.remove('hidden');
  }

  function closeCompanyReceiptModal() {
    document.getElementById('complaint-company-receipt-modal')?.classList.add('hidden');
  }

  async function saveCompanyReceiptAsPDF() {
    const c = window._complaintViewCurrent;
    if (!c) return;
    const handoverDate = document.getElementById('complaint-handover-date')?.value || new Date().toISOString().split('T')[0];
    const consigneeName = document.getElementById('complaint-consignee-name')?.value?.trim() || '';
    const consigneePhone = document.getElementById('complaint-consignee-phone')?.value?.trim() || '';
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    const html = buildCompanyHandoverReceiptHTML(company, c, handoverDate, consigneeName, consigneePhone);
    const defaultName = `Complaint_Company_${(c.complaint_id || c.id || 'handover').replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
    const filePath = await window.ibms.showSaveInvoiceDialog(defaultName);
    if (!filePath) return;
    closeCompanyReceiptModal();
    const result = await window.ibms.saveInvoiceToPDF(html, filePath);
    if (result?.success) {
      window.showSnackbar('Saved to: ' + result.path, 'success');
    } else {
      window.showSnackbar(result?.error || 'Failed to save', 'error');
    }
  }

  async function printCompanyReceipt() {
    const c = window._complaintViewCurrent;
    if (!c) return;
    const handoverDate = document.getElementById('complaint-handover-date')?.value || new Date().toISOString().split('T')[0];
    const consigneeName = document.getElementById('complaint-consignee-name')?.value?.trim() || '';
    const consigneePhone = document.getElementById('complaint-consignee-phone')?.value?.trim() || '';
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    const html = buildCompanyHandoverReceiptHTML(company, c, handoverDate, consigneeName, consigneePhone);
    const result = await window.ibms.printHTML(html);
    if (result?.success) {
      window.showSnackbar('Print dialog opened', 'success');
    } else {
      window.showSnackbar(result?.error || 'Print failed', 'error');
    }
  }

  async function openComplaintEdit(id) {
    await loadInvoicesForDrawer();
    const c = await window.ibms.getComplaintById(id, window.currentUser?.companyId);
    if (!c) return;
    document.getElementById('complaint-id').value = c.id;
    document.getElementById('complaint-invoice-id').value = c.invoice_id || '';
    document.getElementById('complaints-drawer-title').textContent = 'Edit Complaint';
    document.getElementById('complaint-customer-name').value = c.customer_name || '';
    document.getElementById('complaint-customer-phone').value = c.customer_phone || '';
    document.getElementById('complaint-invoice-no').value = c.invoice_no || '';
    document.getElementById('complaint-purchase-date').value = c.purchase_date || '';
    document.getElementById('complaint-product-category').value = c.product_category || '';
    document.getElementById('complaint-product-name').value = c.product_name || '';
    const brandSelect = document.getElementById('complaint-brand');
    const existingBrands = [...brandSelect.options].map(o => o.value).filter(Boolean);
    if (c.brand && !existingBrands.includes(c.brand)) {
      const opt = document.createElement('option');
      opt.value = c.brand;
      opt.textContent = c.brand;
      brandSelect.appendChild(opt);
    }
    brandSelect.value = c.brand || '';
    document.getElementById('complaint-serial').value = c.serial_number || '';
    document.getElementById('complaint-warranty-status').value = c.warranty_status || '';
    document.getElementById('complaint-warranty-until').value = c.warranty_until || '';
    document.getElementById('complaint-issue-type').value = c.issue_type || '';
    document.getElementById('complaint-issue-desc').value = c.issue_description || '';
    document.getElementById('complaint-company-ticket').value = c.company_ticket_id || '';
    document.getElementById('complaint-status').value = c.status || 'Open';
    document.getElementById('complaint-technician').value = c.assigned_technician_id || '';
    document.getElementById('complaints-drawer').classList.add('complaints-drawer-open');
  }

  function openStatusUpdate(id) {
    const c = _complaints.find(x => x.id === id);
    if (!c) return;
    const msg = `Current: ${c.status}\n\nNew status: ${COMPLAINT_STATUSES.join(', ')}`;
    const newStatus = prompt(msg, c.status);
    if (newStatus && COMPLAINT_STATUSES.includes(newStatus.trim())) {
      window.ibms.updateComplaintStatus(id, newStatus.trim(), window.currentUser?.companyId).then(() => {
        window.showSnackbar('Status updated', 'success');
        loadComplaints();
      });
    }
  }

  document.getElementById('btn-register-complaint')?.addEventListener('click', async () => {
    await loadInvoicesForDrawer();
    document.getElementById('complaint-form').reset();
    document.getElementById('complaint-id').value = '';
    document.getElementById('complaint-invoice-id').value = '';
    document.getElementById('complaint-status').value = 'Open';
    document.getElementById('complaints-drawer-title').textContent = 'Register New Complaint';
    document.getElementById('complaints-drawer').classList.add('complaints-drawer-open');
  });

  document.getElementById('complaint-view-close')?.addEventListener('click', closeComplaintViewModal);
  document.getElementById('complaint-view-backdrop')?.addEventListener('click', closeComplaintViewModal);
  document.getElementById('handover-view-close')?.addEventListener('click', closeHandoverViewModal);
  document.getElementById('handover-view-backdrop')?.addEventListener('click', closeHandoverViewModal);
  document.getElementById('complaint-view-print-customer')?.addEventListener('click', saveCustomerReceiptAsPDF);
  document.getElementById('btn-company-handover')?.addEventListener('click', openHandoverFormModal);
  document.getElementById('handover-form-add-row')?.addEventListener('click', () => {
    const tbody = document.getElementById('handover-items-tbody');
    if (tbody) appendHandoverRow(tbody);
  });
  document.getElementById('complaint-handover-form-close')?.addEventListener('click', closeHandoverFormModal);
  document.getElementById('complaint-handover-form-backdrop')?.addEventListener('click', closeHandoverFormModal);
  document.getElementById('complaint-handover-form-save-only')?.addEventListener('click', saveHandoverFormOnly);
  document.getElementById('complaint-handover-form-save')?.addEventListener('click', saveHandoverFormAsPDF);
  document.getElementById('complaint-handover-form-print')?.addEventListener('click', printHandoverForm);
  document.getElementById('complaint-company-receipt-close')?.addEventListener('click', closeCompanyReceiptModal);
  document.getElementById('complaint-company-receipt-backdrop')?.addEventListener('click', closeCompanyReceiptModal);
  document.getElementById('complaint-company-receipt-cancel')?.addEventListener('click', closeCompanyReceiptModal);
  document.getElementById('complaint-company-receipt-save')?.addEventListener('click', saveCompanyReceiptAsPDF);
  document.getElementById('complaint-company-receipt-print')?.addEventListener('click', printCompanyReceipt);

  document.getElementById('complaints-drawer-close')?.addEventListener('click', () => {
    document.getElementById('complaints-drawer').classList.remove('complaints-drawer-open');
  });
  document.getElementById('complaints-drawer-backdrop')?.addEventListener('click', () => {
    document.getElementById('complaints-drawer').classList.remove('complaints-drawer-open');
  });

  document.getElementById('complaint-btn-cancel')?.addEventListener('click', () => {
    document.getElementById('complaints-drawer').classList.remove('complaints-drawer-open');
  });

  document.getElementById('complaint-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cid = window.currentUser?.companyId;
    const data = {
      companyId: cid,
      customerName: document.getElementById('complaint-customer-name').value.trim(),
      customerPhone: document.getElementById('complaint-customer-phone').value.trim() || null,
      invoiceId: document.getElementById('complaint-invoice-id')?.value || null,
      invoiceNo: document.getElementById('complaint-invoice-no').value.trim() || null,
      purchaseDate: document.getElementById('complaint-purchase-date').value || null,
      productCategory: document.getElementById('complaint-product-category').value || null,
      productName: document.getElementById('complaint-product-name').value.trim() || null,
      brand: document.getElementById('complaint-brand')?.value?.trim() || null,
      serialNumber: document.getElementById('complaint-serial').value.trim() || null,
      warrantyStatus: document.getElementById('complaint-warranty-status')?.value || null,
      warrantyUntil: document.getElementById('complaint-warranty-until')?.value || null,
      issueType: document.getElementById('complaint-issue-type').value || null,
      issueDescription: document.getElementById('complaint-issue-desc').value.trim(),
      companyTicketId: document.getElementById('complaint-company-ticket').value.trim() || null,
      status: document.getElementById('complaint-status')?.value || 'Open',
      assignedTechnicianId: document.getElementById('complaint-technician').value || null,
      createdBy: window.currentUser?.id
    };
    const editId = document.getElementById('complaint-id').value;
    if (editId) {
      await window.ibms.updateComplaint(parseInt(editId, 10), data);
      window.showSnackbar('Complaint updated', 'success');
    } else {
      const r = await window.ibms.createComplaint(data);
      window.showSnackbar('Complaint registered: ' + (r.complaintId || ''), 'success');
    }
    document.getElementById('complaints-drawer').classList.remove('complaints-drawer-open');
    loadComplaints();
  });

  document.getElementById('complaints-list-type')?.addEventListener('change', updateListVisibility);
  document.getElementById('complaint-card-handover')?.addEventListener('click', () => {
    const listType = document.getElementById('complaints-list-type');
    if (listType) listType.value = 'handover';
    updateListVisibility();
  });
  document.getElementById('complaint-card-handover')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById('complaint-card-handover')?.click(); }
  });
  document.getElementById('btn-complaints-load')?.addEventListener('click', () => {
    const listType = document.getElementById('complaints-list-type')?.value;
    if (listType === 'handover') loadHandoverList();
    else loadComplaints();
  });
  document.getElementById('complaints-search')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadComplaints();
  });

  initInvoiceDropdown();
  updateListVisibility();
}

try {
  if (typeof renderComplaints === 'function') window.renderComplaints = renderComplaints;
  if (typeof initComplaintsEvents === 'function') window.initComplaintsEvents = initComplaintsEvents;
} catch (e) {}
