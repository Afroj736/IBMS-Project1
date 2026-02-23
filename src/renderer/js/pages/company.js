/**
 * Company Setup Module - Modern SaaS-style design
 */

/** Validate Indian GSTIN (15 chars: 2 state + 10 PAN + 2 entity + 1 Z + 1 checksum) */
function validateGSTIN(gstin) {
  const s = (gstin || '').trim().toUpperCase();
  if (!s) return { valid: true };
  if (s.length !== 15) return { valid: false, message: 'GSTIN must be 15 characters' };
  const regex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!regex.test(s)) return { valid: false, message: 'Invalid GSTIN format. Example: 22AAAAA0000A1Z5' };
  return { valid: true };
}

async function renderCompany() {
  const company = await window.ibms.getCompany(window.currentUser?.companyId);
  const hasLogo = !!(company?.logo_path);
  const logoPreview = company?.logo_path?.startsWith('data:')
    ? company.logo_path
    : (company?.logo_path ? await window.ibms.getLogoAsBase64(company.logo_path) : null);
  const hasQr = !!(company?.qr_path);
  const qrPreview = company?.qr_path?.startsWith('data:')
    ? company.qr_path
    : (company?.qr_path && window.ibms.getLogoAsBase64 ? await window.ibms.getLogoAsBase64(company.qr_path) : null);

  const states = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Puducherry', 'Chandigarh'];
  const curState = (company?.state || '').trim();
  const stateInList = states.some(s => s === curState);
  let stateOpts = states.map(s => `<option value="${s}" ${curState === s ? 'selected' : ''}>${s}</option>`).join('');
  if (curState && !stateInList) stateOpts = `<option value="${(curState || '').replace(/"/g, '&quot;')}" selected>${(curState || '').replace(/</g, '&lt;')}</option>` + stateOpts;

  const fyOptions = ['2025-26', '2024-25', '2023-24'].map(y => `<option value="${y}" ${(company?.financial_year || '') === y ? 'selected' : ''}>${y}</option>`).join('');

  const companyIdDisplay = (company?.company_code || (company?.id ? `COMP-${String(company.id).padStart(6, '0')}` : null)) || '—';
  return `
    <div class="company-settings-page">
      <div class="company-top-row">
        <div class="company-settings-header">
          <h1 class="company-settings-title">Company Settings</h1>
        </div>
        <div class="company-id-badge">
          <span class="company-id-label">Company ID</span>
          <span class="company-id-value" id="company-id-display" title="Unique identifier for your company">${companyIdDisplay}</span>
        </div>
      </div>

      <div class="company-grid-2col">
        <div class="company-left-col">
          <!-- Company Branding (compact) - same row as Tax Information -->
          <div class="company-card company-card-compact company-card-row-pair">
            <h2 class="company-card-title">Company Branding</h2>
            <div id="company-logo-upload-zone" class="company-logo-upload-zone">
              <svg class="company-logo-upload-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
              <div class="company-logo-upload-text">Upload Logo</div>
              <div class="company-logo-upload-formats">PNG, JPG, SVG up to 2MB</div>
            </div>
            <input type="file" id="company-logo-input" accept="image/*" class="hidden">
            <div id="company-logo-preview-area" class="company-logo-preview-row" style="display:${hasLogo ? 'flex' : 'none'}">
              <div class="company-logo-preview-box">
                <img id="company-logo-preview-img" src="${logoPreview || ''}" alt="Logo">
              </div>
              <div class="company-logo-actions">
                <button type="button" class="btn btn-secondary" id="company-logo-change">Change</button>
                <button type="button" class="btn btn-outline" id="company-logo-remove">Remove</button>
              </div>
            </div>
            <p class="company-form-hint">This logo will appear on invoices and reports.</p>
          </div>

          <!-- Business Information - same row and card size as Account Details -->
          <div class="company-card company-card-row-pair">
            <h2 class="company-card-title">Business Information</h2>
            <div class="company-form-group">
              <label class="company-form-label">Company Name</label>
              <input type="text" class="company-form-input" id="company-name" value="${(company?.name || '').replace(/"/g, '&quot;')}" placeholder="Enter company name">
            </div>
            <div class="company-form-group">
              <label class="company-form-label">Address</label>
              <textarea class="company-form-textarea" id="company-address" placeholder="Street address, building, floor">${(company?.address || '').replace(/</g, '&lt;')}</textarea>
            </div>
            <div class="company-form-row">
              <div class="company-form-group">
                <label class="company-form-label">City</label>
                <input type="text" class="company-form-input" id="company-city" value="${(company?.city || '').replace(/"/g, '&quot;')}" placeholder="Enter city">
              </div>
              <div class="company-form-group">
                <label class="company-form-label">Pincode</label>
                <input type="text" class="company-form-input" id="company-pincode" value="${(company?.pincode || '').replace(/"/g, '&quot;')}" placeholder="e.g. 400001">
              </div>
            </div>
            <div class="company-form-row">
              <div class="company-form-group">
                <label class="company-form-label">State</label>
                <select class="company-form-select" id="company-state">
                  <option value="">Select state</option>
                  ${stateOpts}
                </select>
              </div>
              <div class="company-form-group">
                <label class="company-form-label">Phone Number</label>
                <input type="tel" class="company-form-input" id="company-phone" value="${(company?.phone || '').replace(/"/g, '&quot;')}" placeholder="+91 98765 43210">
              </div>
            </div>
            <div class="company-form-group">
              <label class="company-form-label">Email</label>
              <input type="email" class="company-form-input" id="company-email" value="${(company?.email || '').replace(/"/g, '&quot;')}" placeholder="contact@company.com">
            </div>
          </div>
        </div>

        <div class="company-right-col">
          <!-- Tax Information (compact) -->
          <div class="company-card company-card-compact company-card-row-pair">
            <h2 class="company-card-title">Tax Information</h2>
            <div class="company-form-row">
              <div class="company-form-group">
                <label class="company-form-label">GSTIN</label>
                <input type="text" class="company-form-input" id="company-gstin" value="${(company?.gstin || '').replace(/"/g, '&quot;')}" placeholder="22AAAAA0000A1Z5">
                <p class="company-form-hint">Used for GST invoices</p>
              </div>
              <div class="company-form-group">
                <label class="company-form-label">Financial Year</label>
                <select class="company-form-select" id="company-fy">
                  <option value="">Select year</option>
                  ${fyOptions}
                </select>
              </div>
            </div>
          </div>

          <!-- Account Details & QR Code (same row as Business Information) -->
          <div class="company-card company-card-row-pair">
            <h2 class="company-card-title">Account Details &amp; QR Code</h2>
            <div class="company-form-group">
              <label class="company-form-label">Bank Name</label>
              <input type="text" class="company-form-input" id="company-bank-name" value="${(company?.bank_name || '').replace(/"/g, '&quot;')}" placeholder="Bank name">
            </div>
            <div class="company-form-group">
              <label class="company-form-label">Account Holder Name</label>
              <input type="text" class="company-form-input" id="company-account-holder" value="${(company?.account_holder || '').replace(/"/g, '&quot;')}" placeholder="Account holder name">
            </div>
            <div class="company-form-group">
              <label class="company-form-label">Account Number</label>
              <input type="text" class="company-form-input" id="company-account-no" value="${(company?.account_no || '').replace(/"/g, '&quot;')}" placeholder="Account number">
            </div>
            <div class="company-form-group">
              <label class="company-form-label">IFSC Code</label>
              <input type="text" class="company-form-input" id="company-ifsc" value="${(company?.ifsc || '').replace(/"/g, '&quot;')}" placeholder="e.g. SBIN0001234">
            </div>
            <div class="company-form-group">
              <label class="company-form-label">Upload QR Code (for UPI/payments)</label>
              <div id="company-qr-upload-zone" class="company-qr-upload-zone">
                <svg class="company-qr-upload-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z"/></svg>
                <span class="company-qr-upload-text">Upload QR Code</span>
              </div>
              <input type="file" id="company-qr-input" accept="image/*" class="hidden">
              <div id="company-qr-preview-area" class="company-qr-preview-row" style="display:none">
                <img id="company-qr-preview-img" src="" alt="QR" class="company-qr-preview-img">
                <button type="button" class="btn btn-outline btn-sm" id="company-qr-remove">Remove</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="company-settings-footer">
        <button type="button" class="btn btn-ghost" id="company-cancel">Cancel</button>
        <button type="button" class="btn btn-primary" id="company-save" disabled>Save Changes</button>
      </div>
    </div>

    <div id="company-crop-overlay" class="company-crop-overlay hidden">
      <div class="company-crop-modal">
        <h3>Crop Logo</h3>
        <p class="company-crop-hint">Drag the image to position. The square area will be used as your logo.</p>
        <div class="company-crop-container">
          <div class="company-crop-viewport">
            <canvas id="company-crop-canvas"></canvas>
            <div class="company-crop-box" id="company-crop-box"></div>
          </div>
        </div>
        <div class="company-crop-actions">
          <button type="button" class="btn btn-outline" id="company-crop-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="company-crop-apply">Apply</button>
        </div>
      </div>
    </div>
  `;
}

function initCompanyEvents() {
  let isDirty = false;
  const saveBtn = document.getElementById('company-save');
  const cancelBtn = document.getElementById('company-cancel');
  const inputs = document.querySelectorAll('.company-form-input, .company-form-select, .company-form-textarea');

  function setDirty() {
    isDirty = true;
    if (saveBtn) saveBtn.disabled = false;
  }

  inputs.forEach(el => {
    if (!el) return;
    el.addEventListener('input', setDirty);
    el.addEventListener('change', setDirty);
  });

  cancelBtn?.addEventListener('click', () => {
    if (isDirty && confirm('Discard unsaved changes?')) window.navigateTo('company');
    else if (!isDirty) window.navigateTo('dashboard');
  });

  saveBtn?.addEventListener('click', async () => {
    const gstinEl = document.getElementById('company-gstin');
    const gstinVal = (gstinEl?.value || '').trim();
    const gstinCheck = validateGSTIN(gstinVal);
    if (!gstinCheck.valid) {
      window.showSnackbar(gstinCheck.message, 'error');
      gstinEl?.focus();
      return;
    }
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    const cityEl = document.getElementById('company-city');
    const cityVal = cityEl?.value || '';
    const data = {
      name: document.getElementById('company-name')?.value || '',
      address: document.getElementById('company-address')?.value || '',
      city: cityVal || document.getElementById('company-city')?.value || '',
      state: document.getElementById('company-state')?.value || '',
      pincode: document.getElementById('company-pincode')?.value || '',
      gstin: gstinVal ? gstinVal.toUpperCase() : '',
      financialYear: document.getElementById('company-fy')?.value || '',
      phone: document.getElementById('company-phone')?.value || '',
      email: document.getElementById('company-email')?.value || '',
      logoPath: company?.logo_path || '',
      bankName: document.getElementById('company-bank-name')?.value || '',
      accountHolder: document.getElementById('company-account-holder')?.value || '',
      accountNo: document.getElementById('company-account-no')?.value || '',
      ifsc: document.getElementById('company-ifsc')?.value || '',
      qrPath: window._companyQrDataUrl ?? company?.qr_path ?? ''
    };
    await window.ibms.updateCompany({ ...data, companyId: window.currentUser?.companyId });
    window.showSnackbar('Company details saved', 'success');
    window.refreshHeaderCompanyName?.();
    isDirty = false;
    if (saveBtn) saveBtn.disabled = true;
  });

  const gstinInput = document.getElementById('company-gstin');
  gstinInput?.addEventListener('blur', () => {
    const val = (gstinInput.value || '').trim();
    if (!val) return;
    const check = validateGSTIN(val);
    if (!check.valid) {
      window.showSnackbar(check.message, 'error');
    }
  });

  // Logo upload
  const logoZone = document.getElementById('company-logo-upload-zone');
  const logoInput = document.getElementById('company-logo-input');
  const logoPreviewArea = document.getElementById('company-logo-preview-area');
  const logoPreviewImg = document.getElementById('company-logo-preview-img');
  const btnChangeLogo = document.getElementById('company-logo-change');
  const btnRemoveLogo = document.getElementById('company-logo-remove');

  if (logoZone) logoZone.addEventListener('click', () => logoInput?.click());
  logoZone?.addEventListener('dragover', (e) => { e.preventDefault(); logoZone?.classList.add('dragover'); });
  logoZone?.addEventListener('dragleave', () => logoZone?.classList.remove('dragover'));
  logoZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    logoZone?.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file?.type.startsWith('image/')) handleLogoFile(file);
  });
  logoInput?.addEventListener('change', (e) => {
    const file = e.target?.files?.[0];
    if (file) handleLogoFile(file);
    e.target.value = '';
  });

  function handleLogoFile(file) {
    const r = new FileReader();
    r.onload = () => openCropModal(r.result);
    r.readAsDataURL(file);
  }

  btnChangeLogo?.addEventListener('click', () => logoInput?.click());
  btnRemoveLogo?.addEventListener('click', () => handleRemoveLogo());

  function openCropModal(srcDataUrl) {
    const overlay = document.getElementById('company-crop-overlay');
    const canvas = document.getElementById('company-crop-canvas');
    const box = document.getElementById('company-crop-box');
    if (!overlay || !canvas || !box) return;
    overlay.classList.remove('hidden');

    const img = new Image();
    img.onload = () => {
      const size = 200;
      const maxW = 400, maxH = 320;
      let scale = Math.min(maxW / img.width, maxH / img.height, 1);
      let w = img.width * scale, h = img.height * scale;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      let cropX = Math.max(0, (w - size) / 2);
      let cropY = Math.max(0, (h - size) / 2);
      cropX = Math.min(cropX, w - size);
      cropY = Math.min(cropY, h - size);

      box.style.width = size + 'px';
      box.style.height = size + 'px';
      box.style.left = cropX + 'px';
      box.style.top = cropY + 'px';

      let dragging = false, startX, startY, startLeft, startTop;
      box.onmousedown = (e) => {
        e.preventDefault();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startLeft = cropX;
        startTop = cropY;
      };
      overlay.onmousemove = (e) => {
        if (!dragging) return;
        cropX = Math.max(0, Math.min(w - size, startLeft + (e.clientX - startX)));
        cropY = Math.max(0, Math.min(h - size, startTop + (e.clientY - startY)));
        box.style.left = cropX + 'px';
        box.style.top = cropY + 'px';
      };
      overlay.onmouseup = overlay.onmouseleave = () => { dragging = false; };

      document.getElementById('company-crop-apply').onclick = () => {
        const out = document.createElement('canvas');
        out.width = out.height = size;
        const octx = out.getContext('2d');
        const srcScale = img.width / w;
        octx.drawImage(img, cropX * srcScale, cropY * srcScale, size * srcScale, size * srcScale, 0, 0, size, size);
        const dataUrl = out.toDataURL('image/png');
        applyCroppedLogo(dataUrl);
        overlay.classList.add('hidden');
        setDirty();
      };
    };
    img.src = srcDataUrl;
  }

  document.getElementById('company-crop-cancel')?.addEventListener('click', () => {
    document.getElementById('company-crop-overlay')?.classList.add('hidden');
  });
  document.getElementById('company-crop-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'company-crop-overlay') e.target.classList.add('hidden');
  });

  async function applyCroppedLogo(dataUrl) {
    const company = await window.ibms.getCompany(window.currentUser?.companyId);
    const data = {
      name: company?.name || '',
      address: company?.address || '',
      city: company?.city || '',
      state: company?.state || '',
      pincode: company?.pincode || '',
      gstin: company?.gstin || '',
      phone: company?.phone || '',
      email: company?.email || '',
      financialYear: company?.financial_year || '',
      logoPath: dataUrl
    };
    await window.ibms.updateCompany({ ...data, companyId: window.currentUser?.companyId });
    if (logoPreviewImg) logoPreviewImg.src = dataUrl;
    if (logoPreviewArea) logoPreviewArea.style.display = 'flex';
    if (logoZone) logoZone.style.display = 'none';
    window.showSnackbar('Logo saved', 'success');
    window.refreshHeaderAvatar?.();
  }

  async function handleRemoveLogo() {
    const c = await window.ibms.getCompany(window.currentUser?.companyId);
    const d = {
      name: c?.name || '', address: c?.address || '', city: c?.city || '', state: c?.state || '',
      pincode: c?.pincode || '', gstin: c?.gstin || '', phone: c?.phone || '', email: c?.email || '',
      financialYear: c?.financial_year || '', logoPath: '', companyId: window.currentUser?.companyId
    };
    await window.ibms.updateCompany(d);
    if (logoPreviewArea) logoPreviewArea.style.display = 'none';
    if (logoZone) logoZone.style.display = 'block';
    window.showSnackbar('Logo removed', 'success');
    window.refreshHeaderAvatar?.();
    setDirty();
  }

  // Show/hide logo zone vs preview based on initial state
  if (logoPreviewArea?.style.display === 'flex' && logoZone) logoZone.style.display = 'none';

  // QR upload (Account Details card)
  const qrZone = document.getElementById('company-qr-upload-zone');
  const qrInput = document.getElementById('company-qr-input');
  const qrPreviewArea = document.getElementById('company-qr-preview-area');
  const qrPreviewImg = document.getElementById('company-qr-preview-img');
  const qrRemoveBtn = document.getElementById('company-qr-remove');
  if (qrZone) qrZone.addEventListener('click', () => qrInput?.click());
  qrInput?.addEventListener('change', (e) => {
    const file = e.target?.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const r = new FileReader();
    r.onload = () => {
      window._companyQrDataUrl = r.result;
      if (qrPreviewImg) qrPreviewImg.src = r.result;
      if (qrPreviewArea) qrPreviewArea.style.display = 'flex';
      if (qrZone) qrZone.style.display = 'none';
      setDirty();
    };
    r.readAsDataURL(file);
    e.target.value = '';
  });
  qrRemoveBtn?.addEventListener('click', () => {
    window._companyQrDataUrl = '';
    if (qrPreviewImg) qrPreviewImg.src = '';
    if (qrPreviewArea) qrPreviewArea.style.display = 'none';
    if (qrZone) qrZone.style.display = 'flex';
    if (qrInput) qrInput.value = '';
    setDirty();
  });
  // Load existing QR for preview and for save
  window.ibms.getCompany(window.currentUser?.companyId).then(company => {
    if (company?.qr_path) {
      window._companyQrDataUrl = company.qr_path;
      if (qrPreviewImg) qrPreviewImg.src = company.qr_path;
      if (qrPreviewArea) qrPreviewArea.style.display = 'flex';
      if (qrZone) qrZone.style.display = 'none';
    }
    if (saveBtn && !isDirty) saveBtn.setAttribute('disabled', 'disabled');
  });

  setTimeout(() => {
    if (saveBtn && !isDirty) saveBtn.setAttribute('disabled', 'disabled');
  }, 100);
}
