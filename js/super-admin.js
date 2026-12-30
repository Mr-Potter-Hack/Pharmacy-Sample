/**
 * UP Pharmacy Disclosure — Super Admin Control Plane
 *
 * Dual-mode architecture:
 * 1) Interactive Demo Mode (default local preview):
 *    Persists 3 sample shops in localStorage (`up_pharmacy_super_admin_demo_v1`)
 *    so toggles, 24-char CSPRNG key generation (SHA-256 hashed), Add Shop, and
 *    400x400 px (<95 KB) pharmacist headshot auto-resizing can be tested immediately.
 * 2) Live API Mode (Phase 2 Cloudflare Pages Functions + D1):
 *    Stores SUPER_ADMIN_KEY ONLY in sessionStorage for the active tab, calls
 *    `/api/admin/shops` with `Authorization: Bearer <key>`, and NEVER hardcodes
 *    any secret or admin key in HTML or JS.
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
   * Constants & Storage Keys
   * ------------------------------------------------------------------ */
  const DEMO_STORAGE_KEY = 'up_pharmacy_super_admin_demo_v1';
  const LIVE_KEY_SESSION = 'up_pharmacy_super_admin_live_key_v1';
  const DEFAULT_AVATAR = './photos/pharmacist-avatar.svg';
  const API_BASE = '/api/admin/shops';

  const TARGET_PHOTO_SIZE = 400;
  const MAX_PHOTO_BYTES = 95 * 1024;
  const KEY_LENGTH = 24;
  // Unambiguous high-entropy alphabet (omits 0/O, 1/l/I)
  const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

  /* ------------------------------------------------------------------
   * Sample Demo Shops (3 realistic UP medical stores)
   * ------------------------------------------------------------------ */
  function createSeedShops() {
    return [
      {
        shop_id: 'shri-balaji-hasanpur',
        domain: 'shribalajimedical.in',
        shop_name: 'Shri Balaji Medical Store',
        shop_name_hi: 'श्री बालाजी मेडिकल स्टोर',
        licence_holder: 'Rajesh Kumar Sharma',
        licence_no_20: 'UP/AMR/20/2024/001482',
        licence_no_21: 'UP/AMR/21/2024/001483',
        licence_valid_upto: '31 Dec 2029',
        district: 'Amroha',
        address: 'Shop No. 14, Near Subhash Chowk, Main Road Hasanpur, Distt. Amroha, UP – 244241',
        address_hi: 'दुकान नं. 14, सुभाष चौक के पास, मेन रोड हसनपुर, जिला अमरोहा, उत्तर प्रदेश – 244241',
        phone: '+91 98370 00142',
        whatsapp: '919837000142',
        pharmacist_name: 'Arpit Kumar Verma',
        pharmacist_name_hi: 'अर्पित कुमार वर्मा',
        pharmacist_qualification: 'B.Pharm (Registered Pharmacist)',
        pharmacist_reg_no: 'UPPC/148920',
        pharmacist_reg_valid: '31 Dec 2028',
        pharmacist_photo: DEFAULT_AVATAR,
        can_self_edit: 1,
        is_active: 1,
        mode: 'retail',
        max_bulk_per_day: 2,
        admin_key_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        last_updated_display: '29 Dec 2026, 18:45 IST'
      },
      {
        shop_id: 'verma-med-amroha',
        domain: 'vermamedicoamroha.in',
        shop_name: 'Verma Medical Hall',
        shop_name_hi: 'वर्मा मेडिकल हॉल',
        licence_holder: 'Mahesh Chandra Verma',
        licence_no_20: 'UP/AMR/20/2023/000918',
        licence_no_21: 'UP/AMR/21/2023/000919',
        licence_valid_upto: '30 Sep 2028',
        district: 'Amroha',
        address: 'Station Road, Opp. District Hospital Gate, Amroha, UP – 244221',
        address_hi: 'स्टेशन रोड, जिला अस्पताल गेट के सामने, अमरोहा, उत्तर प्रदेश – 244221',
        phone: '+91 94121 00488',
        whatsapp: '919412100488',
        pharmacist_name: 'Priya Agarwal',
        pharmacist_name_hi: 'प्रिया अग्रवाल',
        pharmacist_qualification: 'D.Pharm (Registered Pharmacist)',
        pharmacist_reg_no: 'UPPC/172305',
        pharmacist_reg_valid: '31 Dec 2029',
        pharmacist_photo: DEFAULT_AVATAR,
        can_self_edit: 0,
        is_active: 1,
        mode: 'hospital',
        max_bulk_per_day: 2,
        admin_key_hash: '',
        last_updated_display: '28 Dec 2026, 11:20 IST'
      },
      {
        shop_id: 'khan-drug-gajraula',
        domain: 'khandrughouse.in',
        shop_name: 'Khan Drug House',
        shop_name_hi: 'खान ड्रग हाउस',
        licence_holder: 'Imran Khan',
        licence_no_20: 'UP/AMR/20/2025/002011',
        licence_no_21: 'UP/AMR/21/2025/002012',
        licence_valid_upto: '31 Mar 2030',
        district: 'Amroha',
        address: 'Chopla Crossing, NH-9 Service Road, Gajraula, Distt. Amroha, UP – 244235',
        address_hi: 'चौपला क्रॉसिंग, एनएच-9 सर्विस रोड, गजरौला, जिला अमरोहा, उत्तर प्रदेश – 244235',
        phone: '+91 97560 00731',
        whatsapp: '919756000731',
        pharmacist_name: 'Farhan Siddiqui',
        pharmacist_name_hi: 'फरहान सिद्दीकी',
        pharmacist_qualification: 'D.Pharm (Registered Pharmacist)',
        pharmacist_reg_no: 'UPPC/184512',
        pharmacist_reg_valid: '31 Dec 2028',
        pharmacist_photo: DEFAULT_AVATAR,
        can_self_edit: 1,
        is_active: 0,
        mode: 'retail',
        max_bulk_per_day: 2,
        admin_key_hash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
        last_updated_display: '12 Dec 2026, 09:15 IST'
      }
    ];
  }

  /* ------------------------------------------------------------------
   * Application State
   * ------------------------------------------------------------------ */
  const state = {
    mode: 'demo', // 'demo' | 'live'
    liveKey: '',
    shops: [],
    activeTab: 'shops',
    addPhotoDataUrl: DEFAULT_AVATAR,
    addPhotoSizeKb: 0,
    modalPhotoShopId: null,
    modalPhotoDataUrl: DEFAULT_AVATAR,
    modalPhotoSizeKb: 0,
    modalPhotoDirty: false,
    lastPlainKey: '',
    lastWhatsAppMsg: ''
  };

  /* ------------------------------------------------------------------
   * DOM & Formatting Helpers
   * ------------------------------------------------------------------ */
  const $ = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanDomain(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '');
  }

  function isTempDomain(domain) {
    return /\.pages\.dev$/i.test(domain) || /\.pages\.dev\b/i.test(domain) || /localhost|127\.0\.0\.1/i.test(domain);
  }

  function sanitizeSlug(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function getISTParts(date = new Date()) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).formatToParts(date);

    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    const hh = map.hour === '24' ? '00' : map.hour;
    const mm = map.minute;
    const ss = map.second;
    const monIdx = Math.max(0, Math.min(11, Number(map.month) - 1));
    return {
      iso: `${map.year}-${map.month}-${map.day}T${hh}:${mm}:${ss}+05:30`,
      display: `${map.day} ${months[monIdx]} ${map.year}, ${hh}:${mm} IST`,
      clock: `${hh}:${mm}:${ss} IST`
    };
  }

  function startISTClock() {
    const tick = () => {
      const el = $('ist-clock-badge');
      if (el) el.textContent = getISTParts().clock;
    };
    tick();
    window.setInterval(tick, 1000);
  }

  function showToast(message, type = 'ok') {
    const container = $('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const cls = type === 'error' ? 'err' : type === 'warn' ? 'warn' : 'ok';
    toast.className = `toast ${cls}`;
    toast.setAttribute('role', 'status');

    const icon = type === 'error'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
      : type === 'warn'
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>';

    toast.innerHTML = `${icon}<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  /* ------------------------------------------------------------------
   * Cryptography Helpers (CSPRNG 24-char Key + SHA-256 Digest)
   * ------------------------------------------------------------------ */
  function generateAccessKey(length = KEY_LENGTH) {
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
      throw new Error('Secure random generator (crypto.getRandomValues) is unavailable in this browser.');
    }
    const maxByte = 256 - (256 % KEY_ALPHABET.length); // rejection sampling to avoid modulo bias
    let out = '';
    while (out.length < length) {
      const buf = new Uint8Array(length);
      window.crypto.getRandomValues(buf);
      for (let i = 0; i < buf.length && out.length < length; i++) {
        if (buf[i] < maxByte) {
          out += KEY_ALPHABET[buf[i] % KEY_ALPHABET.length];
        }
      }
    }
    return out;
  }

  async function sha256Hex(text) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto SHA-256 is unavailable (requires HTTPS or localhost).');
    }
    const encoded = new TextEncoder().encode(String(text));
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function copyTextToClipboard(text, successLabel) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(successLabel);
    } catch {
      showToast('Copy failed — please select and copy manually.', 'error');
    }
  }

  /* ------------------------------------------------------------------
   * Photo Resize & Compression (400×400 px JPG < 95 KB, bias 0.22)
   * ------------------------------------------------------------------ */
  function dataUrlByteLength(dataUrl) {
    const idx = dataUrl.indexOf(',');
    if (idx === -1) return 0;
    const base64 = dataUrl.slice(idx + 1);
    return Math.round((base64.length * 3) / 4);
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const bin = atob(parts[1]);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return new Blob([buf], { type: mime });
  }

  function downloadDataUrlJpg(dataUrl, shopId) {
    if (!String(dataUrl || '').startsWith('data:image/jpeg')) {
      showToast('Upload a photo first to download the resized JPG.', 'warn');
      return;
    }
    const blob = dataUrlToBlob(dataUrl);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeSlug(shopId) || 'pharmacist'}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded ${a.download}`);
  }

  function resizePharmacistPhotoToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
        reject(new Error('Please choose a JPG, PNG, or WebP image file.'));
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          URL.revokeObjectURL(objectUrl);
          const canvas = document.createElement('canvas');
          canvas.width = TARGET_PHOTO_SIZE;
          canvas.height = TARGET_PHOTO_SIZE;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, TARGET_PHOTO_SIZE, TARGET_PHOTO_SIZE);

          // Square crop biased slightly upward (0.22) for faces/headroom
          const srcW = img.naturalWidth || img.width;
          const srcH = img.naturalHeight || img.height;
          const side = Math.min(srcW, srcH);
          const sx = Math.round((srcW - side) / 2);
          const sy = Math.round((srcH - side) * 0.22);

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_PHOTO_SIZE, TARGET_PHOTO_SIZE);

          let quality = 0.86;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          let bytes = dataUrlByteLength(dataUrl);

          while (bytes > MAX_PHOTO_BYTES && quality > 0.34) {
            quality -= 0.06;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
            bytes = dataUrlByteLength(dataUrl);
          }

          resolve({
            dataUrl,
            width: TARGET_PHOTO_SIZE,
            height: TARGET_PHOTO_SIZE,
            sizeKb: Math.max(1, Math.round(bytes / 1024)),
            quality: Math.round(quality * 100)
          });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not decode the selected image file.'));
      };
      img.src = objectUrl;
    });
  }

  /* ------------------------------------------------------------------
   * Local Demo Storage & Live API Helpers
   * ------------------------------------------------------------------ */
  function normalizeShop(raw) {
    return {
      shop_id: sanitizeSlug(raw.shop_id) || 'shop',
      domain: cleanDomain(raw.domain),
      shop_name: String(raw.shop_name || '').trim(),
      shop_name_hi: String(raw.shop_name_hi || '').trim(),
      licence_holder: String(raw.licence_holder || '').trim(),
      licence_no_20: String(raw.licence_no_20 || '').trim(),
      licence_no_21: String(raw.licence_no_21 || '').trim(),
      licence_valid_upto: String(raw.licence_valid_upto || '').trim(),
      district: String(raw.district || '').trim(),
      address: String(raw.address || '').trim(),
      address_hi: String(raw.address_hi || '').trim(),
      phone: String(raw.phone || '').trim(),
      whatsapp: String(raw.whatsapp || '').trim(),
      pharmacist_name: String(raw.pharmacist_name || '').trim(),
      pharmacist_name_hi: String(raw.pharmacist_name_hi || '').trim(),
      pharmacist_qualification: String(raw.pharmacist_qualification || 'D.Pharm (Registered Pharmacist)').trim(),
      pharmacist_reg_no: String(raw.pharmacist_reg_no || '').trim(),
      pharmacist_reg_valid: String(raw.pharmacist_reg_valid || '').trim(),
      pharmacist_photo: String(raw.pharmacist_photo || DEFAULT_AVATAR).trim() || DEFAULT_AVATAR,
      can_self_edit: Number(raw.can_self_edit) ? 1 : 0,
      is_active: raw.is_active === 0 || raw.is_active === '0' || raw.is_active === false ? 0 : 1,
      mode: String(raw.mode || 'retail').toLowerCase() === 'hospital' ? 'hospital' : 'retail',
      max_bulk_per_day: Math.max(1, Math.min(20, Number(raw.max_bulk_per_day) || 2)),
      admin_key_hash: String(raw.admin_key_hash || '').trim(),
      last_updated_display: String(raw.last_updated_display || getISTParts().display).trim()
    };
  }

  function loadDemoShops() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map(normalizeShop);
        }
      }
    } catch {
      // ignore corrupted storage and re-seed
    }
    const seed = createSeedShops();
    saveDemoShops(seed);
    return seed;
  }

  function saveDemoShops(shops) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(shops));
    } catch (err) {
      showToast('Browser storage quota exceeded — try smaller photo or Reset Demo.', 'error');
      throw err;
    }
  }

  async function apiRequest(path, options = {}) {
    const headers = Object.assign(
      { Authorization: `Bearer ${state.liveKey}` },
      options.body ? { 'Content-Type': 'application/json' } : {},
      options.headers || {}
    );
    const resp = await fetch(path, Object.assign({}, options, { headers }));
    let data = null;
    const text = await resp.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { error: text || `HTTP ${resp.status}` };
    }
    if (!resp.ok) {
      const msg = (data && (data.error || data.message)) || `API request failed (HTTP ${resp.status})`;
      throw new Error(msg);
    }
    return data;
  }

  async function fetchShops() {
    if (state.mode === 'live') {
      const data = await apiRequest(API_BASE, { method: 'GET' });
      const list = Array.isArray(data) ? data : (Array.isArray(data && data.shops) ? data.shops : []);
      state.shops = list.map(normalizeShop);
    } else {
      state.shops = loadDemoShops();
    }
    const syncEl = $('last-sync-badge');
    if (syncEl) syncEl.textContent = `Synced: ${getISTParts().display}`;
    renderAll();
  }

  async function patchShop(shopId, patch, successMessage) {
    const idx = state.shops.findIndex((s) => s.shop_id === shopId);
    if (idx === -1) return null;

    if (state.mode === 'live') {
      const res = await apiRequest(`${API_BASE}/${encodeURIComponent(shopId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      });
      const updated = (res && res.shop) ? normalizeShop(res.shop) : normalizeShop(Object.assign({}, state.shops[idx], patch));
      state.shops[idx] = updated;
    } else {
      const updated = normalizeShop(Object.assign({}, state.shops[idx], patch));
      state.shops[idx] = updated;
      saveDemoShops(state.shops);
    }

    renderAll();
    if (successMessage) showToast(successMessage);
    return state.shops[idx];
  }

  async function createShop(newShop) {
    if (state.mode === 'live') {
      const res = await apiRequest(API_BASE, {
        method: 'POST',
        body: JSON.stringify(newShop)
      });
      const created = (res && res.shop) ? normalizeShop(res.shop) : normalizeShop(newShop);
      state.shops.unshift(created);
      renderAll();
      return { shop: created, serverPlainKey: res && res.plain_key ? String(res.plain_key) : '' };
    }

    if (state.shops.some((s) => s.shop_id === newShop.shop_id)) {
      throw new Error(`A shop with shop_id "${newShop.shop_id}" already exists.`);
    }
    if (state.shops.some((s) => s.domain && s.domain === newShop.domain)) {
      throw new Error(`Domain "${newShop.domain}" is already assigned to another shop.`);
    }

    const created = normalizeShop(newShop);
    state.shops.unshift(created);
    saveDemoShops(state.shops);
    renderAll();
    return { shop: created, serverPlainKey: '' };
  }

  /* ------------------------------------------------------------------
   * Rendering (KPIs + Shops Table)
   * ------------------------------------------------------------------ */
  function renderModeChrome() {
    const pill = $('mode-banner-pill');
    const storageBadge = $('storage-mode-badge');
    const resetBtn = $('btn-reset-demo');
    const subtitle = $('topbar-subtitle');

    if (state.mode === 'live') {
      pill.textContent = 'Live API Connected';
      pill.classList.add('live');
      storageBadge.textContent = 'Storage: Cloudflare D1 (/api/admin/shops)';
      resetBtn.hidden = true;
      subtitle.textContent = 'Live Multi-Tenant Operator Session';
    } else {
      pill.textContent = 'Interactive Demo Mode';
      pill.classList.remove('live');
      storageBadge.textContent = 'Storage: localStorage demo';
      resetBtn.hidden = false;
      subtitle.textContent = 'Local Preview · 3 Sample UP Stores';
    }
  }

  function renderKPIs() {
    const total = state.shops.length;
    const selfServeActive = state.shops.filter((s) => s.is_active === 1 && s.can_self_edit === 1).length;
    const managed = state.shops.filter((s) => s.can_self_edit === 0).length;
    const paused = state.shops.filter((s) => s.is_active === 0).length;

    $('kpi-total').textContent = String(total);
    $('kpi-self-serve').textContent = String(selfServeActive);
    $('kpi-managed').textContent = String(managed);
    $('kpi-paused').textContent = String(paused);
  }

  function getFilteredShops() {
    const query = String(($('shops-search') && $('shops-search').value) || '').trim().toLowerCase();
    const filter = ($('shops-filter') && $('shops-filter').value) || 'ALL';

    return state.shops.filter((shop) => {
      if (filter === 'SELF_SERVE' && shop.can_self_edit !== 1) return false;
      if (filter === 'MANAGED' && shop.can_self_edit !== 0) return false;
      if (filter === 'ACTIVE' && shop.is_active !== 1) return false;
      if (filter === 'PAUSED' && shop.is_active !== 0) return false;
      if (filter === 'HOSPITAL' && shop.mode !== 'hospital') return false;

      if (!query) return true;
      const haystack = [
        shop.shop_name,
        shop.shop_name_hi,
        shop.shop_id,
        shop.domain,
        shop.district,
        shop.pharmacist_name,
        shop.licence_no_20
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  }

  function renderShopsTable() {
    const tbody = $('shops-table-body');
    const countLabel = $('shops-count-label');
    const rows = getFilteredShops();

    countLabel.textContent = `${rows.length} of ${state.shops.length} shown`;

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No pharmacies match the current filter or search query.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((shop) => {
      const photoSrc = escapeHtml(shop.pharmacist_photo || DEFAULT_AVATAR);
      const safeDomain = cleanDomain(shop.domain);
      const tempWarn = isTempDomain(safeDomain)
        ? '<span class="domain-temp-badge" title="Do not print .pages.dev on laminated QR standees">Temp Domain</span>'
        : '';
      const domainHref = safeDomain ? `https://${escapeHtml(safeDomain)}` : '#';
      const isHospital = shop.mode === 'hospital';
      const isSelfServe = shop.can_self_edit === 1;
      const isActive = shop.is_active === 1;
      const hasHash = Boolean(shop.admin_key_hash);

      return `
        <tr class="${isActive ? '' : 'is-paused'}" data-shop-id="${escapeHtml(shop.shop_id)}">
          <td>
            <div class="shop-row-identity">
              <img class="shop-thumb" src="${photoSrc}" alt="${escapeHtml(shop.pharmacist_name || shop.shop_name)}" loading="lazy" />
              <div>
                <div class="shop-meta-title">${escapeHtml(shop.shop_name)}</div>
                <div class="shop-meta-sub">
                  <span class="shop-id-chip">${escapeHtml(shop.shop_id)}</span>
                  <a class="shop-domain-link" href="${domainHref}" target="_blank" rel="noopener noreferrer">${escapeHtml(safeDomain || 'no-domain')}</a>
                  ${tempWarn}
                </div>
                <div class="muted-small">${escapeHtml(shop.district || 'UP')} · Pharmacist: ${escapeHtml(shop.pharmacist_name || '—')}</div>
              </div>
            </div>
          </td>
          <td>
            <button type="button" class="toggle-chip ${isHospital ? 'hospital' : 'off'}" data-action="toggle-mode" data-shop-id="${escapeHtml(shop.shop_id)}" title="Click to toggle Retail ↔ Hospital mode">
              ${isHospital ? 'Hospital' : 'Retail'}
            </button>
          </td>
          <td>
            <button type="button" class="toggle-chip ${isSelfServe ? 'on' : 'off'}" data-action="toggle-access" data-shop-id="${escapeHtml(shop.shop_id)}" title="Click to toggle Self-Serve ↔ Managed">
              ${isSelfServe ? 'Self-Serve (1)' : 'Managed (0)'}
            </button>
            <div class="table-meta-line">${hasHash ? 'Key hash set' : 'No key set'}</div>
          </td>
          <td>
            <button type="button" class="toggle-chip ${isActive ? 'on' : 'paused'}" data-action="toggle-status" data-shop-id="${escapeHtml(shop.shop_id)}" title="Click to toggle Active ↔ Paused">
              ${isActive ? 'Active (1)' : 'Paused (0)'}
            </button>
          </td>
          <td>
            <span class="cap-pill">${escapeHtml(String(shop.max_bulk_per_day))}/day</span>
            <div class="table-meta-line">${escapeHtml(shop.last_updated_display || '—')}</div>
          </td>
          <td class="actions-col">
            <div class="shop-actions-cell">
              <button type="button" class="btn btn-secondary btn-xs" data-action="upload-photo" data-shop-id="${escapeHtml(shop.shop_id)}">Upload Photo</button>
              <button type="button" class="btn btn-primary btn-xs" data-action="reset-key" data-shop-id="${escapeHtml(shop.shop_id)}">${hasHash ? 'Reset Key' : 'Generate Key'}</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderAll() {
    renderModeChrome();
    renderKPIs();
    renderShopsTable();
  }

  /* ------------------------------------------------------------------
   * Tabs Switching (proper .active + hidden toggling)
   * ------------------------------------------------------------------ */
  function switchTab(tabName) {
    state.activeTab = tabName;
    const tabs = document.querySelectorAll('.admin-tab');
    tabs.forEach((btn) => {
      const isMatch = btn.getAttribute('data-tab') === tabName;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });

    const panelMap = {
      shops: 'panel-shops',
      add: 'panel-add',
      guide: 'panel-guide'
    };

    Object.entries(panelMap).forEach(([key, id]) => {
      const panel = $(id);
      if (panel) panel.hidden = key !== tabName;
    });
  }

  /* ------------------------------------------------------------------
   * Operator Gate (Demo Mode & Live API Key)
   * ------------------------------------------------------------------ */
  async function enterDemoMode() {
    state.mode = 'demo';
    state.liveKey = '';
    try {
      sessionStorage.removeItem(LIVE_KEY_SESSION);
    } catch {
      // ignore
    }
    $('super-gate').hidden = true;
    $('super-shell-wrapper').hidden = false;
    switchTab('shops');
    await fetchShops();
    showToast('Entered Interactive Demo Mode (localStorage).');
  }

  async function enterLiveMode(key) {
    const trimmed = String(key || '').trim();
    const statusEl = $('live-connect-status');
    const submitBtn = $('btn-connect-live');

    if (!trimmed) {
      statusEl.textContent = 'Please paste your SUPER_ADMIN_KEY.';
      return;
    }

    submitBtn.disabled = true;
    statusEl.textContent = 'Testing GET /api/admin/shops…';

    state.liveKey = trimmed;
    try {
      const data = await apiRequest(API_BASE, { method: 'GET' });
      const list = Array.isArray(data) ? data : (Array.isArray(data && data.shops) ? data.shops : []);
      state.mode = 'live';
      state.shops = list.map(normalizeShop);
      try {
        sessionStorage.setItem(LIVE_KEY_SESSION, trimmed);
      } catch {
        // ignore
      }
      statusEl.textContent = '';
      $('super-gate').hidden = true;
      $('super-shell-wrapper').hidden = false;
      $('last-sync-badge').textContent = `Synced: ${getISTParts().display}`;
      switchTab('shops');
      renderAll();
      showToast(`Connected to Live API (${state.shops.length} shop(s)).`);
    } catch (err) {
      state.liveKey = '';
      statusEl.textContent = `Connection failed: ${err.message} (Use Interactive Demo Mode in Phase 1 before /api/admin/shops is deployed.)`;
      showToast(err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  }

  function lockPanel() {
    state.liveKey = '';
    try {
      sessionStorage.removeItem(LIVE_KEY_SESSION);
    } catch {
      // ignore
    }
    $('live-key-input').value = '';
    $('live-connect-status').textContent = '';
    $('super-shell-wrapper').hidden = true;
    $('super-gate').hidden = false;
  }

  /* ------------------------------------------------------------------
   * One-Time Access Key Modal
   * ------------------------------------------------------------------ */
  function buildWhatsAppMessage(shop, plainKey) {
    const safeDomain = cleanDomain(shop.domain) || '<your-domain.in>';
    return [
      `Namaste ${shop.licence_holder || shop.shop_name} ji,`,
      ``,
      `Aapki shop *${shop.shop_name}* ka UP Pharmacy public disclosure portal ready hai:`,
      `Public Site: https://${safeDomain}`,
      `Admin Stock Studio: https://${safeDomain}/admin.html`,
      ``,
      `Aapka Private Shop Access Key (sirf ek baar share kiya ja raha hai — kisi aur ko na bhejein):`,
      `${plainKey}`,
      ``,
      `Note: QR standee ke liye sirf permanent custom domain hi print karein. Stock hafte mein 1 baar update karne ki salah hai.`
    ].join('\n');
  }

  function openKeyModal(shop, plainKey, keyHash) {
    state.lastPlainKey = plainKey;
    state.lastWhatsAppMsg = buildWhatsAppMessage(shop, plainKey);

    $('key-modal-title').textContent = `Access Key — ${shop.shop_name}`;
    $('key-modal-shop-meta').textContent = `${shop.shop_id} · ${cleanDomain(shop.domain) || 'no domain'}`;
    $('key-plain-display').textContent = plainKey;
    $('key-hash-display').textContent = keyHash || 'Hash computed server-side';
    $('key-whatsapp-preview').textContent = state.lastWhatsAppMsg;

    const backdrop = $('key-modal-backdrop');
    backdrop.hidden = false;
    window.requestAnimationFrame(() => backdrop.classList.add('open'));
  }

  function closeKeyModal() {
    state.lastPlainKey = '';
    state.lastWhatsAppMsg = '';
    const backdrop = $('key-modal-backdrop');
    backdrop.classList.remove('open');
    window.setTimeout(() => {
      backdrop.hidden = true;
      $('key-plain-display').textContent = '—';
      $('key-hash-display').textContent = '—';
      $('key-whatsapp-preview').textContent = '—';
    }, 200);
  }

  async function generateAndAssignKey(shop) {
    try {
      const plainKey = generateAccessKey(KEY_LENGTH);
      const keyHash = await sha256Hex(plainKey);
      const updated = await patchShop(
        shop.shop_id,
        { admin_key_hash: keyHash, can_self_edit: 1 },
        `New 24-char access key hash saved for ${shop.shop_name}.`
      );
      openKeyModal(updated || shop, plainKey, keyHash);
    } catch (err) {
      showToast(err.message || 'Could not generate access key.', 'error');
    }
  }

  /* ------------------------------------------------------------------
   * Photo Upload & Auto-Resize Modal (existing shops)
   * ------------------------------------------------------------------ */
  function openPhotoModal(shop) {
    state.modalPhotoShopId = shop.shop_id;
    state.modalPhotoDataUrl = shop.pharmacist_photo || DEFAULT_AVATAR;
    state.modalPhotoSizeKb = state.modalPhotoDataUrl.startsWith('data:image/jpeg')
      ? Math.max(1, Math.round(dataUrlByteLength(state.modalPhotoDataUrl) / 1024))
      : 0;
    state.modalPhotoDirty = false;

    $('photo-modal-title').textContent = `Pharmacist Photo — ${shop.shop_name}`;
    $('photo-modal-shop-meta').textContent = `${shop.shop_id} · Pharmacist: ${shop.pharmacist_name || '—'}`;
    $('modal-photo-preview').src = state.modalPhotoDataUrl;
    $('modal-photo-file').value = '';
    $('modal-photo-status').textContent = 'Select a new photo or click "Use Default" to revert to the avatar SVG.';

    updateModalPhotoSizeUI();

    const backdrop = $('photo-modal-backdrop');
    backdrop.hidden = false;
    window.requestAnimationFrame(() => backdrop.classList.add('open'));
  }

  function closePhotoModal() {
    state.modalPhotoShopId = null;
    state.modalPhotoDirty = false;
    const backdrop = $('photo-modal-backdrop');
    backdrop.classList.remove('open');
    window.setTimeout(() => {
      backdrop.hidden = true;
    }, 200);
  }

  function updateModalPhotoSizeUI() {
    const pill = $('modal-photo-size-pill');
    const dlBtn = $('btn-modal-download-photo');
    const isJpeg = state.modalPhotoDataUrl.startsWith('data:image/jpeg');
    dlBtn.hidden = !isJpeg;
    if (isJpeg && state.modalPhotoSizeKb > 0) {
      pill.textContent = `400×400 JPG · ${state.modalPhotoSizeKb} KB`;
      pill.className = state.modalPhotoSizeKb <= 95 ? 'size-pill ok' : 'size-pill warn';
    } else {
      pill.textContent = 'Default SVG';
      pill.className = 'size-pill';
    }
  }

  async function handleModalPhotoFile(file) {
    if (!file) return;
    $('modal-photo-status').textContent = 'Resizing & compressing to 400×400 px JPG (< 95 KB)…';
    try {
      const result = await resizePharmacistPhotoToDataUrl(file);
      state.modalPhotoDataUrl = result.dataUrl;
      state.modalPhotoSizeKb = result.sizeKb;
      state.modalPhotoDirty = true;
      $('modal-photo-preview').src = result.dataUrl;
      $('modal-photo-status').textContent = `Ready! Cropped square (0.22 upward bias), resized to ${result.width}×${result.height} px JPG (${result.sizeKb} KB, Q${result.quality}). Click "Save Photo".`;
      updateModalPhotoSizeUI();
    } catch (err) {
      $('modal-photo-status').textContent = err.message;
      showToast(err.message, 'error');
    }
  }

  /* ------------------------------------------------------------------
   * Add New Shop Form (Photo Upload + Submit)
   * ------------------------------------------------------------------ */
  function updateAddPhotoSizeUI() {
    const pill = $('add-photo-size-pill');
    const dlBtn = $('btn-add-download-photo');
    const isJpeg = state.addPhotoDataUrl.startsWith('data:image/jpeg');
    dlBtn.hidden = !isJpeg;
    if (isJpeg && state.addPhotoSizeKb > 0) {
      pill.textContent = `400×400 JPG · ${state.addPhotoSizeKb} KB`;
      pill.className = state.addPhotoSizeKb <= 95 ? 'size-pill ok' : 'size-pill warn';
    } else {
      pill.textContent = 'Default SVG';
      pill.className = 'size-pill';
    }
  }

  function resetAddPhoto() {
    state.addPhotoDataUrl = DEFAULT_AVATAR;
    state.addPhotoSizeKb = 0;
    $('add-photo-preview').src = DEFAULT_AVATAR;
    $('add-photo-file').value = '';
    $('add-photo-status').textContent = 'Any JPG, PNG, or WebP photo is cropped square (upward bias 0.22 for faces), resized to 400×400 px, and iteratively compressed to JPEG under 95 KB.';
    updateAddPhotoSizeUI();
  }

  function updateAddDomainWarning() {
    const domain = cleanDomain($('add-domain').value);
    $('add-domain-warning').hidden = !isTempDomain(domain);
  }

  async function handleAddShopSubmit(e) {
    e.preventDefault();
    const submitBtn = $('btn-add-submit');
    const shopId = sanitizeSlug($('add-shop-id').value);
    const domain = cleanDomain($('add-domain').value);

    if (!shopId || shopId.length < 3) {
      showToast('Enter a valid Shop ID slug (at least 3 lowercase chars/numbers/hyphens).', 'error');
      $('add-shop-id').focus();
      return;
    }
    if (!domain || !domain.includes('.')) {
      showToast('Enter a valid custom domain (e.g. guptamedical.in).', 'error');
      $('add-domain').focus();
      return;
    }

    const canSelfEdit = Number($('add-can-self-edit').value) === 1 ? 1 : 0;
    let plainKey = '';
    let keyHash = '';

    submitBtn.disabled = true;
    try {
      if (canSelfEdit === 1) {
        plainKey = generateAccessKey(KEY_LENGTH);
        keyHash = await sha256Hex(plainKey);
      }

      const payload = {
        shop_id: shopId,
        domain,
        shop_name: $('add-shop-name').value.trim(),
        shop_name_hi: $('add-shop-name-hi').value.trim(),
        licence_holder: $('add-licence-holder').value.trim(),
        licence_no_20: $('add-licence-20').value.trim(),
        licence_no_21: $('add-licence-21').value.trim(),
        licence_valid_upto: $('add-licence-valid').value.trim(),
        district: $('add-district').value.trim(),
        address: $('add-address').value.trim(),
        address_hi: $('add-address-hi').value.trim(),
        phone: $('add-phone').value.trim(),
        whatsapp: $('add-whatsapp').value.trim(),
        pharmacist_name: $('add-pharm-name').value.trim(),
        pharmacist_name_hi: $('add-pharm-name-hi').value.trim(),
        pharmacist_qualification: $('add-pharm-qual').value.trim() || 'D.Pharm (Registered Pharmacist)',
        pharmacist_reg_no: $('add-pharm-reg').value.trim(),
        pharmacist_reg_valid: $('add-pharm-reg-valid').value.trim(),
        pharmacist_photo: state.addPhotoDataUrl || DEFAULT_AVATAR,
        can_self_edit: canSelfEdit,
        is_active: 1,
        mode: $('add-mode').value === 'hospital' ? 'hospital' : 'retail',
        max_bulk_per_day: Math.max(1, Math.min(20, Number($('add-max-bulk').value) || 2)),
        admin_key_hash: keyHash,
        last_updated_display: getISTParts().display
      };

      const { shop, serverPlainKey } = await createShop(payload);
      $('add-shop-form').reset();
      resetAddPhoto();
      updateAddDomainWarning();
      switchTab('shops');
      showToast(`Created shop "${shop.shop_name}" (${shop.shop_id}).`);

      if (canSelfEdit === 1) {
        openKeyModal(shop, serverPlainKey || plainKey, keyHash);
      }
    } catch (err) {
      showToast(err.message || 'Could not create shop.', 'error');
    } finally {
      submitBtn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------
   * Event Binding
   * ------------------------------------------------------------------ */
  function bindEvents() {
    // Gate
    $('btn-enter-demo').addEventListener('click', enterDemoMode);

    $('btn-toggle-key-vis').addEventListener('click', () => {
      const inp = $('live-key-input');
      const isPw = inp.type === 'password';
      inp.type = isPw ? 'text' : 'password';
      $('btn-toggle-key-vis').textContent = isPw ? 'Hide' : 'Show';
    });

    $('live-connect-form').addEventListener('submit', (e) => {
      e.preventDefault();
      enterLiveMode($('live-key-input').value);
    });

    // Header & topbar actions
    $('btn-switch-mode').addEventListener('click', lockPanel);

    $('btn-refresh-shops').addEventListener('click', async () => {
      try {
        await fetchShops();
        showToast('Shop list refreshed.');
      } catch (err) {
        showToast(err.message || 'Refresh failed.', 'error');
      }
    });

    $('btn-reset-demo').addEventListener('click', () => {
      if (state.mode !== 'demo') return;
      const seed = createSeedShops();
      saveDemoShops(seed);
      state.shops = seed;
      renderAll();
      showToast('Demo shops reset to original 3 sample stores.');
    });

    // Tabs
    document.querySelectorAll('.admin-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        if (target) switchTab(target);
      });
    });

    $('btn-jump-add').addEventListener('click', () => switchTab('add'));

    // Search & filter
    $('shops-search').addEventListener('input', renderShopsTable);
    $('shops-filter').addEventListener('change', renderShopsTable);

    // Table delegated row actions
    $('shops-table-body').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const shopId = btn.getAttribute('data-shop-id');
      const shop = state.shops.find((s) => s.shop_id === shopId);
      if (!shop) return;

      btn.disabled = true;
      try {
        if (action === 'toggle-mode') {
          const nextMode = shop.mode === 'hospital' ? 'retail' : 'hospital';
          await patchShop(shopId, { mode: nextMode }, `${shop.shop_name} switched to ${nextMode === 'hospital' ? 'Hospital' : 'Retail'} mode.`);
        } else if (action === 'toggle-access') {
          const nextVal = shop.can_self_edit === 1 ? 0 : 1;
          await patchShop(shopId, { can_self_edit: nextVal }, `${shop.shop_name}: ${nextVal === 1 ? 'Self-Serve (1)' : 'Managed (0)'}.`);
        } else if (action === 'toggle-status') {
          const nextVal = shop.is_active === 1 ? 0 : 1;
          await patchShop(shopId, { is_active: nextVal }, `${shop.shop_name}: ${nextVal === 1 ? 'Active (1)' : 'Paused (0)'}.`);
        } else if (action === 'upload-photo') {
          openPhotoModal(shop);
        } else if (action === 'reset-key') {
          await generateAndAssignKey(shop);
        }
      } catch (err) {
        showToast(err.message || 'Action failed.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    // Add New Shop Form
    $('add-domain').addEventListener('input', updateAddDomainWarning);
    $('add-shop-id').addEventListener('blur', () => {
      $('add-shop-id').value = sanitizeSlug($('add-shop-id').value);
    });
    $('btn-add-upload-photo').addEventListener('click', () => $('add-photo-file').click());
    $('add-photo-file').addEventListener('change', async () => {
      const file = $('add-photo-file').files && $('add-photo-file').files[0];
      if (!file) return;
      $('add-photo-status').textContent = 'Resizing & compressing to 400×400 px JPG (< 95 KB)…';
      try {
        const res = await resizePharmacistPhotoToDataUrl(file);
        state.addPhotoDataUrl = res.dataUrl;
        state.addPhotoSizeKb = res.sizeKb;
        $('add-photo-preview').src = res.dataUrl;
        $('add-photo-status').textContent = `Ready! Cropped square (0.22 upward bias), ${res.width}×${res.height} px JPG (${res.sizeKb} KB, Q${res.quality}).`;
        updateAddPhotoSizeUI();
      } catch (err) {
        $('add-photo-status').textContent = err.message;
        showToast(err.message, 'error');
      }
    });
    $('btn-add-download-photo').addEventListener('click', () => {
      downloadDataUrlJpg(state.addPhotoDataUrl, $('add-shop-id').value || 'pharmacist');
    });
    $('btn-add-reset-photo').addEventListener('click', resetAddPhoto);
    $('add-shop-form').addEventListener('submit', handleAddShopSubmit);
    $('add-shop-form').addEventListener('reset', () => {
      window.setTimeout(() => {
        resetAddPhoto();
        updateAddDomainWarning();
      }, 0);
    });

    // Photo Modal
    const dropzone = $('modal-photo-dropzone');
    const modalFileInput = $('modal-photo-file');
    dropzone.addEventListener('click', () => modalFileInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        modalFileInput.click();
      }
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
      });
    });
    dropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files[0]) handleModalPhotoFile(files[0]);
    });
    modalFileInput.addEventListener('change', () => {
      if (modalFileInput.files && modalFileInput.files[0]) {
        handleModalPhotoFile(modalFileInput.files[0]);
      }
    });
    $('btn-modal-download-photo').addEventListener('click', () => {
      downloadDataUrlJpg(state.modalPhotoDataUrl, state.modalPhotoShopId || 'pharmacist');
    });
    $('btn-modal-reset-photo').addEventListener('click', () => {
      state.modalPhotoDataUrl = DEFAULT_AVATAR;
      state.modalPhotoSizeKb = 0;
      state.modalPhotoDirty = true;
      $('modal-photo-preview').src = DEFAULT_AVATAR;
      $('modal-photo-status').textContent = 'Reverted to default SVG avatar. Click "Save Photo" to apply.';
      updateModalPhotoSizeUI();
    });
    $('btn-modal-photo-save').addEventListener('click', async () => {
      if (!state.modalPhotoShopId) return;
      const btn = $('btn-modal-photo-save');
      btn.disabled = true;
      try {
        await patchShop(
          state.modalPhotoShopId,
          { pharmacist_photo: state.modalPhotoDataUrl },
          'Pharmacist photo updated.'
        );
        closePhotoModal();
      } catch (err) {
        showToast(err.message || 'Could not save photo.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
    $('btn-photo-modal-close').addEventListener('click', closePhotoModal);
    $('btn-modal-photo-cancel').addEventListener('click', closePhotoModal);
    $('photo-modal-backdrop').addEventListener('click', (e) => {
      if (e.target === $('photo-modal-backdrop')) closePhotoModal();
    });

    // Key Modal
    $('btn-copy-key').addEventListener('click', () => {
      if (state.lastPlainKey) {
        copyTextToClipboard(state.lastPlainKey, '24-char access key copied.');
      }
    });
    $('btn-copy-whatsapp').addEventListener('click', () => {
      if (state.lastWhatsAppMsg) {
        copyTextToClipboard(state.lastWhatsAppMsg, 'WhatsApp onboarding message copied.');
      }
    });
    $('btn-key-modal-close').addEventListener('click', closeKeyModal);
    $('btn-key-modal-done').addEventListener('click', closeKeyModal);
    $('key-modal-backdrop').addEventListener('click', (e) => {
      if (e.target === $('key-modal-backdrop')) closeKeyModal();
    });

    // Escape closes open modals
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('photo-modal-backdrop').hidden) closePhotoModal();
      if (!$('key-modal-backdrop').hidden) closeKeyModal();
    });
  }

  /* ------------------------------------------------------------------
   * Initialization
   * ------------------------------------------------------------------ */
  function init() {
    startISTClock();
    bindEvents();
    resetAddPhoto();

    // Auto-resume existing Live API session in the same tab if present
    try {
      const savedKey = sessionStorage.getItem(LIVE_KEY_SESSION);
      if (savedKey) {
        $('live-key-input').value = savedKey;
        enterLiveMode(savedKey);
      }
    } catch {
      // ignore
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
