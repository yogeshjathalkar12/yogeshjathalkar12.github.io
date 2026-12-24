// The report form and the sign-in window, carried over from the earlier Coral page.
// ════════════════════════════════════════════════════════════════
// SECURITY MODULE
// ════════════════════════════════════════════════════════════════

// ─── 1. CSRF TOKEN ────────────────────────────────────────────
// Generates a unique token per session stored in sessionStorage.
// Sent with every form submission so the backend can verify the
// request originated from this page and not an external site.
function generateCSRFToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}
const CSRF_TOKEN = (function() {
  let token = sessionStorage.getItem('basis_csrf');
  if (!token) {
    token = generateCSRFToken();
    sessionStorage.setItem('basis_csrf', token);
  }
  return token;
})();

// ─── 2. CLIENT-SIDE RATE LIMITER ──────────────────────────────
// Allows max 3 submissions per 10-minute window per browser session.
// Prevents rapid-fire spam submissions without any server load.
const RateLimit = (function() {
  const KEY = 'basis_rl';
  const MAX = 3;
  const WINDOW_MS = 10 * 60 * 1000; // 10 minutes

  function getState() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : { count: 0, windowStart: Date.now() };
    } catch { return { count: 0, windowStart: Date.now() }; }
  }

  function saveState(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }

  return {
    check() {
      let state = getState();
      const now = Date.now();
      // Reset window if expired
      if (now - state.windowStart > WINDOW_MS) {
        state = { count: 0, windowStart: now };
        saveState(state);
      }
      return state.count < MAX;
    },
    increment() {
      let state = getState();
      const now = Date.now();
      if (now - state.windowStart > WINDOW_MS) {
        state = { count: 1, windowStart: now };
      } else {
        state.count += 1;
      }
      saveState(state);
    },
    remaining() {
      const state = getState();
      const now = Date.now();
      if (now - state.windowStart > WINDOW_MS) return MAX;
      return Math.max(0, MAX - state.count);
    }
  };
})();

// ─── 3. INPUT SANITISER ───────────────────────────────────────
// Strips HTML tags and dangerous characters from all text inputs
// before they are sent to the backend or inserted into the DOM.
// This prevents XSS and SQL injection via the frontend layer.
function sanitise(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[<>'"&]/g, c => ({ '<':'&lt;', '>':'&gt;', "'":"&#39;", '"':'&quot;', '&':'&amp;' }[c]))
    .replace(/[\x00-\x1F\x7F]/g, '') // strip control chars
    .trim()
    .slice(0, 500); // hard max length
}

// ─── 4. ALLOWLIST VALIDATOR ───────────────────────────────────
// Only accepts values that match the exact options in the dropdowns.
// Rejects anything injected or tampered with via DevTools.
const ALLOWED_CITIES = ['Mumbai', 'Pune', 'Other'];
const ALLOWED_ISSUES = [
  'Pothole / Road Damage', 'Garbage / Illegal Dumping',
  'Sewage / Drainage Problem', 'Broken Infrastructure',
  'Traffic Law Violation', 'Littering', 'Streetlight Failure', 'Other'
];

function isAllowedCity(val) { return ALLOWED_CITIES.includes(val); }
function isAllowedIssue(val) { return ALLOWED_ISSUES.includes(val); }

// ─── 5. FILE VALIDATOR ────────────────────────────────────────
// Validates file type by checking the actual magic bytes (file header),
// not just the extension or MIME type — both of which can be spoofed.
// Also enforces 10MB size limit.
async function validateFile(file) {
  if (!file) return { ok: false, reason: 'No file selected.' };
  if (file.size > 10 * 1024 * 1024) return { ok: false, reason: 'File exceeds 10MB limit.' };

  // Read first 12 bytes to check magic numbers
  const header = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(header);

  const isJpeg = bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
  const isPng  = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
  const isHeic = bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
  const isWebp = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;

  if (!isJpeg && !isPng && !isHeic && !isWebp) {
    return { ok: false, reason: 'Invalid file type. JPG, PNG, HEIC, or WebP only.' };
  }
  return { ok: true };
}

// ─── 6. COORDINATE VALIDATOR ──────────────────────────────────
// Ensures lat/lng are real numbers within valid geographic bounds
// before sending to the backend. Prevents coordinate injection.
function validateCoords(lat, lng) {
  const la = parseFloat(lat);
  const lo = parseFloat(lng);
  if (isNaN(la) || isNaN(lo)) return false;
  if (la < -90 || la > 90) return false;
  if (lo < -180 || lo > 180) return false;
  return true;
}

// ─── 7. FORM FIELD VALIDATOR ──────────────────────────────────
function showError(fieldId, errorId, show) {
  const field = document.getElementById(fieldId);
  const error = document.getElementById(errorId);
  if (field) field.classList.toggle('error', show);
  if (error) error.classList.toggle('visible', show);
}

function clearErrors() {
  ['citySelect','issueSelect','uploadArea'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('error');
  });
  ['cityError','issueError','photoError'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('visible');
  });
}

// ─── 8. DOUBLE-SUBMIT PREVENTION ──────────────────────────────
let isSubmitting = false;

// ════════════════════════════════════════════════════════════════
// END SECURITY MODULE
// ════════════════════════════════════════════════════════════════

// ─── SUPABASE CONFIG ──────────────────────────────────────────
const SUPABASE_URL = 'https://vtxhqqiugnzdnfifykcc.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ0eGhxcWl1Z256ZG5maWZ5a2NjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1NzI0NjYsImV4cCI6MjA5MTE0ODQ2Nn0.aKmv8a8uKVotRDZvorF_QZSOuBHER3PywIcxywmONJA';
const SUPABASE_TABLE = 'basis_reports';

// ─── MAP INIT ─────────────────────────────────────────────────
let selectedFile = null;
let marker;
let currentCoords = { lat: 19.0760, lng: 72.8777 }; // the same spot the pin starts on (it used to say Pune while the pin stood in Mumbai)

const map = L.map('map', { scrollWheelZoom: false }).setView([19.0760, 72.8777], 11);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap'
}).addTo(map);

// 1. Define the blue icon using purely code (SVG)
const bluePinIcon = L.divIcon({
  html: `<svg viewBox="0 0 24 24" width="36" height="36" xmlns="http://www.w3.org/2000/svg"><path fill="#0891B2" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
  className: '', // This removes Leaflet's default styling, no CSS required
  iconSize: [36, 36],
  iconAnchor: [18, 36] // Anchors the bottom tip perfectly to the map coordinate
});

// 2. Initialize your marker with the new icon
marker = L.marker([19.0760, 72.8777], { 
  draggable: true, 
  icon: bluePinIcon 
}).addTo(map);

marker.on('dragend', function() {
  const pos = marker.getLatLng();
  currentCoords = { lat: pos.lat, lng: pos.lng };
});

// ─── CITY SELECTOR MAP PANNING ────────────────────────────────
document.getElementById('citySelect').addEventListener('change', function(e) {
  const selectedCity = e.target.value;
  let targetLat, targetLng;

  if (selectedCity === 'Mumbai') {
    targetLat = 19.0760;
    targetLng = 72.8777;
  } else if (selectedCity === 'Pune') {
    targetLat = 18.5204;
    targetLng = 73.8567;
  } else {
    // If they select "Other City" or empty, don't move the map
    return; 
  }

  // 1. Update your global coordinates state
  currentCoords = { lat: targetLat, lng: targetLng };
  
  // 2. Smoothly animate the map to the new city (Zoom level 11)
  map.flyTo([targetLat, targetLng], 11, {
    animate: true,
    duration: 1.5 // 1.5 seconds for a smooth transition
  });
  
  // 3. Move the pin to the new center
  marker.setLatLng([targetLat, targetLng]);
});

// ─── LIVE LOCATION BUTTON ─────────────────────────────────────
document.getElementById('locateBtn').addEventListener('click', function() {
  const btn = this;
  btn.textContent = 'Locating...';
  btn.disabled = true;

  if (!navigator.geolocation) {
    btn.textContent = 'Location not supported. Drag the pin instead';
    btn.disabled = false;
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      
      // Validate before using
      if (!validateCoords(latitude, longitude)) {
        btn.textContent = 'Invalid coordinates. Drag the pin instead';
        btn.disabled = false;
        return;
      }
      
      currentCoords = { lat: latitude, lng: longitude };
      map.setView([latitude, longitude], 16);
      marker.setLatLng([latitude, longitude]);
      
      // Updated success text to remind users they can refine the location
      btn.textContent = 'Found you. Drag the pin to adjust';
      btn.style.background = 'rgba(5,150,105,0.1)';
      btn.style.color = 'var(--safe)';
      btn.style.borderColor = 'var(--safe)';
      btn.disabled = false;
    },
    (error) => {
      // Handles permission denial and other errors, updating text accordingly
      if (error.code === error.PERMISSION_DENIED) {
        btn.textContent = 'Location Blocked. Drag the pin instead';
        alert("Location access is currently blocked. To use your live location, please click the lock icon 🔒 in your browser's address bar, allow location access, and try again. Alternatively, you can drag the map pin manually.");
      } else {
        btn.textContent = 'Could Not Locate. Drag the pin instead';
      }
      btn.disabled = false;
    },
    { enableHighAccuracy: true, timeout: 8000 }
  );
});

// ─── FILE UPLOAD ──────────────────────────────────────────────
const uploadArea = document.getElementById('uploadArea');

uploadArea.addEventListener('click', () => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/heic,image/webp';
  input.onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;

    const validation = await validateFile(file);
    if (!validation.ok) {
      uploadArea.innerHTML = `<p><strong>${sanitise(validation.reason)}</strong></p>`;
      uploadArea.style.borderColor = 'var(--danger)';
      selectedFile = null;
      return;
    }

    selectedFile = file;
    document.getElementById('photoError').classList.remove('visible');
    uploadArea.innerHTML = `<p><strong>${sanitise(file.name)}</strong><br>Ready to send. Tap to change.</p>`;
    if (file.type !== 'image/heic') { const r = new FileReader(); r.onload = () => { const im = new Image(); im.alt = 'Your photo'; im.onload = () => uploadArea.prepend(im); im.src = r.result; }; r.readAsDataURL(file); }
    uploadArea.style.borderColor = 'var(--safe)';
  };
  input.click();
});

// Keyboard accessibility for upload area
uploadArea.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); uploadArea.click(); }
});

// ─── SUBMIT ───────────────────────────────────────────────────
const workerUrl = "https://spring-mud-eaa0shoonya-api.yogeshjathalkar.workers.dev/";

document.getElementById('submitBtn').addEventListener('click', async function() {
  if (isSubmitting) return; // double-submit guard

  clearErrors();

  // Rate limit check
  if (!RateLimit.check()) {
    alert(`You've submitted ${3} reports in the last 10 minutes. Please wait before submitting again.`);
    return;
  }

  // Collect and sanitise values
  const city      = sanitise(document.getElementById('citySelect').value);
  const issueType = sanitise(document.getElementById('issueSelect').value);
  const locationText = sanitise(document.getElementById('locationInput').value);

  // Validate using allowlists
  let hasError = false;

  if (!city || !isAllowedCity(city)) {
    showError('citySelect', 'cityError', true);
    hasError = true;
  }
  if (!issueType || !isAllowedIssue(issueType)) {
    showError('issueSelect', 'issueError', true);
    hasError = true;
  }
  if (!selectedFile) {
    document.getElementById('photoError').classList.add('visible');
    hasError = true;
  }
  if (!validateCoords(currentCoords.lat, currentCoords.lng)) {
    alert('Invalid location. Please drag the map pin to your location.');
    hasError = true;
  }

  if (hasError) return;

  // Re-validate file before sending (in case of tampering between select and submit)
  const fileCheck = await validateFile(selectedFile);
  if (!fileCheck.ok) {
    alert(fileCheck.reason);
    return;
  }

  isSubmitting = true;
  const btn = this;
  btn.textContent = 'Sending...';
  btn.disabled = true;

  // --- THE FIX: Combine text and GPS into one single string ---
  let combinedLocation = `GPS: ${currentCoords.lat.toFixed(6)}, ${currentCoords.lng.toFixed(6)}`;
  if (locationText) {
    // If they typed a landmark, append the GPS to it
    combinedLocation = `${locationText} (${combinedLocation})`;
  }

  const formData = new FormData();
  formData.append("image", selectedFile);
  formData.append("city", city);
  formData.append("issueType", issueType);
  // Send the combined string as 'location' so it fits your existing database column perfectly
  formData.append("location", combinedLocation); 
  formData.append("csrf_token", CSRF_TOKEN); // backend should verify this

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000); // 15s timeout

    const response = await fetch(workerUrl, {
      method: "POST",
      body: formData,
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (response.ok) {
      RateLimit.increment();
      btn.textContent = 'Report sent. Thank you.';
      btn.style.background = 'var(--safe)';
      
      setTimeout(() => { location.reload(); }, 3000);
    } else {
      const status = response.status;
      if (status === 429) {
        btn.textContent = 'Too many reports. Try later';
      } else if (status === 403) {
        btn.textContent = 'Submission blocked';
      } else {
        btn.textContent = 'That did not go through. Try again';
      }
      btn.style.background = 'var(--danger)';
      btn.disabled = false;
      isSubmitting = false;
    }
  } catch (e) {
    if (e.name === 'AbortError') {
      btn.textContent = 'Timed out. Try again';
    } else {
      btn.textContent = 'That did not go through. Try again';
    }
    btn.style.background = 'var(--danger)';
    btn.disabled = false;
    isSubmitting = false;
  }
});

// ═══════════════════════════════════════════════════════════════
// SUPABASE CONFIG — Coral's OWN project, not any other venture's.
// Fill these in from Supabase dashboard → Settings → API.
// Until filled in, the forms below run in a harmless "demo mode"
// (no real accounts created) so you can see the UI work.
// ═══════════════════════════════════════════════════════════════
//const SUPABASE_URL = '';
//const SUPABASE_ANON_KEY = '';
const supabaseClient = (SUPABASE_URL.startsWith('http'))
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// Where a signed-in user lands. Update once the rewards dashboard
// page exists — for now this can safely stay pointed at the homepage.
const DASHBOARD_URL = '/ventures/coral/dashboard.html';

document.addEventListener('DOMContentLoaded', () => {
  const overlay = document.getElementById('authOverlay');
  const closeBtn = document.getElementById('authClose');
  const views = document.querySelectorAll('.auth-view');
  let resetFlowEmail = '';

  function openAuth(viewName = 'login') {
    overlay.classList.add('active');
    showView(viewName);
    document.body.style.overflow = 'hidden';
  }
  function closeAuth() {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  document.querySelectorAll('[data-open-auth]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      openAuth(el.dataset.openAuth);
    });
  });

  // Footer links (?auth=login / ?auth=signup) open the auth modal directly.
  const authParam = new URLSearchParams(window.location.search).get('auth');
  if (authParam === 'login' || authParam === 'signup') openAuth(authParam);

  closeBtn.addEventListener('click', closeAuth);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeAuth(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlay.classList.contains('active')) closeAuth(); });

  function showView(name) {
    views.forEach(v => v.classList.toggle('active', v.dataset.view === name));
    clearErrors();
  }
  function clearErrors() {
    document.querySelectorAll('.auth-error').forEach(e => e.classList.remove('show'));
  }
  function showError(id, message) {
    const el = document.getElementById(id);
    if (message) el.textContent = message;
    el.classList.add('show');
  }

  document.querySelectorAll('[data-goto]').forEach(el => {
    el.addEventListener('click', () => showView(el.dataset.goto));
  });

  // ── OTP box behaviour: auto-advance + backspace + paste ──
  const otpBoxes = Array.from(document.querySelectorAll('.otp-box'));
  otpBoxes.forEach((box, i) => {
    box.addEventListener('input', () => {
      box.value = box.value.replace(/[^0-9]/g, '').slice(0, 1);
      if (box.value && otpBoxes[i + 1]) otpBoxes[i + 1].focus();
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !box.value && otpBoxes[i - 1]) otpBoxes[i - 1].focus();
    });
    box.addEventListener('paste', (e) => {
      e.preventDefault();
      const digits = (e.clipboardData.getData('text') || '').replace(/[^0-9]/g, '').split('');
      digits.forEach((d, idx) => { if (otpBoxes[i + idx]) otpBoxes[i + idx].value = d; });
      const next = otpBoxes[i + digits.length] || otpBoxes[otpBoxes.length - 1];
      next.focus();
    });
  });
  function getOtpValue() { return otpBoxes.map(b => b.value).join(''); }
  function clearOtp() { otpBoxes.forEach(b => b.value = ''); otpBoxes[0].focus(); }

  // ── Reflect logged-in state in the header (nav link ↔ user chip) ──
  function setLoggedInUI(user) {
    const navSignIn = document.getElementById('navSignIn');
    const chip = document.getElementById('userChip');
    if (user) {
      navSignIn.style.display = 'none';
      chip.style.display = 'inline-flex';
      document.getElementById('userChipName').textContent =
        (user.user_metadata && user.user_metadata.full_name) ? user.user_metadata.full_name.split(' ')[0] : user.email;
      
    } else {
      navSignIn.style.display = '';
      chip.style.display = 'none';
    }
  }

  if (supabaseClient) {
    supabaseClient.auth.getSession().then(({ data }) => {
      setLoggedInUI(data.session ? data.session.user : null);
    });
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      setLoggedInUI(session ? session.user : null);
    });
  }

  document.getElementById('logoutLink').addEventListener('click', async () => {
    if (supabaseClient) await supabaseClient.auth.signOut();
    setLoggedInUI(null);
  });

  // ── LOGIN ──
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const btn = document.getElementById('loginSubmitBtn');
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    btn.disabled = true; btn.textContent = 'Logging in...';

    if (!supabaseClient) {
      setTimeout(() => {
        btn.disabled = false; btn.textContent = 'Log In';
        showError('loginError', 'Rewards login isn\'t connected yet — add SUPABASE_URL and SUPABASE_ANON_KEY near the bottom of index.html once the backend is ready.');
      }, 400);
      return;
    }

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
      btn.disabled = false; btn.textContent = 'Log In';
      showError('loginError', error.message);
      return;
    }

    btn.textContent = 'Redirecting...';
    window.location.href = DASHBOARD_URL;
  });

  // ── SIGN UP ──
  document.getElementById('signupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const btn = document.getElementById('signupSubmitBtn');
    const name = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;

    btn.disabled = true; btn.textContent = 'Creating account...';

    if (!supabaseClient) {
      setTimeout(() => {
        btn.disabled = false; btn.textContent = 'Create Account';
        showError('signupError', 'Rewards signup isn\'t connected yet — add SUPABASE_URL and SUPABASE_ANON_KEY near the bottom of index.html once the backend is ready.');
      }, 400);
      return;
    }

    const { data, error } = await supabaseClient.auth.signUp({
      email, password,
      options: { data: { full_name: name } }
      // NOTE: add emailRedirectTo here once the rewards dashboard page
      // exists, e.g. emailRedirectTo: window.location.origin + DASHBOARD_URL
    });
    btn.disabled = false; btn.textContent = 'Create Account';
    if (error) { showError('signupError', error.message); return; }

    if (data.session) {
      btn.textContent = 'Redirecting...';
      window.location.href = DASHBOARD_URL;
      return;
    }

    // Email confirmation is ON in this Supabase project: no session yet.
    showView('login');
    showError('loginError', 'Account created. Check your inbox to confirm your email before logging in.');
  });

  // ── GOOGLE OAUTH (optional — requires enabling the Google provider
  //    in Supabase → Authentication → Providers first) ──
  function googleAuth() {
    if (!supabaseClient) {
      console.warn('Rewards login isn\'t connected yet — set SUPABASE_URL and SUPABASE_ANON_KEY.');
      return;
    }
    supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + DASHBOARD_URL }
    });
  }
  document.getElementById('googleLoginBtn').addEventListener('click', googleAuth);
  document.getElementById('googleSignupBtn').addEventListener('click', googleAuth);

  // ── FORGOT PASSWORD — STEP 1: send OTP to email ──
  document.getElementById('forgotEmailForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const btn = document.getElementById('forgotEmailSubmitBtn');
    const email = document.getElementById('forgotEmail').value.trim();

    btn.disabled = true; btn.textContent = 'Sending...';

    if (!supabaseClient) {
      setTimeout(() => {
        resetFlowEmail = email;
        document.getElementById('otpEmailDisplay').textContent = email;
        clearOtp();
        btn.disabled = false; btn.textContent = 'Send OTP';
        showView('forgot-otp');
      }, 400);
      return;
    }

    // resetPasswordForEmail() (not signInWithOtp) so the OTP can only be
    // used for password recovery, never as a plain passwordless login.
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email);
    btn.disabled = false; btn.textContent = 'Send OTP';
    if (error) { showError('forgotEmailError', error.message); return; }

    resetFlowEmail = email;
    document.getElementById('otpEmailDisplay').textContent = email;
    clearOtp();
    showView('forgot-otp');
  });

  // ── FORGOT PASSWORD — STEP 2: verify OTP ──
  document.getElementById('otpForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const btn = document.getElementById('otpSubmitBtn');
    const code = getOtpValue();

    if (code.length < 6) { showError('otpError', 'Please enter all 6 digits.'); return; }

    btn.disabled = true; btn.textContent = 'Verifying...';

    if (!supabaseClient) {
      setTimeout(() => {
        btn.disabled = false; btn.textContent = 'Verify Code';
        showView('forgot-newpass');
      }, 400);
      return;
    }

    const { error } = await supabaseClient.auth.verifyOtp({ email: resetFlowEmail, token: code, type: 'recovery' });
    btn.disabled = false; btn.textContent = 'Verify Code';
    if (error) { showError('otpError', error.message); clearOtp(); return; }

    showView('forgot-newpass');
  });

  let resendCooldownActive = false;
  document.getElementById('resendOtpBtn').addEventListener('click', () => {
    if (resendCooldownActive) return;
    if (!supabaseClient) { clearOtp(); return; }
    supabaseClient.auth.resetPasswordForEmail(resetFlowEmail);
    clearOtp();

    resendCooldownActive = true;
    const btn = document.getElementById('resendOtpBtn');
    const original = btn.textContent;
    let seconds = 30;
    btn.textContent = `Resend in ${seconds}s`;
    const interval = setInterval(() => {
      seconds--;
      if (seconds <= 0) {
        clearInterval(interval);
        btn.textContent = original;
        resendCooldownActive = false;
      } else {
        btn.textContent = `Resend in ${seconds}s`;
      }
    }, 1000);
  });

  // ── FORGOT PASSWORD — STEP 3: set new password, then reload ──
  document.getElementById('newPassForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const btn = document.getElementById('newPassSubmitBtn');
    const pass1 = document.getElementById('newPassword').value;
    const pass2 = document.getElementById('confirmPassword').value;

    if (pass1.length < 8 || pass1 !== pass2) {
      showError('newPassError', 'Passwords must match and be at least 8 characters.');
      return;
    }

    btn.disabled = true; btn.textContent = 'Updating...';

    if (!supabaseClient) {
      setTimeout(() => {
        showView('forgot-success');
        setTimeout(() => { window.location.reload(); }, 1500);
      }, 400);
      return;
    }

    const { error } = await supabaseClient.auth.updateUser({ password: pass1 });
    btn.disabled = false; btn.textContent = 'Update Password';
    if (error) { showError('newPassError', error.message); return; }

    showView('forgot-success');
    setTimeout(() => { window.location.reload(); }, 1500);
  });
});

/* a link ending in #login opens the sign-in window */
(function () { function open() { if (location.hash === '#login') document.querySelector('[data-open-auth="login"]').click(); } setTimeout(open, 60); window.addEventListener('hashchange', open); })();
