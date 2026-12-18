const WHATSAPP_NUMBER = '919356902498';
const WHATSAPP_DISPLAY = '9356902498';
const ADMIN_SESSION_KEY = 'npl2027_admin_logged_in';
// Player registration closes at the end of 28 December 2026 (IST)
const REGISTRATION_CLOSE_ISO = '2026-12-28T23:59:59+05:30';
const REGISTRATION_CLOSE_MS = new Date(REGISTRATION_CLOSE_ISO).getTime();

function isRegistrationClosed() {
  return Date.now() > REGISTRATION_CLOSE_MS;
}

// SHA-256 digests of admin credentials (no plain-text password stored in HTML/JS)
const ADMIN_USER_SHA256 = 'a436b943fc6c61a9409f3b8f1cbaa1184a486e9b70298a921451109e01f51e88';
const ADMIN_PASS_SHA256 = 'b4fbddca9c706128e10822d4bf440590f5a46420a10531aa80fdc743ccf8d615';

// Known Kinwat Taluka pincodes (431801..431813 & Nanded border 431721/431722)
const KINWAT_PINCODES = new Set([
  '431801',
  '431802',
  '431803',
  '431804',
  '431805',
  '431806',
  '431807',
  '431808',
  '431809',
  '431810',
  '431811',
  '431812',
  '431813',
  '431721',
  '431722',
]);

// Pure-JS SHA-256 so admin auth works identically on file://, http://localhost, and https://
function sha256HexSync(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words = [];
  const asciiBitLength = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
}

function cleanText(val, max = 100) {
  return String(val || '').trim().replace(/\s+/g, ' ').slice(0, max);
}

function sanitizeMobile(val) {
  const digits = String(val || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function formatDate(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

// ==================== DOM REFERENCES ====================
const dashboardView = document.getElementById('dashboard-view');
const adminView = document.getElementById('admin-view');
const navHomeBrand = document.getElementById('nav-home-brand');
const navDashboardBtn = document.getElementById('nav-dashboard-btn');
const navAdminBtn = document.getElementById('nav-admin-btn');
const adminLogoutBtn = document.getElementById('admin-logout-btn');

const form = document.getElementById('registration-form');
const formAlert = document.getElementById('form-alert');
const submitBtn = document.getElementById('submit-btn');
const regDeadlineBanner = document.getElementById('reg-deadline-banner');
const regDeadlineText = document.getElementById('reg-deadline-text');
const regCountdownBadge = document.getElementById('reg-countdown-badge');
const notEligibleBanner = document.getElementById('not-eligible-banner');
const choiceKinwat = document.getElementById('choice-kinwat');
const choiceOther = document.getElementById('choice-other');
const kinwatConfirm = document.getElementById('kinwatConfirm');
const talukaRadios = document.querySelectorAll('input[name="talukaOption"]');

const playerPhotoInput = document.getElementById('playerPhotoInput');
const playerPhotoPreview = document.getElementById('playerPhotoPreview');
const playerPhotoName = document.getElementById('playerPhotoName');

const aadhaarInput = document.getElementById('aadhaarNumber');
const aadhaarLiveStatus = document.getElementById('aadhaar-live-status');
const aadhaarFrontInput = document.getElementById('aadhaarFrontInput');
const aadhaarFrontPreview = document.getElementById('aadhaarFrontPreview');
const aadhaarFrontName = document.getElementById('aadhaarFrontName');
const aadhaarBackInput = document.getElementById('aadhaarBackInput');
const aadhaarBackPreview = document.getElementById('aadhaarBackPreview');
const aadhaarBackName = document.getElementById('aadhaarBackName');

const successModal = document.getElementById('success-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const openAdminFromModalBtn = document.getElementById('open-admin-from-modal-btn');
const receiptDetails = document.getElementById('receipt-details');
const modalPlayerPhotoWrap = document.getElementById('modal-player-photo-wrap');
const modalPlayerPhotoImg = document.getElementById('modal-player-photo-img');
const sendWhatsappBtn = document.getElementById('send-whatsapp-btn');
const shareNativeBtn = document.getElementById('share-native-btn');
const clipboardHint = document.getElementById('clipboard-hint');

// Admin DOM
const adminLoginBox = document.getElementById('admin-login-box');
const adminDashboard = document.getElementById('admin-dashboard');
const loginForm = document.getElementById('login-form');
const loginAlert = document.getElementById('login-alert');
const admAddPlayerBtn = document.getElementById('adm-add-player-btn');
const searchInput = document.getElementById('search-input');
const statusFilter = document.getElementById('status-filter');
const roleFilter = document.getElementById('role-filter');
const resultCount = document.getElementById('result-count');
const playersQuickGrid = document.getElementById('players-quick-grid');
const adminQuickSection = document.getElementById('admin-quick-section');
const adminTableWrap = document.getElementById('admin-table-wrap');
const adminLiveToast = document.getElementById('admin-live-toast');
const viewToggleButtons = document.querySelectorAll('[data-adm-view]');
const playersTbody = document.getElementById('players-tbody');

// Admin Detail & Add/Edit Modals
const playerDetailModal = document.getElementById('player-detail-modal');
const detailModalTitle = document.getElementById('detail-modal-title');
const detailModalStatus = document.getElementById('detail-modal-status');
const detailModalGrid = document.getElementById('detail-modal-grid');
const detailModalDocs = document.getElementById('detail-modal-docs');
const detailModalActions = document.getElementById('detail-modal-actions');
const closeDetailModalBtn = document.getElementById('close-detail-modal-btn');

const adminPlayerModal = document.getElementById('admin-player-modal');
const admPlayerModalTitle = document.getElementById('adm-player-modal-title');
const closeAdmPlayerModal = document.getElementById('close-adm-player-modal');
const admPlayerAlert = document.getElementById('adm-player-alert');
const adminPlayerForm = document.getElementById('admin-player-form');
const admPlayerSubmitBtn = document.getElementById('adm-player-submit-btn');
const admAadhaarInput = document.getElementById('admAadhaar');
const admAadhaarStatus = document.getElementById('adm-aadhaar-status');
const admPhotoInput = document.getElementById('admPhotoInput');
const admPhotoPreview = document.getElementById('admPhotoPreview');
const admPhotoName = document.getElementById('admPhotoName');
const admFrontInput = document.getElementById('admFrontInput');
const admFrontPreview = document.getElementById('admFrontPreview');
const admFrontName = document.getElementById('admFrontName');
const admBackInput = document.getElementById('admBackInput');
const admBackPreview = document.getElementById('admBackPreview');
const admBackName = document.getElementById('admBackName');

const imageModal = document.getElementById('image-modal');
const imgModalTitle = document.getElementById('img-modal-title');
const imgModalPreview = document.getElementById('img-modal-preview');
const imgModalDownload = document.getElementById('img-modal-download');
const closeImgModal = document.getElementById('close-img-modal');

let uploadedPlayerPhoto = null;
let uploadedPlayerPhotoRawFile = null;
let uploadedAadhaarFront = null;
let uploadedAadhaarBack = null;
let uploadedPaymentScreenshot = null;
let lastRegistration = null;
let cachedRegistrations = [];
let adminDisplayMode = 'both';
let latestSyncedRegId = null;
let liveToastTimer = null;
let editingRegId = null;
let currentDetailRegId = null;
let admUploadedPhoto = null;
let admUploadedFront = null;
let admUploadedBack = null;

// ==================== VIEW ROUTING ====================
function isAdminLoggedIn() {
  if (NPLStorage.isRemoteMode()) {
    return Boolean(NPLStorage.getAdminToken());
  }
  return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
}

function showView(viewName) {
  const showAdmin = viewName === 'admin';
  dashboardView.classList.toggle('hidden', showAdmin);
  adminView.classList.toggle('hidden', !showAdmin);

  navDashboardBtn.className = showAdmin ? 'btn btn-outline btn-sm' : 'btn btn-gold btn-sm';
  navAdminBtn.className = showAdmin ? 'btn btn-gold btn-sm' : 'btn btn-outline btn-sm';

  if (showAdmin) {
    window.location.hash = 'admin';
    renderAdminState();
  } else {
    if (window.location.hash === '#admin') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    refreshPublicStats();
  }
}

navHomeBrand.addEventListener('click', () => showView('dashboard'));
navDashboardBtn.addEventListener('click', () => showView('dashboard'));
navAdminBtn.addEventListener('click', () => showView('admin'));

// ==================== PUBLIC STATS & ELIGIBILITY ====================
async function refreshPublicStats() {
  try {
    const stats = await NPLStorage.getPublicStats();
    const el = document.getElementById('stat-total-players');
    if (el) {
      el.textContent = `${stats.activeCount} / 300`;
      el.style.color = stats.isFull ? '#fca5a5' : '#86efac';
    }
    // Lock the registration form if 300 players reached
    const submitBtn = document.getElementById('submit-btn');
    const fullBanner = document.getElementById('reg-full-banner');
    if (stats.isFull) {
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '🚫 Registration Full (300/300)'; }
      if (fullBanner) fullBanner.classList.remove('hidden');
    } else {
      if (fullBanner) fullBanner.classList.add('hidden');
    }
  } catch {
    // Ignore transient network errors on stats refresh
  }
}

function getSelectedTaluka() {
  const checked = document.querySelector('input[name="talukaOption"]:checked');
  return checked ? checked.value : 'Kinwat';
}

function formatCountdown(msRemaining) {
  if (msRemaining <= 0) return 'CLOSED (28 Dec 2026)';
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  parts.push(`${String(hours).padStart(2, '0')}h`);
  parts.push(`${String(mins).padStart(2, '0')}m`);
  parts.push(`${String(secs).padStart(2, '0')}s`);
  return `${parts.join(' ')} remaining`;
}

let lastClosedState = null;

function updateRegistrationDeadlineUI() {
  const closed = isRegistrationClosed();

  if (lastClosedState !== closed) {
    lastClosedState = closed;
    regDeadlineBanner.classList.toggle('is-closed', closed);
    form.classList.toggle('form-closed', closed);

    const controls = form.querySelectorAll('input, select, textarea, button');
    controls.forEach((ctrl) => {
      if (ctrl === submitBtn) return;
      ctrl.disabled = closed;
    });

    regDeadlineText.innerHTML = closed
      ? '🔒 <strong>Registration Closed:</strong> Player registration for NPL 2027 closed on <strong>28 December 2026</strong>.'
      : '⏰ <strong>Registration Closing Date:</strong> Player registration closes on <strong>28 December 2026 (11:59 PM IST)</strong>.';
  }

  regCountdownBadge.textContent = closed
    ? 'CLOSED (28 Dec 2026)'
    : formatCountdown(REGISTRATION_CLOSE_MS - Date.now());
}

function updateEligibilityUI() {
  updateRegistrationDeadlineUI();

  if (isRegistrationClosed()) {
    submitBtn.disabled = true;
    submitBtn.textContent = '🔒 Registration Closed (28 Dec 2026)';
    return;
  }

  const taluka = getSelectedTaluka();
  const isKinwat = taluka === 'Kinwat';

  choiceKinwat.classList.toggle('active-eligible', isKinwat);
  choiceOther.classList.toggle('active-ineligible', !isKinwat);
  notEligibleBanner.classList.toggle('hidden', isKinwat);

  const canSubmit = isKinwat && kinwatConfirm.checked;
  submitBtn.disabled = !canSubmit;

  if (!isKinwat) {
    submitBtn.textContent = '❌ Not Eligible (Kinwat Taluka Only)';
  } else if (!kinwatConfirm.checked) {
    submitBtn.textContent = 'Confirm Kinwat & Aadhaar Declaration Above';
  } else {
    submitBtn.textContent = '✅ Register Player & Save';
  }
}

function showFormAlert(message, type = 'error') {
  formAlert.textContent = message;
  formAlert.className = `alert ${type === 'success' ? 'alert-success' : 'alert-error'}`;
  formAlert.classList.remove('hidden');
  formAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearFormAlert() {
  formAlert.classList.add('hidden');
  formAlert.textContent = '';
}

talukaRadios.forEach((r) => r.addEventListener('change', updateEligibilityUI));
kinwatConfirm.addEventListener('change', updateEligibilityUI);

// ==================== AADHAAR LIVE VALIDATION ====================
aadhaarInput.addEventListener('input', () => {
  const formatted = AadhaarValidator.formatAadhaarNumber(aadhaarInput.value);
  aadhaarInput.value = formatted;
  const digits = AadhaarValidator.cleanAadhaarNumber(formatted);

  if (digits.length === 0) {
    aadhaarLiveStatus.className = 'hidden';
    aadhaarLiveStatus.textContent = '';
    return;
  }

  if (digits.length < 12) {
    aadhaarLiveStatus.className = 'aadhaar-status-pill aadhaar-status-err';
    aadhaarLiveStatus.textContent = `Enter ${12 - digits.length} more digit(s)...`;
    return;
  }

  const check = AadhaarValidator.validateAadhaarNumber(digits);
  if (check.valid) {
    aadhaarLiveStatus.className = 'aadhaar-status-pill aadhaar-status-ok';
    aadhaarLiveStatus.textContent = '✅ Aadhaar Number Verified (Valid UIDAI Verhoeff Checksum)';
  } else {
    aadhaarLiveStatus.className = 'aadhaar-status-pill aadhaar-status-err';
    aadhaarLiveStatus.textContent = `❌ ${check.error}`;
  }
});

// ==================== DOCUMENT UPLOADS ====================
async function handleImageUpload(inputEl, previewEl, nameEl, label, onLoaded, options = {}, onError = showFormAlert) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  try {
    if (onError === showFormAlert) clearFormAlert();
    else if (onError === showAdmPlayerAlert) clearAdmPlayerAlert();
    nameEl.textContent = 'Verifying image quality...';
    const processed = await AadhaarValidator.processAndValidateImage(file, label, options);
    previewEl.src = processed.dataUrl;
    previewEl.classList.remove('hidden');
    nameEl.textContent = `✅ Verified: ${file.name} (${processed.width}×${processed.height})`;
    onLoaded(processed, file);
  } catch (err) {
    inputEl.value = '';
    previewEl.classList.add('hidden');
    nameEl.textContent = '';
    onLoaded(null, null);
    onError(err.message);
  }
}

playerPhotoInput.addEventListener('change', () => {
  handleImageUpload(
    playerPhotoInput,
    playerPhotoPreview,
    playerPhotoName,
    'Player Photo',
    (processed, rawFile) => {
      uploadedPlayerPhoto = processed;
      uploadedPlayerPhotoRawFile = rawFile;
    },
    { minLong: 200, minShort: 160 }
  );
});

aadhaarFrontInput.addEventListener('change', () => {
  handleImageUpload(
    aadhaarFrontInput,
    aadhaarFrontPreview,
    aadhaarFrontName,
    'Aadhaar Card Front Photo',
    (processed) => {
      uploadedAadhaarFront = processed;
    }
  );
});

aadhaarBackInput.addEventListener('change', () => {
  handleImageUpload(
    aadhaarBackInput,
    aadhaarBackPreview,
    aadhaarBackName,
    'Aadhaar Card Back Photo',
    (processed) => {
      uploadedAadhaarBack = processed;
    }
  );
});

const paymentScreenshotInput = document.getElementById('paymentScreenshotInput');
const paymentScreenshotPreview = document.getElementById('paymentScreenshotPreview');
const paymentScreenshotName = document.getElementById('paymentScreenshotName');

paymentScreenshotInput.addEventListener('change', () => {
  handleImageUpload(
    paymentScreenshotInput,
    paymentScreenshotPreview,
    paymentScreenshotName,
    'Payment Screenshot',
    (processed) => {
      uploadedPaymentScreenshot = processed;
    },
    { minLong: 100, minShort: 100 }
  );
});

// ==================== REGISTRATION SUBMISSION ====================
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFormAlert();

  if (isRegistrationClosed()) {
    updateEligibilityUI();
    showFormAlert('Registration Closed: NPL 2027 player registration closed on 28 December 2026.');
    return;
  }

  if (getSelectedTaluka() !== 'Kinwat' || !kinwatConfirm.checked) {
    showFormAlert('Not Eligible: Only players affiliated to Kinwat Taluka can register for NPL 2027.');
    return;
  }

  const fullName = cleanText(document.getElementById('fullName').value, 80);
  const mobile = sanitizeMobile(document.getElementById('mobile').value);
  const age = Number(document.getElementById('age').value);
  const pincode = cleanText(document.getElementById('pincode').value, 6);
  const villageOrWard = cleanText(document.getElementById('villageOrWard').value, 80);
  const affiliatedClub = cleanText(document.getElementById('affiliatedClub').value, 80);
  const playingRole = document.getElementById('playingRole').value;
  const tshirtSize = document.getElementById('tshirtSize').value;
  const battingStyle = document.getElementById('battingStyle').value;
  const bowlingStyle = document.getElementById('bowlingStyle').value;

  if (fullName.length < 2) {
    return showFormAlert('Please enter the player full name as per Aadhaar Card.');
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return showFormAlert('Please enter a valid 10-digit WhatsApp / Mobile number.');
  }
  if (!Number.isInteger(age) || age < 12 || age > 60) {
    return showFormAlert('Player age must be between 12 and 60 years.');
  }
  if (!/^\d{6}$/.test(pincode) || !KINWAT_PINCODES.has(pincode)) {
    return showFormAlert(
      'Not Eligible Pincode: Please enter a valid Kinwat Taluka pincode (e.g. 431804 Kinwat, 431803 Islapur, 431805 Bodhadi, 431806 Mandvi, 431811 Sarkhani).'
    );
  }
  if (villageOrWard.length < 2) {
    return showFormAlert('Please enter your Village / Ward / Nagar in Kinwat Taluka.');
  }
  if (affiliatedClub.length < 2) {
    return showFormAlert('Please enter your Kinwat Club / Team / Ward affiliation.');
  }
  if (!uploadedPlayerPhoto) {
    return showFormAlert('Please upload a clear Player Photo.');
  }

  if (!uploadedPaymentScreenshot) {
    return showFormAlert('Please upload your ₹300 PhonePe / UPI payment screenshot.');
  }

  // Strict Aadhaar validation (Verhoeff + Front & Back images + Duplicate checks)
  const aadhaarCheck = AadhaarValidator.validateAadhaarNumber(aadhaarInput.value);
  if (!aadhaarCheck.valid) {
    return showFormAlert(aadhaarCheck.error);
  }
  if (!uploadedAadhaarFront) {
    return showFormAlert('Please upload a clear photo of your Aadhaar Card FRONT side.');
  }
  if (!uploadedAadhaarBack) {
    return showFormAlert('Please upload a clear photo of your Aadhaar Card BACK side (showing Kinwat address).');
  }
  if (uploadedAadhaarFront.hash === uploadedAadhaarBack.hash) {
    return showFormAlert('Aadhaar Front and Back photos cannot be the exact same image. Upload both sides of your Aadhaar Card.');
  }

  if (!playingRole) return showFormAlert('Please select a playing role.');
  if (!tshirtSize) return showFormAlert('Please select a Jersey / T-Shirt size.');
  if (
    uploadedPlayerPhoto.hash === uploadedAadhaarFront.hash ||
    uploadedPlayerPhoto.hash === uploadedAadhaarBack.hash
  ) {
    return showFormAlert(
      'Player Photo cannot be the same image as your Aadhaar Card. Please upload your own photo.'
    );
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Verifying & Saving...';

  try {
    if (!NPLStorage.isRemoteMode()) {
      const existing = await NPLStorage.getAllRegistrations();
      const activeRows = existing.filter((r) => r.status !== 'Rejected');

      const dupMobile = activeRows.find((r) => r.mobile === mobile);
      if (dupMobile) {
        showFormAlert(`Mobile number ${mobile} is already registered (${dupMobile.regId}).`);
        return;
      }

      const dupAadhaar = activeRows.find((r) => r.aadhaarDigits === aadhaarCheck.digits);
      if (dupAadhaar) {
        showFormAlert(
          `Duplicate Aadhaar Blocked: Aadhaar number ${aadhaarCheck.masked} is already registered under ${dupAadhaar.regId}.`
        );
        return;
      }

      const dupDoc = activeRows.find(
        (r) =>
          r.aadhaarFrontHash === uploadedAadhaarFront.hash ||
          r.aadhaarBackHash === uploadedAadhaarBack.hash ||
          r.aadhaarFrontHash === uploadedAadhaarBack.hash ||
          r.aadhaarBackHash === uploadedAadhaarFront.hash
      );
      if (dupDoc) {
        showFormAlert(
          `Duplicate Aadhaar Document Blocked: This Aadhaar card photo was already used in ${dupDoc.regId}. Fake or reused Aadhaar cards are not allowed.`
        );
        return;
      }
    }

    const payload = {
      fullName,
      mobile,
      age,
      taluka: 'Kinwat',
      eligible: true,
      pincode,
      villageOrWard,
      affiliatedClub,
      playerPhotoDataUrl: uploadedPlayerPhoto.dataUrl,
      playerPhotoThumbDataUrl: uploadedPlayerPhoto.thumbDataUrl || uploadedPlayerPhoto.dataUrl,
      playerPhotoHash: uploadedPlayerPhoto.hash,
      aadhaarDigits: aadhaarCheck.digits,
      aadhaarFormatted: aadhaarCheck.formatted,
      aadhaarMasked: aadhaarCheck.masked,
      aadhaarVerhoeffValid: true,
      aadhaarFrontDataUrl: uploadedAadhaarFront.dataUrl,
      aadhaarFrontThumbDataUrl: uploadedAadhaarFront.thumbDataUrl || uploadedAadhaarFront.dataUrl,
      aadhaarFrontHash: uploadedAadhaarFront.hash,
      aadhaarBackDataUrl: uploadedAadhaarBack.dataUrl,
      aadhaarBackThumbDataUrl: uploadedAadhaarBack.thumbDataUrl || uploadedAadhaarBack.dataUrl,
      aadhaarBackHash: uploadedAadhaarBack.hash,
      paymentScreenshotDataUrl: uploadedPaymentScreenshot.dataUrl,
      paymentScreenshotThumbDataUrl: uploadedPaymentScreenshot.thumbDataUrl || uploadedPaymentScreenshot.dataUrl,
      paymentScreenshotHash: uploadedPaymentScreenshot.hash,
      playingRole,
      tshirtSize,
      battingStyle,
      bowlingStyle,
      whatsappContact: WHATSAPP_DISPLAY,
      whatsappSent: false,
      whatsappSentAt: null,
    };

    const record = await NPLStorage.createPublicRegistration(payload);

    const savedRawPhotoFile = uploadedPlayerPhotoRawFile;

    form.reset();
    document.querySelector('input[name="talukaOption"][value="Kinwat"]').checked = true;
    kinwatConfirm.checked = true;
    aadhaarLiveStatus.className = 'hidden';
    playerPhotoPreview.classList.add('hidden');
    aadhaarFrontPreview.classList.add('hidden');
    aadhaarBackPreview.classList.add('hidden');
    playerPhotoName.textContent = '';
    aadhaarFrontName.textContent = '';
    aadhaarBackName.textContent = '';
    uploadedPlayerPhoto = null;
    uploadedPlayerPhotoRawFile = null;
    uploadedAadhaarFront = null;
    uploadedAadhaarBack = null;
    uploadedPaymentScreenshot = null;

    await refreshPublicStats();
    openSuccessModal(record, savedRawPhotoFile);
    await autoTakeToWhatsApp(record);
  } catch (err) {
    showFormAlert(err.message || 'Could not save registration.');
  } finally {
    updateEligibilityUI();
  }
});

// ==================== WHATSAPP CONFIRMATION MODAL ====================
function buildWhatsAppMessage(reg) {
  return [
    '*NPL 2027 - Player Registration (Auto-Fetched)*',
    `Reg ID: ${reg.regId}`,
    `Player Name: ${reg.fullName}`,
    `Mobile: ${reg.mobile}`,
    `Age: ${reg.age} yrs`,
    `Taluka: ${reg.taluka} (Pincode ${reg.pincode})`,
    `Village/Ward: ${reg.villageOrWard}`,
    `Club/Affiliation: ${reg.affiliatedClub}`,
    `Player Photo: ${reg.playerPhotoDataUrl ? 'Uploaded & Saved' : 'Not Uploaded'}`,
    `Aadhaar: ${reg.aadhaarVerhoeffValid ? `${reg.aadhaarMasked} (Verhoeff Verified)` : reg.aadhaarMasked || 'Admin Entry'}`,
    `Playing Role: ${reg.playingRole} | Kit: ${reg.tshirtSize}`,
    `Batting/Bowling: ${reg.battingStyle} / ${reg.bowlingStyle}`,
    `Payment (₹300): ${reg.paymentScreenshotDataUrl ? '✅ Screenshot Uploaded & Saved' : '❌ Not Uploaded'}`,
    `Registered At: ${formatDate(reg.createdAt)}`,
  ].join('\n');
}

function buildWhatsAppUrl(reg) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildWhatsAppMessage(reg))}`;
}

async function autoTakeToWhatsApp(reg) {
  const waUrl = buildWhatsAppUrl(reg);

  try {
    await NPLStorage.markWhatsappSent(reg.regId);
  } catch {
    // Non-blocking
  }

  const opened = window.open(waUrl, '_blank', 'noopener');
  if (opened) {
    clipboardHint.textContent =
      '🚀 Redirected to WhatsApp (+91 9356902498) with all player details ready to send!';
  } else {
    clipboardHint.textContent =
      '✅ All details fetched! Click the green WhatsApp button below to open +91 9356902498 and send your registration.';
  }
  clipboardHint.className = 'alert alert-success';
  clipboardHint.classList.remove('hidden');
}

function openSuccessModal(reg, rawPhotoFile) {
  lastRegistration = reg;

  receiptDetails.innerHTML = `
    <div>
      <div class="receipt-label">Registration ID</div>
      <div class="receipt-val" style="color: var(--gold-bright);">${escapeHtml(reg.regId)}</div>
    </div>
    <div>
      <div class="receipt-label">Taluka &amp; Pincode</div>
      <div class="receipt-val" style="color: #86efac;">${escapeHtml(reg.taluka)} (${escapeHtml(reg.pincode)})</div>
    </div>
    <div>
      <div class="receipt-label">Player Name</div>
      <div class="receipt-val">${escapeHtml(reg.fullName)}</div>
    </div>
    <div>
      <div class="receipt-label">Mobile Number</div>
      <div class="receipt-val" style="color: #86efac;">📱 ${escapeHtml(reg.mobile)}</div>
    </div>
    <div>
      <div class="receipt-label">Aadhaar Status</div>
      <div class="receipt-val" style="color: #86efac;">${escapeHtml(reg.aadhaarMasked)} (Verified)</div>
    </div>
    <div>
      <div class="receipt-label">Village / Club</div>
      <div class="receipt-val">${escapeHtml(reg.villageOrWard)} • ${escapeHtml(reg.affiliatedClub)}</div>
    </div>
    <div>
      <div class="receipt-label">Role &amp; Kit</div>
      <div class="receipt-val">${escapeHtml(reg.playingRole)} (${escapeHtml(reg.tshirtSize)})</div>
    </div>
    <div>
      <div class="receipt-label">Batting / Bowling</div>
      <div class="receipt-val">${escapeHtml(reg.battingStyle)} / ${escapeHtml(reg.bowlingStyle)}</div>
    </div>
  `;

  if (reg.playerPhotoDataUrl) {
    modalPlayerPhotoImg.src = reg.playerPhotoDataUrl;
    modalPlayerPhotoWrap.classList.remove('hidden');
  } else {
    modalPlayerPhotoImg.removeAttribute('src');
    modalPlayerPhotoWrap.classList.add('hidden');
  }
  sendWhatsappBtn.href = buildWhatsAppUrl(reg);
  clipboardHint.classList.add('hidden');

  const canShareFiles =
    rawPhotoFile && typeof navigator.canShare === 'function' && navigator.canShare({ files: [rawPhotoFile] });
  shareNativeBtn.classList.toggle('hidden', !canShareFiles);

  successModal.classList.add('open');
}

sendWhatsappBtn.addEventListener('click', async () => {
  if (!lastRegistration) return;

  clipboardHint.textContent =
    '✅ Opening WhatsApp (+91 9356902498) with all your fetched registration details.';
  clipboardHint.className = 'alert alert-success';
  clipboardHint.classList.remove('hidden');

  try {
    await NPLStorage.markWhatsappSent(lastRegistration.regId);
  } catch {
    // Non-blocking
  }
});

shareNativeBtn.addEventListener('click', async () => {
  if (!lastRegistration || !lastRegistration.playerPhotoDataUrl) return;
  try {
    const resp = await fetch(lastRegistration.playerPhotoDataUrl);
    const blob = await resp.blob();
    const file = new File([blob], `${lastRegistration.regId}-player.jpg`, {
      type: blob.type || 'image/jpeg',
    });
    await navigator.share({
      title: `NPL 2027 Registration - ${lastRegistration.regId}`,
      text: buildWhatsAppMessage(lastRegistration),
      files: [file],
    });
    await NPLStorage.markWhatsappSent(lastRegistration.regId);
  } catch {
    // Share cancelled
  }
});

closeModalBtn.addEventListener('click', () => successModal.classList.remove('open'));
openAdminFromModalBtn.addEventListener('click', () => {
  successModal.classList.remove('open');
  showView('admin');
});
successModal.addEventListener('click', (e) => {
  if (e.target === successModal) successModal.classList.remove('open');
});

// ==================== ADMIN PANEL ====================
async function renderAdminState() {
  const authed = isAdminLoggedIn();
  adminLoginBox.classList.toggle('hidden', authed);
  adminDashboard.classList.toggle('hidden', !authed);
  adminLogoutBtn.classList.toggle('hidden', !authed);

  if (authed) {
    await loadAdminRegistrations();
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginAlert.classList.add('hidden');

  const user = document.getElementById('adminUsername').value.trim();
  const pass = document.getElementById('adminPassword').value;

  if (NPLStorage.isRemoteMode()) {
    try {
      await NPLStorage.adminLogin(user, pass);
      document.getElementById('adminPassword').value = '';
      renderAdminState();
    } catch (err) {
      loginAlert.textContent = err.message || 'Invalid admin username or password.';
      loginAlert.classList.remove('hidden');
    }
    return;
  }

  const userHash = sha256HexSync(user);
  const passHash = sha256HexSync(pass);

  if (userHash !== ADMIN_USER_SHA256 || passHash !== ADMIN_PASS_SHA256) {
    loginAlert.textContent = 'Invalid admin username or password.';
    loginAlert.classList.remove('hidden');
    return;
  }

  document.getElementById('adminPassword').value = '';
  sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
  renderAdminState();
});

adminLogoutBtn.addEventListener('click', () => {
  NPLStorage.clearAdminToken();
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  renderAdminState();
});

function renderAdminStats(rows) {
  const total = rows.length;
  const approved = rows.filter((r) => r.status === 'Approved').length;
  const pending = rows.filter((r) => r.status === 'Pending').length;
  const rejected = rows.filter((r) => r.status === 'Rejected').length;

  document.getElementById('adm-total').textContent = String(total);
  document.getElementById('adm-approved').textContent = String(approved);
  document.getElementById('adm-pending').textContent = String(pending);
  document.getElementById('adm-rejected').textContent = String(rejected);
}

function statusBadgeClass(status) {
  if (status === 'Approved') return 'badge-approved';
  if (status === 'Rejected') return 'badge-rejected';
  return 'badge-pending';
}

function getDocSrc(reg, docType) {
  if (!reg) return '';
  if (docType === 'playerPhoto') return reg.playerPhotoDataUrl || '';
  if (docType === 'aadhaarFront') return reg.aadhaarFrontDataUrl || '';
  if (docType === 'aadhaarBack') return reg.aadhaarBackDataUrl || '';
  return '';
}

function getDocTitle(reg, docType) {
  if (!reg) return 'Document Preview';
  const name = reg.fullName || 'Player';
  if (docType === 'playerPhoto') return `${reg.regId} — Player Photo (${name})`;
  if (docType === 'aadhaarFront') return `${reg.regId} — Aadhaar Front (${name})`;
  if (docType === 'aadhaarBack') return `${reg.regId} — Aadhaar Back (${name})`;
  return `${reg.regId} — Document (${name})`;
}

function setAdminDisplayMode(mode) {
  adminDisplayMode = mode;
  viewToggleButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.admView === mode);
  });
  adminQuickSection.classList.toggle('hidden', mode === 'table');
  adminTableWrap.classList.toggle('hidden', mode === 'cards');
}

function showNewRegistrationToast(reg) {
  if (!reg || !adminLiveToast) return;
  const thumb = reg.playerPhotoThumbDataUrl || reg.playerPhotoDataUrl;
  adminLiveToast.innerHTML = `
    ${thumb ? `<img src="${thumb}" alt="New Player Photo" />` : ''}
    <div>
      <strong>⚡ New Player Registered:</strong>
      <span>${escapeHtml(reg.fullName)}</span> •
      <strong style="color: #86efac;">📱 ${escapeHtml(reg.mobile)}</strong>
      <span style="color: var(--gold-bright); margin-left: 6px;">(${escapeHtml(reg.regId)})</span>
    </div>
  `;
  adminLiveToast.classList.remove('hidden');
  clearTimeout(liveToastTimer);
  liveToastTimer = setTimeout(() => {
    adminLiveToast.classList.add('hidden');
  }, 8000);
}

function renderAdminTable() {
  const q = searchInput.value.trim().toLowerCase();
  const statusVal = statusFilter.value;
  const roleVal = roleFilter.value;

  const filtered = cachedRegistrations.filter((r) => {
    if (statusVal !== 'ALL' && r.status !== statusVal) return false;
    if (roleVal !== 'ALL' && r.playingRole !== roleVal) return false;
    if (!q) return true;
    const hay = [
      r.regId,
      r.fullName,
      r.mobile,
      r.taluka,
      r.villageOrWard,
      r.affiliatedClub,
      r.pincode,
      r.aadhaarDigits,
      r.playingRole,
      r.status,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  const totalCount = cachedRegistrations.length;
  resultCount.textContent =
    filtered.length === totalCount
      ? `${totalCount} player${totalCount === 1 ? '' : 's'}`
      : `Showing ${filtered.length} of ${totalCount} players`;

  if (filtered.length === 0) {
    const emptyMsg =
      totalCount > 0
        ? `No players match your active filter. <button type="button" class="btn btn-outline btn-sm" data-action="reset-filters" style="margin-left: 8px;">Show All ${totalCount} Players</button>`
        : 'No player registrations yet. Players who register or are added by Admin appear here.';
    playersQuickGrid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 20px; color: var(--text-soft); border: 1px dashed rgba(255,255,255,0.14); border-radius: 12px;">
        ${emptyMsg}
      </div>
    `;
    playersTbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align: center; padding: 32px; color: var(--text-soft);">
          ${emptyMsg}
        </td>
      </tr>
    `;
    return;
  }

  playersQuickGrid.innerHTML = filtered
    .map((r) => {
      const photoThumb = r.playerPhotoThumbDataUrl || r.playerPhotoDataUrl;
      const isFlash = latestSyncedRegId && r.regId === latestSyncedRegId;
      return `
        <div class="player-quick-card${isFlash ? ' is-new-flash' : ''}" style="flex-direction: column; align-items: stretch;">
          <div style="display: flex; align-items: center; gap: 12px;">
            ${
              photoThumb
                ? `<button
                    type="button"
                    class="quick-photo-btn"
                    data-action="preview-img"
                    data-id="${escapeHtml(r.regId)}"
                    data-doc="playerPhoto"
                    title="View Full Player Photo"
                  >
                    <img src="${photoThumb}" alt="${escapeHtml(r.fullName)}" loading="lazy" decoding="async" />
                  </button>`
                : `<div class="no-photo-pill" style="width: 68px; height: 68px;" title="No Player Photo">No Photo</div>`
            }
            <div class="quick-card-info">
              <div class="quick-card-name" title="${escapeHtml(r.fullName)}">${escapeHtml(r.fullName)}</div>
              <a class="quick-card-mobile" href="tel:${escapeHtml(r.mobile)}" title="Call ${escapeHtml(r.mobile)}">
                📱 ${escapeHtml(r.mobile)}
              </a>
              <div class="quick-card-sub">
                ${escapeHtml(r.playingRole)} • ${escapeHtml(r.villageOrWard)} (${escapeHtml(r.pincode)})
              </div>
              <div class="quick-card-meta">
                <span style="color: var(--gold-bright); font-weight: 700;">${escapeHtml(r.regId)}</span>
                <span class="badge ${statusBadgeClass(r.status)}">${escapeHtml(r.status)}</span>
              </div>
            </div>
          </div>
          <div class="quick-card-actions">
            <button type="button" class="btn btn-outline btn-xs" data-action="view" data-id="${escapeHtml(r.regId)}">👁️ View All</button>
            ${
              r.status !== 'Approved'
                ? `<button type="button" class="btn btn-success btn-xs" data-action="approve" data-id="${escapeHtml(r.regId)}">Approve</button>`
                : ''
            }
            ${
              r.status !== 'Rejected'
                ? `<button type="button" class="btn btn-outline btn-xs" data-action="reject" data-id="${escapeHtml(r.regId)}">Reject</button>`
                : ''
            }
            <button type="button" class="btn btn-outline btn-xs" data-action="edit" data-id="${escapeHtml(r.regId)}">✏️ Edit</button>
            <a class="btn btn-whatsapp btn-xs" href="https://wa.me/919356902498?text=${encodeURIComponent(`NPL 2027 — Player: ${r.fullName}\nReg ID: ${r.regId}\nMobile: ${r.mobile}\nRole: ${r.playingRole}\nStatus: ${r.status}`)}" target="_blank" rel="noopener">💬 WhatsApp</a>
            <button type="button" class="btn btn-danger btn-xs" data-action="delete" data-id="${escapeHtml(r.regId)}">Remove</button>
          </div>
        </div>
      `;
    })
    .join('');

  playersTbody.innerHTML = filtered
    .map((r) => {
      const photoThumb = r.playerPhotoThumbDataUrl || r.playerPhotoDataUrl;
      const frontThumb = r.aadhaarFrontThumbDataUrl || r.aadhaarFrontDataUrl;
      const backThumb = r.aadhaarBackThumbDataUrl || r.aadhaarBackDataUrl;
      const aadhaarDisplay = r.aadhaarFormatted || r.aadhaarMasked || 'Not Provided';

      return `
        <tr>
          <td>
            ${
              photoThumb
                ? `<button
                    type="button"
                    class="thumb-btn admin-player-photo-btn"
                    data-action="preview-img"
                    data-id="${escapeHtml(r.regId)}"
                    data-doc="playerPhoto"
                    title="View Player Photo"
                  >
                    <img src="${photoThumb}" alt="${escapeHtml(r.fullName)}" loading="lazy" decoding="async" />
                  </button>`
                : `<div class="no-photo-pill" title="No Player Photo">No Photo</div>`
            }
          </td>
          <td>
            <div style="font-size: 14px; font-weight: 700; color: #fff;">${escapeHtml(r.fullName)}</div>
            <div style="font-size: 12px; color: var(--gold-bright); font-weight: 700;">
              ${escapeHtml(r.regId)} • ${escapeHtml(r.age)} yrs
            </div>
            <div style="font-size: 11px; color: var(--text-soft);">${escapeHtml(formatDate(r.createdAt))}</div>
          </td>
          <td>
            <a class="admin-mobile-link" href="tel:${escapeHtml(r.mobile)}" title="Call ${escapeHtml(r.mobile)}">
              📱 ${escapeHtml(r.mobile)}
            </a>
          </td>
          <td>
            <span class="badge badge-kinwat">${escapeHtml(r.taluka)} (${escapeHtml(r.pincode)})</span>
            <div style="font-size: 12px; margin-top: 4px;">${escapeHtml(r.villageOrWard)}</div>
            <div style="font-size: 11px; color: var(--text-soft);">${escapeHtml(r.affiliatedClub)}</div>
          </td>
          <td>
            <div style="font-size: 12px; font-weight: 700; color: ${r.aadhaarVerhoeffValid ? '#86efac' : 'var(--text-muted)'};">
              ${escapeHtml(aadhaarDisplay)}
            </div>
            <div style="font-size: 10.5px; color: #bae6fd; margin-bottom: 4px;">
              ${r.aadhaarVerhoeffValid ? '✔ Verhoeff Verified' : r.addedByAdmin ? '🛠️ Admin Entry' : 'ℹ️ Unverified'}
            </div>
            <div style="display: flex; gap: 6px;">
              ${
                frontThumb
                  ? `<button
                      type="button"
                      class="thumb-btn"
                      data-action="preview-img"
                      data-id="${escapeHtml(r.regId)}"
                      data-doc="aadhaarFront"
                      title="View Aadhaar Front"
                    >
                      <img src="${frontThumb}" alt="Aadhaar Front" loading="lazy" decoding="async" />
                    </button>`
                  : `<div class="no-photo-pill" style="width: 46px; height: 46px;" title="No Aadhaar Front">No Front</div>`
              }
              ${
                backThumb
                  ? `<button
                      type="button"
                      class="thumb-btn"
                      data-action="preview-img"
                      data-id="${escapeHtml(r.regId)}"
                      data-doc="aadhaarBack"
                      title="View Aadhaar Back"
                    >
                      <img src="${backThumb}" alt="Aadhaar Back" loading="lazy" decoding="async" />
                    </button>`
                  : `<div class="no-photo-pill" style="width: 46px; height: 46px;" title="No Aadhaar Back">No Back</div>`
              }
            </div>
          </td>
          <td>
            <strong>${escapeHtml(r.playingRole)}</strong> • ${escapeHtml(r.tshirtSize)}
            <div style="font-size: 11px; color: var(--text-soft);">
              ${escapeHtml(r.battingStyle)} | ${escapeHtml(r.bowlingStyle)}
            </div>
          </td>
          <td>
            ${
              r.whatsappSent
                ? '<span class="badge badge-approved">Sent</span>'
                : '<span class="badge badge-pending">Pending</span>'
            }
          </td>
          <td>
            <span class="badge ${statusBadgeClass(r.status)}">${escapeHtml(r.status)}</span>
          </td>
          <td>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button type="button" class="btn btn-outline btn-sm" data-action="view" data-id="${escapeHtml(r.regId)}">View</button>
              ${
                r.status !== 'Approved'
                  ? `<button type="button" class="btn btn-success btn-sm" data-action="approve" data-id="${escapeHtml(r.regId)}">Approve</button>`
                  : ''
              }
              ${
                r.status !== 'Rejected'
                  ? `<button type="button" class="btn btn-outline btn-sm" data-action="reject" data-id="${escapeHtml(r.regId)}">Reject</button>`
                  : ''
              }
              <button type="button" class="btn btn-outline btn-sm" data-action="edit" data-id="${escapeHtml(r.regId)}">Edit</button>
              <a class="btn btn-whatsapp btn-sm" href="https://wa.me/919356902498?text=${encodeURIComponent(`NPL 2027 — Player: ${r.fullName}\nReg ID: ${r.regId}\nMobile: ${r.mobile}\nRole: ${r.playingRole}\nStatus: ${r.status}`)}" target="_blank" rel="noopener">💬 WA</a>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(r.regId)}">Remove</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

let hasLoadedAdminOnce = false;

async function loadAdminRegistrations(syncDetail = null) {
  const prevIds = new Set(cachedRegistrations.map((r) => r.regId));
  try {
    cachedRegistrations = await NPLStorage.getAllRegistrations();
  } catch (err) {
    if (err && err.status === 401) {
      renderAdminState();
      return;
    }
    throw err;
  }

  if (syncDetail && syncDetail.type === 'registered' && syncDetail.regId) {
    latestSyncedRegId = syncDetail.regId;
    const newest = cachedRegistrations.find((r) => r.regId === syncDetail.regId);
    if (newest && !prevIds.has(newest.regId)) {
      showNewRegistrationToast(newest);
    }
  } else if (hasLoadedAdminOnce && cachedRegistrations.length > 0) {
    const newestRemote = cachedRegistrations.find((r) => !prevIds.has(r.regId));
    if (newestRemote) {
      latestSyncedRegId = newestRemote.regId;
      showNewRegistrationToast(newestRemote);
    }
  }
  hasLoadedAdminOnce = true;

  renderAdminStats(cachedRegistrations);
  renderAdminTable();
}

document.getElementById('adm-refresh-btn').addEventListener('click', () => loadAdminRegistrations());
searchInput.addEventListener('input', renderAdminTable);
statusFilter.addEventListener('change', renderAdminTable);
roleFilter.addEventListener('change', renderAdminTable);
viewToggleButtons.forEach((btn) => {
  btn.addEventListener('click', () => setAdminDisplayMode(btn.dataset.admView));
});

async function openImageLightbox(regId, docType) {
  let reg = cachedRegistrations.find((r) => r.regId === regId);
  let src = getDocSrc(reg, docType);
  if (!src && NPLStorage.isRemoteMode()) {
    try {
      const fullReg = await NPLStorage.getRegistrationById(regId);
      if (fullReg) {
        reg = fullReg;
        src = getDocSrc(fullReg, docType);
      }
    } catch {
      // Fallback below
    }
  }
  if (!src) return;
  const title = getDocTitle(reg, docType);
  imgModalTitle.textContent = title;
  imgModalPreview.src = src;
  imgModalDownload.href = src;
  imgModalDownload.download = `${title.replace(/[^a-z0-9-_]+/gi, '_')}.jpg`;
  imageModal.classList.add('open');
}

async function openPlayerDetailModal(regId) {
  let reg = cachedRegistrations.find((r) => r.regId === regId);
  if (!reg) return;
  if (NPLStorage.isRemoteMode() && (!reg.playerPhotoDataUrl && (reg.playerPhotoThumbDataUrl || reg.aadhaarFrontThumbDataUrl || reg.aadhaarBackThumbDataUrl))) {
    try {
      const fullReg = await NPLStorage.getRegistrationById(regId);
      if (fullReg) reg = fullReg;
    } catch {
      // Show cached metadata + thumbnails if fetch fails
    }
  }
  currentDetailRegId = regId;

  detailModalTitle.textContent = `${reg.fullName} (${reg.regId})`;
  detailModalStatus.textContent = reg.status;
  detailModalStatus.className = `badge ${statusBadgeClass(reg.status)}`;

  detailModalGrid.innerHTML = `
    <div>
      <div class="receipt-label">Registration ID</div>
      <div class="receipt-val" style="color: var(--gold-bright);">${escapeHtml(reg.regId)}</div>
    </div>
    <div>
      <div class="receipt-label">Full Name</div>
      <div class="receipt-val">${escapeHtml(reg.fullName)}</div>
    </div>
    <div>
      <div class="receipt-label">Mobile / WhatsApp</div>
      <div class="receipt-val"><a href="tel:${escapeHtml(reg.mobile)}" style="color: #86efac;">📱 ${escapeHtml(reg.mobile)}</a></div>
    </div>
    <div>
      <div class="receipt-label">Age</div>
      <div class="receipt-val">${escapeHtml(reg.age)} years</div>
    </div>
    <div>
      <div class="receipt-label">Taluka &amp; Pincode</div>
      <div class="receipt-val">${escapeHtml(reg.taluka)} (${escapeHtml(reg.pincode)})</div>
    </div>
    <div>
      <div class="receipt-label">Village / Ward</div>
      <div class="receipt-val">${escapeHtml(reg.villageOrWard)}</div>
    </div>
    <div>
      <div class="receipt-label">Club / Team</div>
      <div class="receipt-val">${escapeHtml(reg.affiliatedClub)}</div>
    </div>
    <div>
      <div class="receipt-label">Aadhaar Number</div>
      <div class="receipt-val" style="color: ${reg.aadhaarVerhoeffValid ? '#86efac' : 'var(--text-muted)'};">
        ${escapeHtml(reg.aadhaarFormatted || reg.aadhaarMasked || 'Not Provided')}
        ${reg.aadhaarVerhoeffValid ? '(Verhoeff Verified)' : ''}
      </div>
    </div>
    <div>
      <div class="receipt-label">Playing Role &amp; Kit</div>
      <div class="receipt-val">${escapeHtml(reg.playingRole)} • ${escapeHtml(reg.tshirtSize)}</div>
    </div>
    <div>
      <div class="receipt-label">Batting / Bowling</div>
      <div class="receipt-val">${escapeHtml(reg.battingStyle)} / ${escapeHtml(reg.bowlingStyle)}</div>
    </div>
    <div>
      <div class="receipt-label">WhatsApp Sync</div>
      <div class="receipt-val">${reg.whatsappSent ? 'Sent' : 'Pending'}</div>
    </div>
    <div>
      <div class="receipt-label">Registered At</div>
      <div class="receipt-val">${escapeHtml(formatDate(reg.createdAt))}</div>
    </div>
  `;

  const docs = [
    { key: 'playerPhoto', label: 'Player Photo', src: reg.playerPhotoDataUrl || reg.playerPhotoThumbDataUrl },
    { key: 'aadhaarFront', label: 'Aadhaar Front', src: reg.aadhaarFrontDataUrl || reg.aadhaarFrontThumbDataUrl },
    { key: 'aadhaarBack', label: 'Aadhaar Back', src: reg.aadhaarBackDataUrl || reg.aadhaarBackThumbDataUrl },
    { key: 'paymentScreenshot', label: '₹300 Payment Screenshot', src: reg.paymentScreenshotDataUrl || reg.paymentScreenshotThumbDataUrl },
  ];

  detailModalDocs.innerHTML = docs
    .map((d) =>
      d.src
        ? `<div class="detail-doc-card">
            <div style="font-size: 11.5px; font-weight: 700; color: var(--text-muted);">${d.label}</div>
            <img src="${d.src}" alt="${d.label}" data-action="preview-img" data-id="${escapeHtml(reg.regId)}" data-doc="${d.key}" />
          </div>`
        : `<div class="detail-doc-card" style="display: grid; place-items: center; min-height: 150px;">
            <div style="font-size: 11.5px; color: var(--text-soft);">${d.label}<br/>(Not Uploaded)</div>
          </div>`
    )
    .join('');

  detailModalActions.innerHTML = `
    ${
      reg.status !== 'Approved'
        ? `<button type="button" class="btn btn-success btn-sm" data-action="approve" data-id="${escapeHtml(reg.regId)}">✅ Approve Player</button>`
        : ''
    }
    ${
      reg.status !== 'Rejected'
        ? `<button type="button" class="btn btn-outline btn-sm" data-action="reject" data-id="${escapeHtml(reg.regId)}">❌ Reject Player</button>`
        : ''
    }
    <button type="button" class="btn btn-gold btn-sm" data-action="edit" data-id="${escapeHtml(reg.regId)}">✏️ Edit Details</button>
    <a class="btn btn-whatsapp btn-sm" href="${buildWhatsAppUrl(reg)}" target="_blank" rel="noopener">💬 Send to WhatsApp</a>
    <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(reg.regId)}">🗑️ Remove Player</button>
  `;

  playerDetailModal.classList.add('open');
}

function showAdmPlayerAlert(message) {
  admPlayerAlert.textContent = message;
  admPlayerAlert.classList.remove('hidden');
}

function clearAdmPlayerAlert() {
  admPlayerAlert.textContent = '';
  admPlayerAlert.classList.add('hidden');
}

function resetAdmUploadPreview(inputEl, previewEl, nameEl) {
  inputEl.value = '';
  previewEl.removeAttribute('src');
  previewEl.classList.add('hidden');
  nameEl.textContent = '';
}

async function openAdminPlayerModal(regId = null) {
  clearAdmPlayerAlert();
  adminPlayerForm.reset();
  admAadhaarStatus.className = 'hidden';
  admAadhaarStatus.textContent = '';
  resetAdmUploadPreview(admPhotoInput, admPhotoPreview, admPhotoName);
  resetAdmUploadPreview(admFrontInput, admFrontPreview, admFrontName);
  resetAdmUploadPreview(admBackInput, admBackPreview, admBackName);
  admUploadedPhoto = null;
  admUploadedFront = null;
  admUploadedBack = null;

  if (regId) {
    let reg = cachedRegistrations.find((r) => r.regId === regId);
    if (!reg) return;
    if (NPLStorage.isRemoteMode()) {
      try {
        const fullReg = await NPLStorage.getRegistrationById(regId);
        if (fullReg) reg = fullReg;
      } catch {
        // Fallback to cached
      }
    }
    editingRegId = regId;
    admPlayerModalTitle.textContent = `✏️ Edit Player — ${reg.regId}`;
    admPlayerSubmitBtn.textContent = '💾 Update Player Details';

    document.getElementById('admFullName').value = reg.fullName || '';
    document.getElementById('admMobile').value = reg.mobile || '';
    document.getElementById('admAge').value = reg.age || '';
    document.getElementById('admTaluka').value = reg.taluka || 'Kinwat';
    document.getElementById('admPincode').value = reg.pincode || '';
    document.getElementById('admVillage').value = reg.villageOrWard || '';
    document.getElementById('admClub').value = reg.affiliatedClub || '';
    admAadhaarInput.value = reg.aadhaarDigits ? AadhaarValidator.formatAadhaarNumber(reg.aadhaarDigits) : '';
    document.getElementById('admRole').value = reg.playingRole || '';
    document.getElementById('admTshirt').value = reg.tshirtSize || '';
    document.getElementById('admBatting').value = reg.battingStyle || 'Right-Hand';
    document.getElementById('admBowling').value = reg.bowlingStyle || 'Right-Arm Medium/Fast';
    document.getElementById('admStatus').value = reg.status || 'Pending';

    const photoSrc = reg.playerPhotoDataUrl || reg.playerPhotoThumbDataUrl;
    const frontSrc = reg.aadhaarFrontDataUrl || reg.aadhaarFrontThumbDataUrl;
    const backSrc = reg.aadhaarBackDataUrl || reg.aadhaarBackThumbDataUrl;

    if (photoSrc) {
      admPhotoPreview.src = photoSrc;
      admPhotoPreview.classList.remove('hidden');
      admPhotoName.textContent = 'Existing photo kept (upload new to replace)';
    }
    if (frontSrc) {
      admFrontPreview.src = frontSrc;
      admFrontPreview.classList.remove('hidden');
      admFrontName.textContent = 'Existing front photo kept';
    }
    if (backSrc) {
      admBackPreview.src = backSrc;
      admBackPreview.classList.remove('hidden');
      admBackName.textContent = 'Existing back photo kept';
    }
  } else {
    editingRegId = null;
    admPlayerModalTitle.textContent = '➕ Add Player (Admin)';
    admPlayerSubmitBtn.textContent = '✅ Save Player to Admin Panel';
    document.getElementById('admTaluka').value = 'Kinwat';
    document.getElementById('admStatus').value = 'Approved';
  }

  adminPlayerModal.classList.add('open');
}

admAddPlayerBtn.addEventListener('click', () => openAdminPlayerModal(null));
closeDetailModalBtn.addEventListener('click', () => {
  playerDetailModal.classList.remove('open');
  currentDetailRegId = null;
});
playerDetailModal.addEventListener('click', (e) => {
  if (e.target === playerDetailModal) {
    playerDetailModal.classList.remove('open');
    currentDetailRegId = null;
  }
});
closeAdmPlayerModal.addEventListener('click', () => adminPlayerModal.classList.remove('open'));
adminPlayerModal.addEventListener('click', (e) => {
  if (e.target === adminPlayerModal) adminPlayerModal.classList.remove('open');
});

admAadhaarInput.addEventListener('input', () => {
  const formatted = AadhaarValidator.formatAadhaarNumber(admAadhaarInput.value);
  admAadhaarInput.value = formatted;
  const digits = AadhaarValidator.cleanAadhaarNumber(formatted);

  if (digits.length === 0) {
    admAadhaarStatus.className = 'hidden';
    admAadhaarStatus.textContent = '';
    return;
  }
  if (digits.length < 12) {
    admAadhaarStatus.className = 'aadhaar-status-pill aadhaar-status-err';
    admAadhaarStatus.textContent = `Enter ${12 - digits.length} more digit(s)...`;
    return;
  }
  const check = AadhaarValidator.validateAadhaarNumber(digits);
  if (check.valid) {
    admAadhaarStatus.className = 'aadhaar-status-pill aadhaar-status-ok';
    admAadhaarStatus.textContent = '✅ Valid UIDAI Verhoeff Aadhaar';
  } else {
    admAadhaarStatus.className = 'aadhaar-status-pill aadhaar-status-err';
    admAadhaarStatus.textContent = `❌ ${check.error}`;
  }
});

admPhotoInput.addEventListener('change', () => {
  handleImageUpload(
    admPhotoInput,
    admPhotoPreview,
    admPhotoName,
    'Player Photo',
    (processed) => {
      admUploadedPhoto = processed;
    },
    { minLong: 200, minShort: 160 },
    showAdmPlayerAlert
  );
});

admFrontInput.addEventListener('change', () => {
  handleImageUpload(
    admFrontInput,
    admFrontPreview,
    admFrontName,
    'Aadhaar Front Photo',
    (processed) => {
      admUploadedFront = processed;
    },
    {},
    showAdmPlayerAlert
  );
});

admBackInput.addEventListener('change', () => {
  handleImageUpload(
    admBackInput,
    admBackPreview,
    admBackName,
    'Aadhaar Back Photo',
    (processed) => {
      admUploadedBack = processed;
    },
    {},
    showAdmPlayerAlert
  );
});

adminPlayerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAdmPlayerAlert();

  const fullName = cleanText(document.getElementById('admFullName').value, 80);
  const mobile = sanitizeMobile(document.getElementById('admMobile').value);
  const age = Number(document.getElementById('admAge').value);
  const taluka = document.getElementById('admTaluka').value || 'Kinwat';
  const pincode = cleanText(document.getElementById('admPincode').value, 6);
  const villageOrWard = cleanText(document.getElementById('admVillage').value, 80);
  const affiliatedClub = cleanText(document.getElementById('admClub').value, 80);
  const rawAadhaar = AadhaarValidator.cleanAadhaarNumber(admAadhaarInput.value);
  const playingRole = document.getElementById('admRole').value;
  const tshirtSize = document.getElementById('admTshirt').value;
  const battingStyle = document.getElementById('admBatting').value;
  const bowlingStyle = document.getElementById('admBowling').value;
  const status = document.getElementById('admStatus').value || 'Approved';

  if (fullName.length < 2) return showAdmPlayerAlert('Please enter the player full name.');
  if (!/^[6-9]\d{9}$/.test(mobile)) return showAdmPlayerAlert('Please enter a valid 10-digit mobile number.');
  if (!Number.isInteger(age) || age < 12 || age > 60) return showAdmPlayerAlert('Player age must be between 12 and 60.');
  if (!/^\d{6}$/.test(pincode)) return showAdmPlayerAlert('Please enter a valid 6-digit pincode.');
  if (villageOrWard.length < 2) return showAdmPlayerAlert('Please enter Village / Ward / Nagar.');
  if (affiliatedClub.length < 2) return showAdmPlayerAlert('Please enter Club / Team / Ward.');
  if (!playingRole) return showAdmPlayerAlert('Please select a playing role.');
  if (!tshirtSize) return showAdmPlayerAlert('Please select a Jersey / T-Shirt size.');

  let aadhaarCheck = null;
  if (rawAadhaar.length > 0) {
    aadhaarCheck = AadhaarValidator.validateAadhaarNumber(rawAadhaar);
    if (!aadhaarCheck.valid) {
      return showAdmPlayerAlert(aadhaarCheck.error);
    }
  }

  admPlayerSubmitBtn.disabled = true;
  try {
    if (!NPLStorage.isRemoteMode()) {
      const existing = await NPLStorage.getAllRegistrations();
      const otherActive = existing.filter((r) => r.status !== 'Rejected' && r.regId !== editingRegId);

      const dupMobile = otherActive.find((r) => r.mobile === mobile);
      if (dupMobile) {
        showAdmPlayerAlert(`Mobile number ${mobile} is already registered under ${dupMobile.regId}.`);
        return;
      }

      if (aadhaarCheck) {
        const dupAadhaar = otherActive.find((r) => r.aadhaarDigits === aadhaarCheck.digits);
        if (dupAadhaar) {
          showAdmPlayerAlert(`Aadhaar ${aadhaarCheck.masked} is already registered under ${dupAadhaar.regId}.`);
          return;
        }
      }
    }

    if (editingRegId) {
      const patch = {
        fullName,
        mobile,
        age,
        taluka,
        eligible: taluka === 'Kinwat',
        pincode,
        villageOrWard,
        affiliatedClub,
        playingRole,
        tshirtSize,
        battingStyle,
        bowlingStyle,
        status,
      };
      if (aadhaarCheck) {
        patch.aadhaarDigits = aadhaarCheck.digits;
        patch.aadhaarFormatted = aadhaarCheck.formatted;
        patch.aadhaarMasked = aadhaarCheck.masked;
        patch.aadhaarVerhoeffValid = true;
      } else if (rawAadhaar.length === 0) {
        patch.aadhaarDigits = '';
        patch.aadhaarFormatted = 'Added by Admin';
        patch.aadhaarMasked = 'Added by Admin';
        patch.aadhaarVerhoeffValid = false;
      }
      if (admUploadedPhoto) {
        patch.playerPhotoDataUrl = admUploadedPhoto.dataUrl;
        patch.playerPhotoThumbDataUrl = admUploadedPhoto.thumbDataUrl || admUploadedPhoto.dataUrl;
        patch.playerPhotoHash = admUploadedPhoto.hash;
      }
      if (admUploadedFront) {
        patch.aadhaarFrontDataUrl = admUploadedFront.dataUrl;
        patch.aadhaarFrontThumbDataUrl = admUploadedFront.thumbDataUrl || admUploadedFront.dataUrl;
        patch.aadhaarFrontHash = admUploadedFront.hash;
      }
      if (admUploadedBack) {
        patch.aadhaarBackDataUrl = admUploadedBack.dataUrl;
        patch.aadhaarBackThumbDataUrl = admUploadedBack.thumbDataUrl || admUploadedBack.dataUrl;
        patch.aadhaarBackHash = admUploadedBack.hash;
      }

      await NPLStorage.updateRegistration(editingRegId, patch);
      adminPlayerModal.classList.remove('open');
      await loadAdminRegistrations();
      await refreshPublicStats();
      if (currentDetailRegId === editingRegId && playerDetailModal.classList.contains('open')) {
        openPlayerDetailModal(editingRegId);
      }
    } else {
      const payload = {
        fullName,
        mobile,
        age,
        taluka,
        eligible: taluka === 'Kinwat',
        pincode,
        villageOrWard,
        affiliatedClub,
        playerPhotoDataUrl: admUploadedPhoto ? admUploadedPhoto.dataUrl : '',
        playerPhotoThumbDataUrl: admUploadedPhoto ? admUploadedPhoto.thumbDataUrl || admUploadedPhoto.dataUrl : '',
        playerPhotoHash: admUploadedPhoto ? admUploadedPhoto.hash : '',
        aadhaarDigits: aadhaarCheck ? aadhaarCheck.digits : '',
        aadhaarFormatted: aadhaarCheck ? aadhaarCheck.formatted : 'Added by Admin',
        aadhaarMasked: aadhaarCheck ? aadhaarCheck.masked : 'Added by Admin',
        aadhaarVerhoeffValid: Boolean(aadhaarCheck),
        aadhaarFrontDataUrl: admUploadedFront ? admUploadedFront.dataUrl : '',
        aadhaarFrontThumbDataUrl: admUploadedFront ? admUploadedFront.thumbDataUrl || admUploadedFront.dataUrl : '',
        aadhaarFrontHash: admUploadedFront ? admUploadedFront.hash : '',
        aadhaarBackDataUrl: admUploadedBack ? admUploadedBack.dataUrl : '',
        aadhaarBackThumbDataUrl: admUploadedBack ? admUploadedBack.thumbDataUrl || admUploadedBack.dataUrl : '',
        aadhaarBackHash: admUploadedBack ? admUploadedBack.hash : '',
        playingRole,
        tshirtSize,
        battingStyle,
        bowlingStyle,
        whatsappContact: WHATSAPP_DISPLAY,
        whatsappSent: false,
        whatsappSentAt: null,
        addedByAdmin: true,
        status,
      };
      await NPLStorage.adminCreateRegistration(payload);
      adminPlayerModal.classList.remove('open');
      await loadAdminRegistrations();
      await refreshPublicStats();
    }
  } catch (err) {
    showAdmPlayerAlert(err.message || 'Could not save player.');
  } finally {
    admPlayerSubmitBtn.disabled = false;
  }
});

async function handleAdminActionClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;
  const regId = btn.dataset.id;

  if (action === 'reset-filters') {
    searchInput.value = '';
    statusFilter.value = 'ALL';
    roleFilter.value = 'ALL';
    renderAdminTable();
    return;
  }

  if (action === 'preview-img') {
    openImageLightbox(regId, btn.dataset.doc);
    return;
  }

  if (action === 'view') {
    openPlayerDetailModal(regId);
    return;
  }

  if (action === 'edit') {
    openAdminPlayerModal(regId);
    return;
  }

  if (action === 'approve' || action === 'reject') {
    await NPLStorage.updateRegistration(regId, {
      status: action === 'approve' ? 'Approved' : 'Rejected',
    });
    await loadAdminRegistrations();
    await refreshPublicStats();
    if (currentDetailRegId === regId && playerDetailModal.classList.contains('open')) {
      openPlayerDetailModal(regId);
    }
    return;
  }

  if (action === 'delete') {
    const reg = cachedRegistrations.find((r) => r.regId === regId);
    const label = reg ? `${reg.fullName} (${regId})` : regId;
    if (!window.confirm(`Remove player ${label}? This will permanently delete their registration.`)) return;
    await NPLStorage.deleteRegistration(regId);
    if (currentDetailRegId === regId) {
      playerDetailModal.classList.remove('open');
      currentDetailRegId = null;
    }
    await loadAdminRegistrations();
    await refreshPublicStats();
  }
}

playersQuickGrid.addEventListener('click', handleAdminActionClick);
playersTbody.addEventListener('click', handleAdminActionClick);
playerDetailModal.addEventListener('click', handleAdminActionClick);

// Live auto-sync when a player registers in this tab or another open tab
let lastHandledSyncKey = '';
NPLStorage.subscribe((detail) => {
  const syncKey = detail && detail.ts ? `${detail.type || ''}:${detail.regId || ''}:${detail.ts}` : '';
  if (syncKey && syncKey === lastHandledSyncKey) return;
  if (syncKey) lastHandledSyncKey = syncKey;

  refreshPublicStats();
  if (isAdminLoggedIn() && !adminView.classList.contains('hidden')) {
    loadAdminRegistrations(detail);
  }
});

window.addEventListener('focus', () => {
  refreshPublicStats();
  if (isAdminLoggedIn() && !adminView.classList.contains('hidden')) {
    loadAdminRegistrations();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refreshPublicStats();
    if (isAdminLoggedIn() && !adminView.classList.contains('hidden')) {
      loadAdminRegistrations();
    }
  }
});

closeImgModal.addEventListener('click', () => imageModal.classList.remove('open'));
imageModal.addEventListener('click', (e) => {
  if (e.target === imageModal) imageModal.classList.remove('open');
});

// CSV & JSON Backup Export / Import
function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

document.getElementById('adm-export-csv-btn').addEventListener('click', async () => {
  const rows = await NPLStorage.getAllRegistrations();
  const headers = [
    'Reg ID',
    'Full Name',
    'Mobile',
    'Age',
    'Taluka',
    'Pincode',
    'Village/Ward',
    'Club/Affiliation',
    'Player Photo',
    'Aadhaar Number',
    'Playing Role',
    'Batting Style',
    'Bowling Style',
    'T-Shirt Size',
    'WhatsApp Sent',
    'Status',
    'Registered At',
  ];
  const body = rows.map((r) => [
    r.regId,
    r.fullName,
    r.mobile,
    r.age,
    r.taluka,
    r.pincode,
    r.villageOrWard,
    r.affiliatedClub,
    (r.playerPhotoDataUrl || r.playerPhotoThumbDataUrl) ? 'Uploaded' : 'None',
    r.aadhaarFormatted || r.aadhaarMasked,
    r.playingRole,
    r.battingStyle,
    r.bowlingStyle,
    r.tshirtSize,
    r.whatsappSent ? 'Yes' : 'No',
    r.status,
    r.createdAt,
  ]);
  const csv = [headers, ...body].map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'npl-2027-players.csv';
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('adm-export-json-btn').addEventListener('click', async () => {
  const backup = await NPLStorage.exportBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `npl-2027-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('adm-import-json-input').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const count = await NPLStorage.importBackup(parsed);
    await loadAdminRegistrations();
    alert(`Successfully restored ${count} player registration(s) into Admin Panel.`);
  } catch (err) {
    alert(`Restore failed: ${err.message}`);
  } finally {
    e.target.value = '';
  }
});

// ==================== PDF EXPORT ====================
async function generatePlayersPDF(rows) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const W = 210; // A4 width mm
  const H = 297; // A4 height mm
  const MARGIN = 14;
  const CONTENT_W = W - MARGIN * 2;

  // ---- Colour palette ----
  const NAVY   = [6,  19,  53];
  const GOLD   = [245, 183,  0];
  const WHITE  = [248, 250, 252];
  const GREEN  = [22, 163, 74];
  const RED    = [224,  40,  40];
  const AMBER  = [217, 119,   6];
  const MUTED  = [100, 116, 139];
  const LIGHT  = [226, 232, 240];

  function setFont(style, size, color) {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  }

  function drawRect(x, y, w, h, fillColor, radius = 0) {
    doc.setFillColor(...fillColor);
    if (radius > 0) {
      doc.roundedRect(x, y, w, h, radius, radius, 'F');
    } else {
      doc.rect(x, y, w, h, 'F');
    }
  }

  function drawPageHeader(pageLabel) {
    // Navy top bar
    drawRect(0, 0, W, 18, NAVY);
    setFont('bold', 11, GOLD);
    doc.text('NPL 2027 — नगराध्यक्ष प्रीमियर लीग', MARGIN, 11);
    setFont('normal', 8, WHITE);
    doc.text(pageLabel, W - MARGIN, 11, { align: 'right' });
    // Gold accent line
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.6);
    doc.line(0, 18, W, 18);
  }

  function drawPageFooter(pageNum, totalPages) {
    doc.setDrawColor(...LIGHT);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, H - 10, W - MARGIN, H - 10);
    setFont('normal', 7, MUTED);
    doc.text('Kinwat Taluka • Helpdesk: +91 9356902498 • करन भाऊ मित्र मंडळ', MARGIN, H - 5);
    doc.text(`Page ${pageNum} of ${totalPages}`, W - MARGIN, H - 5, { align: 'right' });
  }

  async function loadImage(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  function addImageToPdf(doc, img, x, y, maxW, maxH) {
    if (!img) return;
    const ratio = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    const w = img.naturalWidth * ratio;
    const h = img.naturalHeight * ratio;
    const cx = x + (maxW - w) / 2;
    const cy = y + (maxH - h) / 2;

    // Determine format
    const src = img.src || '';
    let fmt = 'JPEG';
    if (src.startsWith('data:image/png')) fmt = 'PNG';
    else if (src.startsWith('data:image/webp')) fmt = 'WEBP';

    try {
      doc.addImage(img.src, fmt, cx, cy, w, h);
    } catch {
      // Fallback: try as JPEG
      try { doc.addImage(img.src, 'JPEG', cx, cy, w, h); } catch { /* skip */ }
    }
  }

  // ======================================================
  // PAGE 1: COVER
  // ======================================================
  const totalPages = 1 + rows.length; // cover + one per player

  // Full-page navy background
  drawRect(0, 0, W, H, NAVY);

  // Gold top stripe
  drawRect(0, 0, W, 4, GOLD);
  drawRect(0, H - 4, W, 4, GOLD);

  // Central content
  const cx = W / 2;

  // Badge circle
  doc.setFillColor(...GOLD);
  doc.circle(cx, 68, 18, 'F');
  setFont('bold', 20, NAVY);
  doc.text('NPL', cx, 72, { align: 'center' });

  setFont('bold', 28, GOLD);
  doc.text('NPL 2027', cx, 100, { align: 'center' });

  setFont('bold', 15, WHITE);
  doc.text('नगराध्यक्ष प्रीमियर लीग', cx, 112, { align: 'center' });

  setFont('normal', 11, [148, 163, 184]);
  doc.text('Kinwat Taluka, Maharashtra', cx, 122, { align: 'center' });

  // Divider
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.8);
  doc.line(MARGIN + 20, 130, W - MARGIN - 20, 130);

  setFont('bold', 13, WHITE);
  doc.text('REGISTERED PLAYERS DIRECTORY', cx, 141, { align: 'center' });

  setFont('normal', 10, [148, 163, 184]);
  doc.text('17 – 26 January 2027  •  करन भाऊ मित्र मंडळ', cx, 151, { align: 'center' });

  // Stats boxes
  const approved = rows.filter(r => r.status === 'Approved').length;
  const pending  = rows.filter(r => r.status === 'Pending').length;
  const rejected = rows.filter(r => r.status === 'Rejected').length;

  const boxes = [
    { label: 'Total', value: rows.length,  color: GOLD  },
    { label: 'Approved', value: approved,  color: GREEN },
    { label: 'Pending',  value: pending,   color: AMBER },
    { label: 'Rejected', value: rejected,  color: RED   },
  ];
  const boxW = 36, boxH = 22, boxGap = 6;
  const totalBoxW = boxes.length * boxW + (boxes.length - 1) * boxGap;
  let bx = (W - totalBoxW) / 2;
  const by = 165;

  boxes.forEach(b => {
    drawRect(bx, by, boxW, boxH, [13, 36, 92], 3);
    doc.setDrawColor(...b.color);
    doc.setLineWidth(0.5);
    doc.roundedRect(bx, by, boxW, boxH, 3, 3, 'S');
    setFont('bold', 16, b.color);
    doc.text(String(b.value), bx + boxW / 2, by + 13, { align: 'center' });
    setFont('normal', 7.5, [148, 163, 184]);
    doc.text(b.label, bx + boxW / 2, by + 19.5, { align: 'center' });
    bx += boxW + boxGap;
  });

  setFont('normal', 8, [100, 116, 139]);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`, cx, 203, { align: 'center' });
  doc.text('WhatsApp Helpdesk: +91 9356902498', cx, 211, { align: 'center' });

  // Footer divider
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.3);
  doc.line(MARGIN + 20, H - 20, W - MARGIN - 20, H - 20);
  setFont('normal', 7.5, [100, 116, 139]);
  doc.text('NPL 2027 Admin Export — Confidential', cx, H - 14, { align: 'center' });
  doc.text(`Page 1 of ${totalPages}`, cx, H - 8, { align: 'center' });

  // ======================================================
  // PAGES 2+: One player per page
  // ======================================================
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    doc.addPage();
    const pageNum = i + 2;

    // Header
    drawPageHeader(`Player ${i + 1} of ${rows.length}`);

    let y = 24;

    // ---- Player photo (left column) ----
    const PHOTO_X = MARGIN;
    const PHOTO_Y = y;
    const PHOTO_W = 48;
    const PHOTO_H = 54;

    // Photo frame
    drawRect(PHOTO_X, PHOTO_Y, PHOTO_W, PHOTO_H, [13, 36, 92], 3);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.5);
    doc.roundedRect(PHOTO_X, PHOTO_Y, PHOTO_W, PHOTO_H, 3, 3, 'S');

    const photoSrc = r.playerPhotoDataUrl || r.playerPhotoThumbDataUrl || '';
    if (photoSrc) {
      const img = await loadImage(photoSrc);
      if (img) {
        addImageToPdf(doc, img, PHOTO_X + 1, PHOTO_Y + 1, PHOTO_W - 2, PHOTO_H - 2);
      } else {
        setFont('normal', 8, MUTED);
        doc.text('No Photo', PHOTO_X + PHOTO_W / 2, PHOTO_Y + PHOTO_H / 2, { align: 'center' });
      }
    } else {
      setFont('normal', 8, MUTED);
      doc.text('No Photo', PHOTO_X + PHOTO_W / 2, PHOTO_Y + PHOTO_H / 2, { align: 'center' });
    }

    // ---- Right column: name, reg ID, status ----
    const INFO_X = PHOTO_X + PHOTO_W + 8;
    const INFO_W = CONTENT_W - PHOTO_W - 8;

    // Status badge
    const statusColor = r.status === 'Approved' ? GREEN : r.status === 'Rejected' ? RED : AMBER;
    drawRect(INFO_X, PHOTO_Y, INFO_W, 7, statusColor, 2);
    setFont('bold', 7.5, WHITE);
    doc.text(r.status.toUpperCase(), INFO_X + INFO_W / 2, PHOTO_Y + 4.8, { align: 'center' });

    // Name
    setFont('bold', 16, WHITE);
    const nameLines = doc.splitTextToSize(r.fullName || '—', INFO_W);
    doc.text(nameLines, INFO_X, PHOTO_Y + 14);

    // Reg ID
    setFont('bold', 10, GOLD);
    doc.text(r.regId || '', INFO_X, PHOTO_Y + 14 + nameLines.length * 7);

    // Role pill
    const roleY = PHOTO_Y + 14 + nameLines.length * 7 + 7;
    drawRect(INFO_X, roleY, INFO_W * 0.55, 7, [13, 36, 92], 2);
    setFont('bold', 7.5, [186, 230, 253]);
    doc.text(r.playingRole || '—', INFO_X + 3, roleY + 4.8);

    // Aadhaar verified badge
    if (r.aadhaarVerhoeffValid) {
      const aX = INFO_X + INFO_W * 0.55 + 4;
      drawRect(aX, roleY, INFO_W * 0.4, 7, [22, 101, 52], 2);
      setFont('bold', 6.5, [134, 239, 172]);
      doc.text('✔ Aadhaar Verified', aX + 2, roleY + 4.8);
    }

    y = PHOTO_Y + PHOTO_H + 6;

    // ---- Horizontal divider ----
    doc.setDrawColor(...[30, 58, 138]);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, y, W - MARGIN, y);
    y += 5;

    // ---- Details grid (2 columns) ----
    const detailFields = [
      ['Mobile / WhatsApp', r.mobile ? `+91 ${r.mobile}` : '—'],
      ['Age',               r.age ? `${r.age} years` : '—'],
      ['Taluka',            r.taluka || '—'],
      ['Pincode',           r.pincode || '—'],
      ['Village / Ward',    r.villageOrWard || '—'],
      ['Club / Team',       r.affiliatedClub || '—'],
      ['Batting Style',     r.battingStyle || '—'],
      ['Bowling Style',     r.bowlingStyle || '—'],
      ['Jersey Size',       r.tshirtSize || '—'],
      ['WhatsApp Sent',     r.whatsappSent ? 'Yes' : 'No'],
      ['Aadhaar (Masked)',  r.aadhaarMasked || (r.addedByAdmin ? 'Admin Entry' : '—')],
      ['Registered At',     r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN') : '—'],
    ];

    const colW = CONTENT_W / 2 - 3;
    const rowH = 10.5;
    let col = 0;
    let rowStart = y;

    detailFields.forEach((field, idx) => {
      const fx = MARGIN + (col === 0 ? 0 : colW + 6);
      const fy = rowStart + Math.floor(idx / 2) * rowH;

      // Row background (alternating)
      if (Math.floor(idx / 2) % 2 === 0) {
        drawRect(fx, fy, colW, rowH, [11, 34, 86]);
      }

      setFont('normal', 7, MUTED);
      doc.text(field[0], fx + 3, fy + 4);
      setFont('bold', 8.5, WHITE);
      const valLines = doc.splitTextToSize(String(field[1]), colW - 6);
      doc.text(valLines[0], fx + 3, fy + 8.2);

      col = col === 0 ? 1 : 0;
    });

    y = rowStart + Math.ceil(detailFields.length / 2) * rowH + 8;

    // ---- Aadhaar document thumbnails ----
    const hasFront = !!(r.aadhaarFrontDataUrl || r.aadhaarFrontThumbDataUrl);
    const hasBack  = !!(r.aadhaarBackDataUrl  || r.aadhaarBackThumbDataUrl);

    if (hasFront || hasBack) {
      // Section label
      doc.setDrawColor(...GOLD);
      doc.setLineWidth(0.3);
      doc.line(MARGIN, y, W - MARGIN, y);
      y += 4;
      setFont('bold', 8, GOLD);
      doc.text('AADHAAR CARD DOCUMENTS', MARGIN, y + 3.5);
      y += 8;

      const thumbW = 70, thumbH = 44;
      const docs = [
        { label: 'Aadhaar Front', src: r.aadhaarFrontDataUrl || r.aadhaarFrontThumbDataUrl },
        { label: 'Aadhaar Back',  src: r.aadhaarBackDataUrl  || r.aadhaarBackThumbDataUrl  },
      ];

      for (let d = 0; d < docs.length; d++) {
        const dx = MARGIN + d * (thumbW + 10);
        const dy = y;
        drawRect(dx, dy, thumbW, thumbH, [13, 36, 92], 2);
        doc.setDrawColor(...[30, 58, 138]);
        doc.setLineWidth(0.3);
        doc.roundedRect(dx, dy, thumbW, thumbH, 2, 2, 'S');

        if (docs[d].src) {
          const img = await loadImage(docs[d].src);
          if (img) addImageToPdf(doc, img, dx + 1, dy + 1, thumbW - 2, thumbH - 2);
        }

        setFont('normal', 6.5, MUTED);
        doc.text(docs[d].label, dx + thumbW / 2, dy + thumbH + 4, { align: 'center' });
      }

      y += thumbH + 10;
    }

    drawPageFooter(pageNum, totalPages);
  }

  return doc;
}

document.getElementById('adm-export-pdf-btn').addEventListener('click', async () => {
  const btn = document.getElementById('adm-export-pdf-btn');

  if (!window.jspdf) {
    alert('PDF library is still loading. Please wait a moment and try again.');
    return;
  }

  const rows = cachedRegistrations;
  if (!rows || rows.length === 0) {
    alert('No players to export. Load the admin panel first.');
    return;
  }

  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = '⏳ Generating PDF...';

  try {
    // cachedRegistrations already has full images (backend always returns them for admin)
    const doc = await generatePlayersPDF(rows);
    const filename = `NPL-2027-Players-${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(filename);
  } catch (err) {
    alert(`PDF export failed: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
});

// ==================== PHONEPE QR CODE ====================
(function generatePhonePeQR() {
  const el = document.getElementById('phonepe-qr-canvas');
  if (!el) return;
  function tryRender() {
    if (typeof QRCode === 'undefined') {
      setTimeout(tryRender, 200);
      return;
    }
    el.innerHTML = '';
    new QRCode(el, {
      text: 'upi://pay?pa=8975430383@ybl&pn=Samina%20Begam%20Majeed&am=300&cu=INR&tn=NPL2027%20Registration%20Fee',
      width: 180,
      height: 180,
      colorDark: '#000000',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M,
    });
  }
  tryRender();
})();

// ==================== INITIALIZATION ====================
updateEligibilityUI();
setInterval(() => {
  const wasClosed = form.classList.contains('form-closed');
  const nowClosed = isRegistrationClosed();
  if (wasClosed !== nowClosed) {
    updateEligibilityUI();
  } else {
    updateRegistrationDeadlineUI();
  }
}, 1000);

// Auto-refresh Admin Panel every 15s from shared Cloudflare D1 when visible
setInterval(() => {
  if (
    NPLStorage.isRemoteMode() &&
    document.visibilityState === 'visible' &&
    isAdminLoggedIn() &&
    !adminView.classList.contains('hidden')
  ) {
    loadAdminRegistrations();
  }
}, 15000);

if (window.location.hash === '#admin') {
  showView('admin');
} else {
  showView('dashboard');
}
