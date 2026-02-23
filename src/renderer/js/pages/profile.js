/**
 * Staff/User Profile - For staff and admin to view and edit their own profile
 */

function getInitials(fullName, username) {
  if (fullName && fullName.trim()) {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (fullName[0] || '').toUpperCase();
  }
  return (username || '?').slice(0, 2).toUpperCase();
}

async function renderProfile() {
  const userId = window.currentUser?.id;
  if (!userId) return '<p class="error">Please log in to view your profile.</p>';

  const profile = await window.ibms.getUserProfile(userId);
  if (!profile) return '<p class="error">Profile not found.</p>';

  const isAdmin = (profile.role || '').toUpperCase() === 'ADMIN';
  const idLabel = isAdmin ? 'Admin ID' : 'Staff ID';
  const idValue = profile.user_code || (isAdmin ? 'ADM-' + String(profile.id).padStart(6, '0') : 'STAFF-' + String(profile.id).padStart(6, '0'));

  const photoSrc = profile.profile_picture?.startsWith('data:')
    ? profile.profile_picture
    : (profile.profile_picture ? await window.ibms.getLogoAsBase64(profile.profile_picture) : null);

  return `
    <div class="profile-page">
      <div class="profile-header">
        <h1 class="profile-title">My Profile</h1>
        <p class="profile-subtitle">${isAdmin ? 'Administrator' : 'Staff'} profile and contact details</p>
      </div>

      <div class="profile-card">
        <div class="profile-top-row">
          <div class="profile-photo-section">
            <div class="profile-photo-wrap" id="profile-photo-wrap">
              ${photoSrc
                ? `<img id="profile-photo-img" src="${photoSrc.replace(/"/g, '&quot;')}" alt="Profile" class="profile-photo-img">`
                : `<div id="profile-photo-placeholder" class="profile-photo-placeholder">${getInitials(profile.full_name, profile.username)}</div>`
              }
            </div>
            <input type="file" id="profile-photo-input" accept="image/*" class="hidden">
            <div class="profile-photo-btns">
              <button type="button" class="profile-photo-btn profile-photo-remove ${photoSrc ? '' : 'hidden'}" id="profile-photo-remove">Remove</button>
              <button type="button" class="profile-photo-btn" id="profile-photo-upload">Upload Photo</button>
            </div>
          </div>
          <div class="profile-id-badge">
            <span class="profile-id-label">${idLabel}</span>
            <span class="profile-id-value">${(idValue || '').replace(/</g, '&lt;')}</span>
          </div>
        </div>

        <div class="profile-fields">
          <div class="profile-field-row">
            <label class="profile-label">Full Name</label>
            <input type="text" class="profile-input" id="profile-fullname" value="${(profile.full_name || '').replace(/"/g, '&quot;')}" placeholder="Your full name">
          </div>
          <div class="profile-field-row">
            <label class="profile-label">Username</label>
            <input type="text" class="profile-input profile-input-readonly" value="${(profile.username || '').replace(/"/g, '&quot;')}" readonly>
          </div>
          <div class="profile-field-row">
            <label class="profile-label">Phone</label>
            <input type="tel" class="profile-input" id="profile-phone" value="${(profile.phone || '').replace(/"/g, '&quot;')}" placeholder="Phone number">
          </div>
          <div class="profile-field-row">
            <label class="profile-label">Email</label>
            <input type="email" class="profile-input" id="profile-email" value="${(profile.email || '').replace(/"/g, '&quot;')}" placeholder="Email address">
          </div>
          <div class="profile-actions">
            <button type="button" class="btn btn-primary" id="profile-save">Save Changes</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function initProfileEvents() {
  const photoWrap = document.getElementById('profile-photo-wrap');
  const photoInput = document.getElementById('profile-photo-input');
  const photoUploadBtn = document.getElementById('profile-photo-upload');
  const photoRemoveBtn = document.getElementById('profile-photo-remove');
  const saveBtn = document.getElementById('profile-save');

  let _profilePictureData = undefined;

  photoUploadBtn?.addEventListener('click', () => photoInput?.click());
  photoInput?.addEventListener('change', (e) => {
    const file = e.target?.files?.[0];
    if (file?.type.startsWith('image/')) {
      const r = new FileReader();
      r.onload = () => {
        _profilePictureData = r.result;
        const img = photoWrap?.querySelector('.profile-photo-img');
        const placeholder = photoWrap?.querySelector('.profile-photo-placeholder');
        if (img) {
          img.src = r.result;
          img.style.display = '';
        } else {
          if (placeholder) placeholder.remove();
          const newImg = document.createElement('img');
          newImg.id = 'profile-photo-img';
          newImg.className = 'profile-photo-img';
          newImg.src = r.result;
          newImg.alt = 'Profile';
          photoWrap?.appendChild(newImg);
        }
        photoRemoveBtn?.classList.remove('hidden');
      };
      r.readAsDataURL(file);
    }
    e.target.value = '';
  });

  photoRemoveBtn?.addEventListener('click', () => {
    _profilePictureData = null;
    const img = photoWrap?.querySelector('.profile-photo-img');
    const placeholder = photoWrap?.querySelector('.profile-photo-placeholder');
    const profile = window.currentUser;
    if (img) img.remove();
    if (!placeholder) {
      const div = document.createElement('div');
      div.id = 'profile-photo-placeholder';
      div.className = 'profile-photo-placeholder';
      div.textContent = getInitials(profile?.fullName || profile?.full_name, profile?.username);
      photoWrap?.appendChild(div);
    }
    photoRemoveBtn?.classList.add('hidden');
  });

  saveBtn?.addEventListener('click', async () => {
    const userId = window.currentUser?.id;
    if (!userId) return;
    let profilePicture = null;
    if (_profilePictureData !== undefined) {
      profilePicture = _profilePictureData;
    } else {
      const profile = await window.ibms.getUserProfile(userId);
      profilePicture = profile?.profile_picture || null;
    }
    const data = {
      fullName: document.getElementById('profile-fullname')?.value?.trim() || '',
      phone: document.getElementById('profile-phone')?.value?.trim() || '',
      email: document.getElementById('profile-email')?.value?.trim() || '',
      profilePicture
    };
    const r = await window.ibms.updateUserProfile(userId, data);
    if (r?.success) {
      window.showSnackbar('Profile updated', 'success');
      window.currentUser = { ...window.currentUser, fullName: data.fullName };
      window.refreshHeaderAvatar?.();
    } else {
      window.showSnackbar(r?.error || 'Update failed', 'error');
    }
  });
}
