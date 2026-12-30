/**
 * UP Pharmacy Disclosure — Admin Stock Studio (Phase 1 Static Demo)
 *
 * Security notes:
 * - Zero hardcoded passwords, secrets, or API tokens in HTML or JS.
 * - Optional local session passphrase is stored ONLY as a Web Crypto SHA-256 hex digest in sessionStorage.
 * - Private Supplier KYC records are stored under a separate localStorage key and NEVER exported
 *   into public demo.json or the public preview override.
 *
 * Phase 2 Multi-Tenant Swap:
 * - Replace local demo.json fetch with GET /api/stock (scoped by window.location.hostname).
 * - Replace publishToLivePreview() localStorage write with authenticated POST /api/publish
 *   using a Cloudflare Pages environment secret token (verified server-side before db.batch()).
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
   * Constants & Storage Keys
   * ------------------------------------------------------------------ */
  const PUBLIC_OVERRIDE_KEY = 'up_pharmacy_demo_override_v1';
  const PRIVATE_KYC_KEY = 'up_pharmacy_supplier_kyc_private_v1';
  const PUBLISH_LOG_KEY = 'up_pharmacy_publish_log_v1';
  const SESSION_HASH_KEY = 'up_pharmacy_admin_pass_sha256_v1';
  const SESSION_UNLOCK_KEY = 'up_pharmacy_admin_unlocked_v1';

  const MAX_IMPORT_ROWS = 5000;
  const DAILY_SOFT_CAP = 2;
  const COOLDOWN_MINUTES = 15;

  const PRIVACY_COL_REGEX = /patient|customer|party|mobile|phone|aadhaar|aadhar|pan|invoice|bill|voucher|rx|prescription|doctor|dr\.|gstin|email|address/i;
  const UNMASKED_AADHAAR_REGEX = /\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/;

  const STATUS_ORDER = ['In Stock', 'Low Stock', 'Out of Stock'];
  const SCHEDULES = ['OTC', 'H', 'H1'];

  const SAMPLE_CSV = [
    'medicine_name,salt,pack,schedule,status,manufacturer,ptr,ptc',
    'Dolo 650,Paracetamol 650 mg,Strip of 15,OTC,In Stock,Micro Labs Ltd,22.80,30.50',
    'Azithral 500,Azithromycin 500 mg,Strip of 5,H1,Low Stock,Alembic Pharmaceuticals,98.20,131.00',
    'Ascoril LS,Ambroxol + Levosalbutamol + Guaiphenesin,Bottle of 100 ml,H,In Stock,Glenmark Pharmaceuticals,102.00,134.00',
    'Pan-D,Pantoprazole 40 mg + Domperidone 30 mg SR,Strip of 15,H,In Stock,Alkem Laboratories,148.00,199.00',
    'Monocef 1g Injection,Ceftriaxone Sodium 1 g,Vial + WFI,H,Out of Stock,Aristo Pharmaceuticals,52.00,69.50',
    'Otrivin Oxy Fast Relief,Oxymetazoline Hydrochloride 0.05%,Bottle of 10 ml,OTC,In Stock,Haleon India,86.00,112.00'
  ].join('\n');

  const SAMPLE_JSON = JSON.stringify([
    {
      medicine_name: 'Augmentin 625 Duo',
      salt: 'Amoxycillin 500 mg + Clavulanic Acid 125 mg',
      pack: 'Strip of 10',
      schedule: 'H',
      status: 'In Stock',
      manufacturer: 'GlaxoSmithKline',
      ptr: 162.4,
      ptc: 204.0
    },
    {
      medicine_name: 'Crocin Advance 500',
      salt: 'Paracetamol 500 mg (Optizorb)',
      pack: 'Strip of 20',
      schedule: 'OTC',
      status: 'In Stock',
      manufacturer: 'Haleon India',
      ptr: 15.9,
      ptc: 21.0
    },
    {
      medicine_name: 'Grilinctus BM',
      salt: 'Terbutaline + Bromhexine',
      pack: 'Bottle of 100 ml',
      schedule: 'H',
      status: 'Low Stock',
      manufacturer: 'Franco-Indian Pharma',
      ptr: 98.5,
      ptc: 129.0
    }
  ], null, 2);

  /* ------------------------------------------------------------------
   * Default Fallback Shop Schema (if demo.json is unavailable)
   * ------------------------------------------------------------------ */
  function createEmptyShop() {
    const now = getISTParts();
    return {
      shop_id: 'demo-shop-01',
      domain: 'shribalajimedical.in',
      shop_name: 'Shri Balaji Medical Store',
      shop_name_hi: 'श्री बालाजी मेडिकल स्टोर',
      tagline: 'Standalone Retail Chemist & Druggist · Public Stock & Licence Disclosure',
      tagline_hi: 'स्वतंत्र खुदरा केमिस्ट एवं ड्रगिस्ट · सार्वजनिक स्टॉक व लाइसेंस विवरण',
      licence_holder: 'Rajesh Kumar Sharma',
      licence_no_20: 'UP/AMR/20/2024/001482',
      licence_no_21: 'UP/AMR/21/2024/001483',
      licence_valid_upto: '31 Dec 2029',
      district: 'Amroha',
      state: 'Uttar Pradesh',
      address: 'Shop No. 14, Near Subhash Chowk, Main Road Hasanpur, Distt. Amroha, Uttar Pradesh – 244241',
      address_hi: 'दुकान नं. 14, सुभाष चौक के पास, मेन रोड हसनपुर, जिला अमरोहा, उत्तर प्रदेश – 244241',
      phone: '+91 98370 00142',
      whatsapp: '919837000142',
      maps_url: 'https://maps.google.com/?q=Hasanpur+Amroha+Uttar+Pradesh',
      pharmacist_name: 'Arpit Kumar Verma',
      pharmacist_name_hi: 'अर्पित कुमार वर्मा',
      pharmacist_qualification: 'B.Pharm (Registered Pharmacist)',
      pharmacist_qualification_hi: 'बी.फार्मा (पंजीकृत फार्मासिस्ट)',
      pharmacist_reg_no: 'UPPC/148920',
      pharmacist_reg_valid: '31 Dec 2028',
      pharmacist_photo: './photos/pharmacist-avatar.svg',
      last_updated: now.iso,
      last_updated_display: now.display,
      update_frequency: 'Weekly',
      drug_inspector_office: 'Office of the Drug Inspector, Amroha (Moradabad Division)',
      sample_banner: true
    };
  }

  /* ------------------------------------------------------------------
   * Application State
   * ------------------------------------------------------------------ */
  const state = {
    shop: createEmptyShop(),
    medicines: [],
    kyc: [],
    stagedPaste: [],
    stagedUpload: [],
    isDirty: false,
    sourceLabel: 'demo.json',
    activeTab: 'stock',
    lastQrSvg: ''
  };

  /* ------------------------------------------------------------------
   * Utility Functions
   * ------------------------------------------------------------------ */
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getISTParts(date = new Date()) {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = {};
    for (const part of formatter.formatToParts(date)) {
      parts[part.type] = part.value;
    }
    const monthNum = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      month: '2-digit'
    }).format(date);

    const hr = parts.hour === '24' ? '00' : parts.hour;
    const display = `${parts.day} ${parts.month} ${parts.year}, ${hr}:${parts.minute} IST`;
    const iso = `${parts.year}-${monthNum}-${parts.day}T${hr}:${parts.minute}:${parts.second}+05:30`;
    return { display, iso, clock: `${hr}:${parts.minute}:${parts.second} IST` };
  }

  function makeId(prefix = 'med') {
    if (prefix === 'med') {
      const numericIds = state.medicines
        .map((m) => Number(m.id))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (numericIds.length > 0 && state.medicines.every((m) => /^\d+$/.test(String(m.id)))) {
        return Math.max(...numericIds) + 1;
      }
    }
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}-${window.crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function toNumber(val, fallback = 0) {
    if (val === '' || val === null || val === undefined) return fallback;
    const cleaned = String(val).replace(/[₹,\s]/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : fallback;
  }

  function formatMoney(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return '—';
    return num.toFixed(2);
  }

  function normalizeSchedule(val) {
    const s = String(val || '').trim().toUpperCase();
    if (s === 'H1' || s === 'SCH H1' || s === 'SCHEDULE H1') return 'H1';
    if (s === 'H' || s === 'SCH H' || s === 'SCHEDULE H' || s === 'RX') return 'H';
    if (SCHEDULES.includes(s)) return s;
    return 'OTC';
  }

  function normalizeStatus(val) {
    const raw = String(val ?? '').trim();
    if (!raw) return 'In Stock';
    const lower = raw.toLowerCase();
    if (lower.includes('out') || lower.includes('nil') || lower.includes('zero') || lower === 'na' || lower.includes('unavail')) {
      return 'Out of Stock';
    }
    if (lower.includes('low') || lower.includes('few') || lower.includes('limit')) {
      return 'Low Stock';
    }
    if (lower.includes('in') || lower.includes('avail') || lower.includes('yes')) {
      return 'In Stock';
    }
    // Numeric quantity conversion for ERP exports
    const num = Number(raw.replace(/[,\s]/g, ''));
    if (Number.isFinite(num)) {
      if (num <= 0) return 'Out of Stock';
      if (num <= 10) return 'Low Stock';
      return 'In Stock';
    }
    return 'In Stock';
  }

  function statusModifier(status) {
    if (status === 'Low Stock') return 'low';
    if (status === 'Out of Stock') return 'out';
    return 'ok';
  }

  function scheduleModifier(sch) {
    const s = String(sch || 'OTC').toUpperCase();
    if (s === 'H1') return 'sch-h1';
    if (s === 'H') return 'sch-h';
    return 'otc';
  }

  function showToast(message, type = 'ok') {
    const container = $('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const cls = type === 'error' ? 'err' : (type === 'warn' ? 'warn' : 'ok');
    toast.className = `toast ${cls}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function csvCell(value) {
    let s = String(value ?? '');
    // Neutralize spreadsheet formula injection on export
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setDirty(dirty) {
    state.isDirty = dirty;
    const pill = $('unsaved-pill');
    if (pill) pill.hidden = !dirty;
  }

  function maskAadhaarText(value) {
    return String(value || '').replace(UNMASKED_AADHAAR_REGEX, (_, _g1, _g2, g3) => `AADHAAR-****${g3}`);
  }

  function hasUnmaskedAadhaar(value) {
    return UNMASKED_AADHAAR_REGEX.test(String(value || ''));
  }

  /* ------------------------------------------------------------------
   * Web Crypto SHA-256 Digest Helper (Never stores plaintext)
   * ------------------------------------------------------------------ */
  async function sha256Hex(text) {
    const data = new TextEncoder().encode(text);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /* ------------------------------------------------------------------
   * CSV / TSV Parser & Automatic Privacy Column Stripper
   * ------------------------------------------------------------------ */
  function detectDelimiter(text) {
    const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
    const tabs = (firstLine.match(/\t/g) || []).length;
    const commas = (firstLine.match(/,/g) || []).length;
    const semis = (firstLine.match(/;/g) || []).length;
    if (tabs > commas && tabs >= semis) return '\t';
    if (semis > commas) return ';';
    return ',';
  }

  function parseDelimitedText(text, delimiter) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push(field.trim());
          field = '';
        } else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && next === '\n') i++;
          row.push(field.trim());
          if (row.some((c) => c !== '')) rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
    return rows;
  }

  function mapHeaderToField(header) {
    const h = String(header || '').trim().toLowerCase().replace(/[^a-z0-9.\s_-]/g, '');
    const compact = h.replace(/[\s_-]+/g, ' ');

    if (PRIVACY_COL_REGEX.test(compact)) return null;

    if (/\b(medicine|product|item|brand)\b/.test(compact) || compact === 'name') {
      if (!/mfg|company|manuf|salt|generic/.test(compact)) return 'medicine_name';
    }
    if (/\b(salt|generic|composition|molecule|content)\b/.test(compact)) return 'salt';
    if (/\b(pack|packing|unit|size|uom)\b/.test(compact)) return 'pack';
    if (/\b(schedule|sch)\b/.test(compact)) return 'schedule';
    if (/\b(qty|stock|status|balance|closing|available|avl)\b/.test(compact)) return 'status';
    if (/\b(company|mfg|manufacturer|make|lab)\b/.test(compact)) return 'manufacturer';
    if (/\b(ptr|purchase|p rate|cost|landing)\b/.test(compact)) return 'ptr';
    if (/\b(mrp|ptc|rate|s rate|sale|patient price)\b/.test(compact)) return 'ptc';
    return null;
  }

  function sanitizeObjectRows(rawObjects) {
    const strippedSet = new Set();
    const mappedKeys = new Map();
    const rows = [];

    for (const rawObj of rawObjects) {
      if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) continue;
      const item = {
        id: null,
        medicine_name: '',
        salt: '',
        pack: '',
        schedule: 'OTC',
        status: 'In Stock',
        manufacturer: '',
        ptr: 0,
        ptc: 0
      };

      for (const [origKey, val] of Object.entries(rawObj)) {
        if (PRIVACY_COL_REGEX.test(origKey)) {
          strippedSet.add(origKey);
          continue;
        }
        const target = mapHeaderToField(origKey);
        if (!target) continue;
        mappedKeys.set(origKey, target);

        if (target === 'medicine_name') item.medicine_name = String(val ?? '').trim();
        else if (target === 'salt') item.salt = String(val ?? '').trim();
        else if (target === 'pack') item.pack = String(val ?? '').trim();
        else if (target === 'schedule') item.schedule = normalizeSchedule(val);
        else if (target === 'status') item.status = normalizeStatus(val);
        else if (target === 'manufacturer') item.manufacturer = String(val ?? '').trim();
        else if (target === 'ptr') item.ptr = toNumber(val, 0);
        else if (target === 'ptc') item.ptc = toNumber(val, 0);
      }

      if (item.medicine_name) {
        if (!item.salt) item.salt = '—';
        rows.push(item);
      }
    }

    return {
      rows,
      strippedColumns: Array.from(strippedSet),
      mappings: Array.from(mappedKeys.entries())
    };
  }

  function parseTabularInput(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) {
      return { rows: [], strippedColumns: [], mappings: [], format: 'empty', error: 'Input is empty.' };
    }

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        const list = Array.isArray(parsed)
          ? parsed
          : (Array.isArray(parsed.medicines) ? parsed.medicines : null);
        if (!list) {
          return { rows: [], strippedColumns: [], mappings: [], format: 'json', error: 'JSON must be an array of medicines or an object with a "medicines" array.' };
        }
        const result = sanitizeObjectRows(list);
        return { ...result, format: 'json', error: null };
      } catch (err) {
        return { rows: [], strippedColumns: [], mappings: [], format: 'json', error: `Invalid JSON: ${err.message}` };
      }
    }

    const delimiter = detectDelimiter(trimmed);
    const grid = parseDelimitedText(trimmed, delimiter);
    if (grid.length < 2) {
      return { rows: [], strippedColumns: [], mappings: [], format: 'csv', error: 'Need a header row and at least one medicine data row.' };
    }

    const headers = grid[0].map((h, idx) => h || `column_${idx + 1}`);
    const objects = [];
    for (let i = 1; i < grid.length; i++) {
      const cells = grid[i];
      const obj = {};
      headers.forEach((header, idx) => {
        obj[header] = cells[idx] ?? '';
      });
      objects.push(obj);
    }

    const result = sanitizeObjectRows(objects);
    return { ...result, format: delimiter === '\t' ? 'tsv' : 'csv', error: null };
  }

  function renderStripAlert(el, strippedColumns) {
    if (!el) return;
    if (!strippedColumns || strippedColumns.length === 0) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    const listHtml = strippedColumns.map((c) => `<code>${escapeHtml(c)}</code>`).join(' ');
    el.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      </svg>
      <div><strong>Privacy Stripper Active:</strong> Removed ${strippedColumns.length} sensitive column(s) BEFORE staging: ${listHtml}</div>
    `;
    el.hidden = false;
  }

  function getTodayIstKey(date = new Date()) {
    const p = getISTParts(date);
    return p.iso.slice(0, 10);
  }

  function readPublishLog() {
    try {
      const raw = localStorage.getItem(PUBLISH_LOG_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function getTodayPublishes() {
    const today = getTodayIstKey();
    return readPublishLog().filter((entry) => entry && entry.date === today);
  }

  function recordPublishTimestamp(diffSummary) {
    const now = getISTParts();
    const log = readPublishLog().slice(-20);
    log.push({
      date: now.iso.slice(0, 10),
      timeDisplay: `${now.hour}:${now.minute} IST`,
      iso: now.iso,
      ts: Date.now(),
      writes: diffSummary ? diffSummary.estimatedWrites : 0
    });
    localStorage.setItem(PUBLISH_LOG_KEY, JSON.stringify(log));
    renderDailyCapBadge();
  }

  function renderDailyCapBadge() {
    const el = $('daily-cap-badge');
    if (!el) return;
    const todayList = getTodayPublishes();
    const count = todayList.length;
    el.classList.remove('warn', 'cooldown');

    if (count >= DAILY_SOFT_CAP) {
      const lastTs = Number(todayList[todayList.length - 1].ts || 0);
      const elapsedMs = Date.now() - lastTs;
      const cooldownMs = COOLDOWN_MINUTES * 60 * 1000;
      if (elapsedMs < cooldownMs) {
        const minsLeft = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 60000));
        el.textContent = `Today: ${count}/${DAILY_SOFT_CAP} · Cooldown ${minsLeft}m`;
        el.classList.add('cooldown');
        return;
      }
      el.textContent = `Today: ${count}/${DAILY_SOFT_CAP} bulk uploads`;
      el.classList.add('warn');
      return;
    }

    el.textContent = `Today: ${count}/${DAILY_SOFT_CAP} bulk uploads`;
    if (count === 1) el.classList.add('warn');
  }

  function computeStockDiff(currentList, incomingList, mode) {
    const curMap = new Map();
    for (const m of currentList) {
      const k = String(m.medicine_name || '').trim().toLowerCase();
      if (k) curMap.set(k, m);
    }

    const incMap = new Map();
    for (const r of incomingList) {
      const k = String(r.medicine_name || '').trim().toLowerCase();
      if (!k) continue;
      incMap.set(k, r);
    }

    const added = [];
    const updated = [];
    const removed = [];
    let unchanged = 0;

    for (const [k, row] of incMap.entries()) {
      if (!curMap.has(k)) {
        added.push(row);
      } else {
        const existing = curMap.get(k);
        const merged = {
          salt: row.salt && row.salt !== '—' ? row.salt : existing.salt,
          pack: row.pack || existing.pack,
          schedule: row.schedule || existing.schedule,
          status: row.status || existing.status,
          manufacturer: row.manufacturer || existing.manufacturer,
          ptr: row.ptr > 0 ? row.ptr : existing.ptr,
          ptc: row.ptc > 0 ? row.ptc : existing.ptc
        };
        const changed =
          merged.salt !== existing.salt ||
          merged.pack !== existing.pack ||
          merged.schedule !== existing.schedule ||
          merged.status !== existing.status ||
          merged.manufacturer !== existing.manufacturer ||
          toNumber(merged.ptr, 0) !== toNumber(existing.ptr, 0) ||
          toNumber(merged.ptc, 0) !== toNumber(existing.ptc, 0);
        if (changed) updated.push({ from: existing, to: { ...existing, ...merged, medicine_name: row.medicine_name } });
        else unchanged++;
      }
    }

    if (mode === 'replace') {
      for (const [k, m] of curMap.entries()) {
        if (!incMap.has(k)) removed.push(m);
      }
    }

    const estimatedWrites = added.length + updated.length + removed.length;
    const fullReplaceWrites = currentList.length + incomingList.length;
    return { added, updated, removed, unchanged, estimatedWrites, fullReplaceWrites };
  }

  function renderDiffBanner(container, incomingRows, mode) {
    if (!container) return;
    if (!incomingRows || !incomingRows.length) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    const diff = computeStockDiff(state.medicines, incomingRows, mode);
    const saved = Math.max(0, diff.fullReplaceWrites - diff.estimatedWrites);
    container.innerHTML = `
      <div class="diff-chips">
        <span class="diff-chip add">+${diff.added.length} Added</span>
        <span class="diff-chip upd">~${diff.updated.length} Updated</span>
        <span class="diff-chip del">−${diff.removed.length} Removed</span>
        <span class="diff-chip same">${diff.unchanged} Unchanged</span>
      </div>
      <div class="diff-meta">
        Diff-based D1 estimate: <strong>${diff.estimatedWrites} row write(s)</strong>
        <span class="muted-small">(vs ~${diff.fullReplaceWrites} full wipe/re-insert — saves ${saved} writes)</span>
      </div>
    `;
    container.hidden = false;
  }

  function applyImportedRows(newRows, mode) {
    if (!Array.isArray(newRows) || newRows.length === 0) return;
    if (newRows.length > MAX_IMPORT_ROWS) {
      showToast(`Upload rejected: ${newRows.length} rows exceeds the ${MAX_IMPORT_ROWS.toLocaleString()} row safety cap.`, 'error');
      return;
    }

    const diff = computeStockDiff(state.medicines, newRows, mode);

    if (mode === 'replace') {
      state.medicines = newRows.map((r, idx) => ({ ...r, id: idx + 1 }));
      setDirty(true);
      refreshAllStockViews();
      showToast(`Diff staged (replace): +${diff.added.length}, ~${diff.updated.length}, −${diff.removed.length} (${diff.unchanged} unchanged).`);
      return;
    }

    const byName = new Map();
    state.medicines.forEach((m, idx) => {
      byName.set(String(m.medicine_name || '').trim().toLowerCase(), idx);
    });

    for (const row of newRows) {
      const key = String(row.medicine_name || '').trim().toLowerCase();
      if (!key) continue;
      if (byName.has(key)) {
        const existingIdx = byName.get(key);
        const existing = state.medicines[existingIdx];
        state.medicines[existingIdx] = {
          ...existing,
          ...row,
          id: existing.id,
          salt: row.salt && row.salt !== '—' ? row.salt : existing.salt,
          pack: row.pack || existing.pack,
          manufacturer: row.manufacturer || existing.manufacturer,
          ptr: row.ptr > 0 ? row.ptr : existing.ptr,
          ptc: row.ptc > 0 ? row.ptc : existing.ptc
        };
      } else {
        const entry = { ...row, id: makeId('med') };
        byName.set(key, state.medicines.length);
        state.medicines.push(entry);
      }
    }

    setDirty(true);
    refreshAllStockViews();
    showToast(`Diff staged (merge): +${diff.added.length} added, ~${diff.updated.length} updated, ${diff.unchanged} unchanged.`);
  }

  /* ------------------------------------------------------------------
   * Data Loading & Persistence (Public vs Private Strictly Separated)
   * ------------------------------------------------------------------ */
  async function loadInitialData() {
    // Load private Supplier KYC strictly from its own localStorage key.
    // Pre-seed 3 clearly fake masked demo entries when unset so the tab looks realistic in pitches.
    try {
      const rawKyc = localStorage.getItem(PRIVATE_KYC_KEY);
      if (rawKyc === null) {
        state.kyc = [
          {
            id: 'kyc-demo-1',
            agent_name: 'Vikram Singh (Sample)',
            firm_name: 'Ganga Pharma Distributors',
            firm_dl_no: 'UP/MBD/20B/2023/004218',
            mobile: '98370 11204',
            address: 'Station Road Wholesale Market, Moradabad',
            id_proof_ref: 'DL-UP21-****48',
            verified_date: '2026-12-12'
          },
          {
            id: 'kyc-demo-2',
            agent_name: 'Imran Khan (Sample)',
            firm_name: 'Amroha Health Agencies',
            firm_dl_no: 'UP/AMR/20B/2022/001905',
            mobile: '94120 44810',
            address: 'Kotwali Road, Amroha – 244221',
            id_proof_ref: 'PAN-****7K',
            verified_date: '2026-12-16'
          },
          {
            id: 'kyc-demo-3',
            agent_name: 'Sandeep Kumar (Sample)',
            firm_name: 'Shree Sai Medico Wholesale',
            firm_dl_no: 'UP/AMR/21B/2024/002671',
            mobile: '97580 33092',
            address: 'Near Mandi Samiti, Hasanpur – 244241',
            id_proof_ref: 'AADHAAR-****8241',
            verified_date: '2026-12-22'
          }
        ];
        localStorage.setItem(PRIVATE_KYC_KEY, JSON.stringify(state.kyc));
      } else {
        state.kyc = JSON.parse(rawKyc);
        if (!Array.isArray(state.kyc)) state.kyc = [];
      }
    } catch {
      state.kyc = [];
    }

    // Phase 2 swap: replace this block with fetch('/api/stock')
    let loadedOverride = null;
    try {
      const rawOverride = localStorage.getItem(PUBLIC_OVERRIDE_KEY);
      if (rawOverride) {
        const parsed = JSON.parse(rawOverride);
        if (parsed && parsed.shop && Array.isArray(parsed.medicines)) {
          loadedOverride = parsed;
        }
      }
    } catch {
      loadedOverride = null;
    }

    if (loadedOverride) {
      state.shop = { ...createEmptyShop(), ...loadedOverride.shop };
      state.medicines = loadedOverride.medicines.map(normalizeMedicineObject);
      state.sourceLabel = 'Live Preview Override (localStorage)';
    } else {
      try {
        const resp = await fetch('./data/demo.json', { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const text = await resp.text();
        const data = text.trim() ? JSON.parse(text) : null;
        if (data && data.shop && Array.isArray(data.medicines)) {
          state.shop = { ...createEmptyShop(), ...data.shop };
          state.medicines = data.medicines.map(normalizeMedicineObject);
          state.sourceLabel = 'demo.json (Original Sample)';
        } else {
          state.shop = createEmptyShop();
          state.medicines = [];
          state.sourceLabel = 'Starter Template';
        }
      } catch {
        state.shop = createEmptyShop();
        state.medicines = [];
        state.sourceLabel = 'Starter Template';
      }
    }

    setDirty(false);
    renderHeaderMeta();
    populateProfileForm();
    refreshAllStockViews();
    renderKycTable();
  }

  function normalizeMedicineObject(m, idx) {
    return {
      id: m.id !== undefined && m.id !== null && m.id !== '' ? m.id : idx + 1,
      medicine_name: String(m.medicine_name || '').trim(),
      salt: String(m.salt || '—').trim(),
      pack: String(m.pack || '').trim(),
      schedule: normalizeSchedule(m.schedule),
      status: normalizeStatus(m.status),
      manufacturer: String(m.manufacturer || '').trim(),
      ptr: toNumber(m.ptr, 0),
      ptc: toNumber(m.ptc, 0)
    };
  }

  function buildPublicPayload(updateTimestamp = true) {
    const shopCopy = { ...state.shop };
    if (updateTimestamp) {
      const now = getISTParts();
      shopCopy.last_updated = now.iso;
      shopCopy.last_updated_display = now.display;
      state.shop.last_updated = now.iso;
      state.shop.last_updated_display = now.display;
    }
    // STRICT: Never include state.kyc in public payload!
    return {
      shop: shopCopy,
      medicines: state.medicines.map((m) => ({
        id: m.id,
        medicine_name: m.medicine_name,
        salt: m.salt,
        pack: m.pack,
        schedule: m.schedule,
        status: m.status,
        manufacturer: m.manufacturer,
        ptr: toNumber(m.ptr, 0),
        ptc: toNumber(m.ptc, 0)
      }))
    };
  }

  function publishToLivePreview() {
    // Daily soft cap guardrail (NOT a 7-day lock):
    // - Up to 2 bulk uploads per shop per day (1 free immediate retry to fix mistakes)
    // - 15-minute cooldown after the 2nd upload (server enforces bypass flag for developer in Phase 2)
    const todayList = getTodayPublishes();
    if (todayList.length >= DAILY_SOFT_CAP) {
      const last = todayList[todayList.length - 1];
      const elapsedMs = Date.now() - Number(last.ts || 0);
      const cooldownMs = COOLDOWN_MINUTES * 60 * 1000;
      if (elapsedMs < cooldownMs) {
        const minsLeft = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 60000));
        showToast(`Daily soft cap reached (${DAILY_SOFT_CAP} uploads today). Please wait ${minsLeft} min before publishing again.`, 'error');
        renderDailyCapBadge();
        return;
      }
      const proceedExtra = window.confirm(
        `Already updated ${todayList.length} times today (last at ${last.timeDisplay}). Publish another update now?`
      );
      if (!proceedExtra) return;
    } else if (todayList.length === 1) {
      const proceedRetry = window.confirm(
        `Already updated today at ${todayList[0].timeDisplay}. Upload again? (1 free immediate retry available to fix mistakes.)`
      );
      if (!proceedRetry) return;
    }

    // Phase 2 swap:
    // POST /api/publish with Authorization: Bearer <Cloudflare Pages env secret token>
    // Server computes/validates diff (added, updated, removed), rejects > MAX_IMPORT_ROWS,
    // executes batched D1 db.batch() writes ONLY for changed rows, and stamps IST last_updated.
    const payload = buildPublicPayload(true);
    try {
      localStorage.setItem(PUBLIC_OVERRIDE_KEY, JSON.stringify(payload));
      recordPublishTimestamp({ estimatedWrites: state.medicines.length });
      state.sourceLabel = 'Live Preview Override (localStorage)';
      setDirty(false);
      renderHeaderMeta();
      showToast(`Published! Live preview updated (${payload.shop.last_updated_display}).`);
    } catch (err) {
      showToast(`Publish failed: ${err.message}`, 'error');
    }
  }

  function downloadDemoJson() {
    const payload = buildPublicPayload(true);
    const json = JSON.stringify(payload, null, 2);
    triggerDownload('demo.json', json, 'application/json;charset=utf-8');
    renderHeaderMeta();
    showToast('Downloaded demo.json (public data only — Supplier KYC excluded).');
  }

  async function resetToOriginalSample() {
    const confirmed = window.confirm(
      'Reset shop profile and medicines back to the original ./data/demo.json sample? Private Supplier KYC records will NOT be deleted.'
    );
    if (!confirmed) return;
    localStorage.removeItem(PUBLIC_OVERRIDE_KEY);
    await loadInitialData();
    showToast('Reset to original demo.json sample.');
  }

  function saveKycToLocal() {
    localStorage.setItem(PRIVATE_KYC_KEY, JSON.stringify(state.kyc));
  }

  /* ------------------------------------------------------------------
   * Lock Screen / Gate Logic (Zero Hardcoded Secrets)
   * ------------------------------------------------------------------ */
  function refreshGateUI() {
    const savedHash = sessionStorage.getItem(SESSION_HASH_KEY);
    const label = $('gate-passphrase-label');
    const btn = $('btn-gate-passphrase');
    const clearBtn = $('btn-clear-session-hash');
    const status = $('gate-passphrase-status');

    if (savedHash) {
      label.innerHTML = 'Verify your local session passphrase (SHA-256 hex digest checked in browser)';
      btn.textContent = 'Verify & Unlock';
      clearBtn.hidden = false;
      status.textContent = `Session digest active: ${savedHash.slice(0, 12)}…`;
    } else {
      label.innerHTML = 'Set a temporary session passphrase (stored ONLY as a Web Crypto SHA-256 hex digest in <code>sessionStorage</code>)';
      btn.textContent = 'Set & Unlock';
      clearBtn.hidden = true;
      status.textContent = '';
    }
  }

  function unlockAdmin() {
    sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
    $('admin-gate').hidden = true;
    $('admin-shell-wrapper').hidden = false;
    switchTab(state.activeTab || 'stock');
    renderQrPreview();
  }

  function lockAdmin() {
    sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    $('admin-shell-wrapper').hidden = true;
    $('admin-gate').hidden = false;
    $('gate-passphrase-input').value = '';
    refreshGateUI();
  }

  function bindGateEvents() {
    $('btn-enter-demo').addEventListener('click', () => {
      unlockAdmin();
      showToast('Entered interactive Phase 1 demo mode.');
    });

    $('gate-passphrase-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('gate-passphrase-input');
      const status = $('gate-passphrase-status');
      const pass = input.value;
      if (!pass || pass.length < 4) {
        status.textContent = 'Passphrase must be at least 4 characters.';
        return;
      }

      if (!window.crypto || !window.crypto.subtle) {
        status.textContent = 'Web Crypto API unavailable in this context. Use Interactive Demo instead.';
        return;
      }

      const digest = await sha256Hex(pass);
      const savedHash = sessionStorage.getItem(SESSION_HASH_KEY);

      if (!savedHash) {
        sessionStorage.setItem(SESSION_HASH_KEY, digest);
        input.value = '';
        unlockAdmin();
        showToast('Session passphrase SHA-256 digest set and unlocked.');
      } else if (digest === savedHash) {
        input.value = '';
        unlockAdmin();
        showToast('Passphrase verified via SHA-256.');
      } else {
        status.textContent = 'Incorrect passphrase. Digest does not match.';
        input.select();
      }
    });

    $('btn-clear-session-hash').addEventListener('click', () => {
      sessionStorage.removeItem(SESSION_HASH_KEY);
      sessionStorage.removeItem(SESSION_UNLOCK_KEY);
      refreshGateUI();
      showToast('Session passphrase digest cleared.');
    });
  }

  /* ------------------------------------------------------------------
   * Header, Live IST Clock & KPI Rendering
   * ------------------------------------------------------------------ */
  function startIstClock() {
    const update = () => {
      const el = $('ist-clock-badge');
      if (el) el.textContent = getISTParts().clock;
    };
    update();
    setInterval(update, 1000);
  }

  function renderHeaderMeta() {
    const subtitle = $('header-shop-subtitle');
    if (subtitle) {
      subtitle.textContent = `${state.shop.shop_name || 'Medical Store'} · ${state.shop.district || 'UP'}`;
    }
    const lastText = $('last-updated-text');
    if (lastText) {
      lastText.textContent = `Last Updated: ${state.shop.last_updated_display || '—'}`;
    }
    const srcBadge = $('storage-source-badge');
    if (srcBadge) {
      srcBadge.textContent = `Source: ${state.sourceLabel}`;
    }
  }

  function renderKpis() {
    let inStock = 0;
    let lowStock = 0;
    let outStock = 0;
    for (const m of state.medicines) {
      if (m.status === 'Low Stock') lowStock++;
      else if (m.status === 'Out of Stock') outStock++;
      else inStock++;
    }
    $('kpi-total').textContent = String(state.medicines.length);
    $('kpi-in-stock').textContent = String(inStock);
    $('kpi-low-stock').textContent = String(lowStock);
    $('kpi-out-stock').textContent = String(outStock);
  }

  function refreshAllStockViews() {
    renderKpis();
    renderStockTable();
  }

  /* ------------------------------------------------------------------
   * Tab Navigation
   * ------------------------------------------------------------------ */
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.admin-tab').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      const isActive = panel.id === `panel-${tabName}`;
      panel.hidden = !isActive;
      panel.classList.toggle('active', isActive);
    });
    if (tabName === 'profile') {
      renderQrPreview();
    }
  }

  function bindTabs() {
    document.querySelectorAll('.admin-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
  }

  /* ------------------------------------------------------------------
   * TAB 1: Medicine Stock CRUD & Searchable Table
   * ------------------------------------------------------------------ */
  function getFilteredMedicines() {
    const query = ($('stock-search').value || '').trim().toLowerCase();
    const statusFilter = $('stock-filter-status').value;

    return state.medicines.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (query) {
        const haystack = `${m.medicine_name} ${m.salt} ${m.manufacturer} ${m.pack}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function renderStockTable() {
    const tbody = $('stock-table-body');
    const filtered = getFilteredMedicines();
    $('stock-count-label').textContent = `${filtered.length} of ${state.medicines.length} shown`;

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No matching medicines found. Use Bulk CSV / JSON Paste or Upload ERP Export to update stock.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((m) => `
      <tr data-id="${escapeHtml(m.id)}">
        <td>
          <div class="med-cell-name">${escapeHtml(m.medicine_name)}</div>
          <div class="med-cell-salt">${escapeHtml(m.salt)}</div>
        </td>
        <td>
          ${m.pack ? `<div class="muted-small">${escapeHtml(m.pack)}</div>` : '<span class="muted-small">—</span>'}
        </td>
        <td><span class="med-schedule ${scheduleModifier(m.schedule)}">${escapeHtml(m.schedule)}</span></td>
        <td><span class="status-badge ${statusModifier(m.status)}">${escapeHtml(m.status)}</span></td>
        <td>${escapeHtml(m.manufacturer || '—')}</td>
        <td class="num-col">${formatMoney(m.ptr)}</td>
        <td class="num-col">${formatMoney(m.ptc)}</td>
      </tr>
    `).join('');
  }

  function exportStockCsv() {
    const headers = ['medicine_name', 'salt', 'pack', 'schedule', 'status', 'manufacturer', 'ptr', 'ptc'];
    const lines = [headers.join(',')];
    for (const m of state.medicines) {
      lines.push(headers.map((h) => csvCell(m[h])).join(','));
    }
    const slug = (state.shop.shop_id || 'pharmacy').replace(/[^a-z0-9_-]/gi, '-');
    // Prepend UTF-8 BOM so Microsoft Excel preserves Hindi & ₹ characters cleanly
    triggerDownload(`${slug}-stock.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    showToast(`Exported ${state.medicines.length} medicines to Excel-ready CSV.`);
  }

  function exportStockExcel() {
    const xmlEsc = (val) => String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

    const headers = [
      'Brand Name',
      'Generic / Salt',
      'Pack',
      'Schedule',
      'Status',
      'Manufacturer',
      'PTR (INR)',
      'PTC (INR)'
    ];
    const colWidths = [170, 230, 110, 68, 92, 165, 82, 82];

    const colXml = colWidths.map((w) => `<Column ss:Width="${w}"/>`).join('');
    const headerRow = `<Row ss:Height="24">${headers
      .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${xmlEsc(h)}</Data></Cell>`)
      .join('')}</Row>`;

    const dataRows = state.medicines.map((m) => {
      const ptrVal = toNumber(m.ptr, 0);
      const ptcVal = toNumber(m.ptc, 0);
      return `<Row ss:Height="19">` +
        `<Cell ss:StyleID="Text"><Data ss:Type="String">${xmlEsc(m.medicine_name)}</Data></Cell>` +
        `<Cell ss:StyleID="Text"><Data ss:Type="String">${xmlEsc(m.salt)}</Data></Cell>` +
        `<Cell ss:StyleID="Text"><Data ss:Type="String">${xmlEsc(m.pack)}</Data></Cell>` +
        `<Cell ss:StyleID="Center"><Data ss:Type="String">${xmlEsc(m.schedule)}</Data></Cell>` +
        `<Cell ss:StyleID="Center"><Data ss:Type="String">${xmlEsc(m.status)}</Data></Cell>` +
        `<Cell ss:StyleID="Text"><Data ss:Type="String">${xmlEsc(m.manufacturer)}</Data></Cell>` +
        `<Cell ss:StyleID="Money"><Data ss:Type="Number">${ptrVal.toFixed(2)}</Data></Cell>` +
        `<Cell ss:StyleID="Money"><Data ss:Type="Number">${ptcVal.toFixed(2)}</Data></Cell>` +
        `</Row>`;
    }).join('');

    const workbookXml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<?mso-application progid="Excel.Sheet"?>\n` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" ` +
      `xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n` +
      `  <Styles>\n` +
      `    <Style ss:ID="Default"><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#10211E"/></Style>\n` +
      `    <Style ss:ID="Header"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>` +
      `<Interior ss:Color="#0B4F4A" ss:Pattern="Solid"/><Alignment ss:Vertical="Center"/></Style>\n` +
      `    <Style ss:ID="Text"><Alignment ss:Vertical="Center"/></Style>\n` +
      `    <Style ss:ID="Center"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/></Style>\n` +
      `    <Style ss:ID="Money"><NumberFormat ss:Format="0.00"/><Alignment ss:Horizontal="Right" ss:Vertical="Center"/></Style>\n` +
      `  </Styles>\n` +
      `  <Worksheet ss:Name="Medicine Stock">\n` +
      `    <Table>${colXml}${headerRow}${dataRows}</Table>\n` +
      `    <AutoFilter x:Range="R1C1:R${state.medicines.length + 1}C8" xmlns="urn:schemas-microsoft-com:office:excel"/>\n` +
      `  </Worksheet>\n` +
      `</Workbook>`;

    const slug = (state.shop.shop_id || 'pharmacy').replace(/[^a-z0-9_-]/gi, '-');
    triggerDownload(`${slug}-stock.xls`, workbookXml, 'application/vnd.ms-excel;charset=utf-8');
    showToast(`Exported ${state.medicines.length} medicines to Excel (.xls).`);
  }

  function exportStockJson() {
    const cleanRows = state.medicines.map((m) => ({
      medicine_name: m.medicine_name,
      salt: m.salt,
      pack: m.pack,
      schedule: m.schedule,
      status: m.status,
      manufacturer: m.manufacturer,
      ptr: toNumber(m.ptr, 0),
      ptc: toNumber(m.ptc, 0)
    }));
    const slug = (state.shop.shop_id || 'pharmacy').replace(/[^a-z0-9_-]/gi, '-');
    triggerDownload(`${slug}-stock.json`, JSON.stringify(cleanRows, null, 2), 'application/json;charset=utf-8');
    showToast(`Exported ${cleanRows.length} medicines to JSON.`);
  }

  function bindStockEvents() {
    $('stock-search').addEventListener('input', renderStockTable);
    $('stock-filter-status').addEventListener('change', renderStockTable);
    $('btn-export-stock-excel').addEventListener('click', exportStockExcel);
    $('btn-export-stock-csv').addEventListener('click', exportStockCsv);
    $('btn-export-stock-json').addEventListener('click', exportStockJson);
    $('btn-jump-paste').addEventListener('click', () => switchTab('paste'));
    $('btn-jump-upload').addEventListener('click', () => switchTab('upload'));
  }

  /* ------------------------------------------------------------------
   * TAB 2: Bulk CSV / JSON Paste
   * ------------------------------------------------------------------ */
  function renderPastePreview(rows) {
    const wrap = $('paste-preview-wrap');
    const tbody = $('paste-preview-body');
    const count = $('paste-preview-count');

    if (!rows.length) {
      wrap.hidden = true;
      tbody.innerHTML = '';
      return;
    }

    count.textContent = `${rows.length} row(s) staged for import`;
    const modeInput = document.querySelector('input[name="paste-mode"]:checked');
    renderDiffBanner($('paste-diff-summary'), rows, modeInput ? modeInput.value : 'merge');
    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td><strong>${escapeHtml(r.medicine_name)}</strong></td>
        <td>${escapeHtml(r.salt)}</td>
        <td>${escapeHtml(r.pack || '—')}</td>
        <td><span class="med-schedule ${scheduleModifier(r.schedule)}">${escapeHtml(r.schedule)}</span></td>
        <td><span class="status-badge ${statusModifier(r.status)}">${escapeHtml(r.status)}</span></td>
        <td>${escapeHtml(r.manufacturer || '—')}</td>
        <td class="num-col">${formatMoney(r.ptr)}</td>
        <td class="num-col">${formatMoney(r.ptc)}</td>
      </tr>
    `).join('');
    wrap.hidden = false;
  }

  function bindPasteEvents() {
    $('btn-load-sample-csv').addEventListener('click', () => {
      $('paste-input').value = SAMPLE_CSV;
      showToast('Sample CSV loaded. Click "Parse & Preview".');
    });

    $('btn-load-sample-json').addEventListener('click', () => {
      $('paste-input').value = SAMPLE_JSON;
      showToast('Sample JSON loaded. Click "Parse & Preview".');
    });

    $('btn-clear-paste').addEventListener('click', () => {
      $('paste-input').value = '';
      state.stagedPaste = [];
      renderStripAlert($('paste-strip-alert'), []);
      renderPastePreview([]);
    });

    document.querySelectorAll('input[name="paste-mode"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        if (state.stagedPaste.length) renderPastePreview(state.stagedPaste);
      });
    });

    $('btn-parse-paste').addEventListener('click', () => {
      const result = parseTabularInput($('paste-input').value);
      renderStripAlert($('paste-strip-alert'), result.strippedColumns);
      if (result.error) {
        state.stagedPaste = [];
        renderPastePreview([]);
        showToast(result.error, 'error');
        return;
      }
      if (result.rows.length > MAX_IMPORT_ROWS) {
        state.stagedPaste = [];
        renderPastePreview([]);
        showToast(`Rejected: ${result.rows.length.toLocaleString()} rows exceeds the ${MAX_IMPORT_ROWS.toLocaleString()}-row per-file safety cap.`, 'error');
        return;
      }
      if (result.rows.length === 0) {
        state.stagedPaste = [];
        renderPastePreview([]);
        showToast('No valid medicine rows found. Check headers (e.g. medicine_name, salt, status).', 'error');
        return;
      }
      state.stagedPaste = result.rows;
      renderPastePreview(result.rows);
      showToast(`Parsed ${result.rows.length} row(s) (${result.format.toUpperCase()}).`);
    });

    $('btn-import-paste').addEventListener('click', () => {
      const modeInput = document.querySelector('input[name="paste-mode"]:checked');
      const mode = modeInput ? modeInput.value : 'merge';
      applyImportedRows(state.stagedPaste, mode);
      state.stagedPaste = [];
      renderPastePreview([]);
      switchTab('stock');
    });
  }

  /* ------------------------------------------------------------------
   * TAB 3: Upload ERP / CSV Export
   * ------------------------------------------------------------------ */
  function renderUploadPreview(rows) {
    const wrap = $('upload-preview-wrap');
    const tbody = $('upload-preview-body');
    const count = $('upload-preview-count');

    if (!rows.length) {
      wrap.hidden = true;
      tbody.innerHTML = '';
      return;
    }

    count.textContent = `${rows.length} row(s) ready to import`;
    const modeInput = document.querySelector('input[name="upload-mode"]:checked');
    renderDiffBanner($('upload-diff-summary'), rows, modeInput ? modeInput.value : 'merge');
    tbody.innerHTML = rows.slice(0, 200).map((r) => `
      <tr>
        <td><strong>${escapeHtml(r.medicine_name)}</strong></td>
        <td>${escapeHtml(r.salt)}</td>
        <td><span class="status-badge ${statusModifier(r.status)}">${escapeHtml(r.status)}</span></td>
        <td>${escapeHtml(r.manufacturer || '—')}</td>
        <td class="num-col">${formatMoney(r.ptr)}</td>
        <td class="num-col">${formatMoney(r.ptc)}</td>
      </tr>
    `).join('');
    if (rows.length > 200) {
      tbody.innerHTML += `<tr><td colspan="6" class="empty-cell">Showing first 200 of ${rows.length} rows. All ${rows.length} rows will be imported.</td></tr>`;
    }
    wrap.hidden = false;
  }

  function processErpFile(file) {
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!['csv', 'tsv', 'txt'].includes(ext)) {
      showToast('Please upload a .csv, .tsv, or .txt file. Save .xlsx files as .csv first.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const result = parseTabularInput(content);

      const meta = $('upload-file-meta');
      meta.innerHTML = `<div>File loaded: <strong>${escapeHtml(file.name)}</strong> (${Math.max(1, Math.round(file.size / 1024))} KB)</div>`;
      meta.hidden = false;

      renderStripAlert($('upload-strip-alert'), result.strippedColumns);

      const mapEl = $('upload-map-summary');
      if (result.mappings && result.mappings.length > 0) {
        const chips = result.mappings
          .map(([src, dest]) => `<span class="map-chip">${escapeHtml(src)} → <strong>${escapeHtml(dest)}</strong></span>`)
          .join(' ');
        mapEl.innerHTML = `<strong>Mapped columns:</strong> ${chips}`;
        mapEl.hidden = false;
      } else {
        mapEl.hidden = true;
      }

      if (result.error || result.rows.length === 0) {
        state.stagedUpload = [];
        renderUploadPreview([]);
        showToast(result.error || 'No valid medicine rows detected in file.', 'error');
        return;
      }

      if (result.rows.length > MAX_IMPORT_ROWS) {
        state.stagedUpload = [];
        renderUploadPreview([]);
        showToast(`Rejected: ${result.rows.length.toLocaleString()} rows exceeds the ${MAX_IMPORT_ROWS.toLocaleString()}-row per-file safety cap.`, 'error');
        return;
      }

      state.stagedUpload = result.rows;
      renderUploadPreview(result.rows);
      showToast(`Parsed ${result.rows.length} rows from ${file.name}.`);
    };
    reader.onerror = () => {
      showToast('Could not read file.', 'error');
    };
    reader.readAsText(file);
  }

  function bindUploadEvents() {
    const dropzone = $('erp-dropzone');
    const fileInput = $('erp-file-input');

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) {
        processErpFile(fileInput.files[0]);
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
      if (files && files[0]) {
        processErpFile(files[0]);
      }
    });

    document.querySelectorAll('input[name="upload-mode"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        if (state.stagedUpload.length) renderUploadPreview(state.stagedUpload);
      });
    });

    $('btn-clear-upload').addEventListener('click', () => {
      state.stagedUpload = [];
      fileInput.value = '';
      $('upload-file-meta').hidden = true;
      $('upload-map-summary').hidden = true;
      renderStripAlert($('upload-strip-alert'), []);
      renderUploadPreview([]);
    });

    $('btn-import-upload').addEventListener('click', () => {
      const modeInput = document.querySelector('input[name="upload-mode"]:checked');
      const mode = modeInput ? modeInput.value : 'merge';
      applyImportedRows(state.stagedUpload, mode);
      state.stagedUpload = [];
      fileInput.value = '';
      renderUploadPreview([]);
      switchTab('stock');
    });
  }

  /* ------------------------------------------------------------------
   * TAB 4: Shop & Pharmacist Profile + Live Offline SVG QR Preview
   * ------------------------------------------------------------------ */
  const PROFILE_FIELD_MAP = [
    ['prof-shop-name', 'shop_name'],
    ['prof-shop-name-hi', 'shop_name_hi'],
    ['prof-tagline', 'tagline'],
    ['prof-tagline-hi', 'tagline_hi'],
    ['prof-domain', 'domain'],
    ['prof-licence-holder', 'licence_holder'],
    ['prof-licence-20', 'licence_no_20'],
    ['prof-licence-21', 'licence_no_21'],
    ['prof-licence-valid', 'licence_valid_upto'],
    ['prof-district', 'district'],
    ['prof-state', 'state'],
    ['prof-address', 'address'],
    ['prof-address-hi', 'address_hi'],
    ['prof-phone', 'phone'],
    ['prof-whatsapp', 'whatsapp'],
    ['prof-maps-url', 'maps_url'],
    ['prof-pharm-name', 'pharmacist_name'],
    ['prof-pharm-name-hi', 'pharmacist_name_hi'],
    ['prof-pharm-qual', 'pharmacist_qualification'],
    ['prof-pharm-qual-hi', 'pharmacist_qualification_hi'],
    ['prof-pharm-reg', 'pharmacist_reg_no'],
    ['prof-pharm-reg-valid', 'pharmacist_reg_valid'],
    ['prof-update-freq', 'update_frequency'],
    ['prof-di-office', 'drug_inspector_office']
  ];

  function populateProfileForm() {
    for (const [elId, key] of PROFILE_FIELD_MAP) {
      const el = $(elId);
      if (el) el.value = state.shop[key] ?? '';
    }
    const sampleCb = $('prof-sample-banner');
    if (sampleCb) sampleCb.checked = Boolean(state.shop.sample_banner);
    const previewImg = $('prof-photo-preview');
    if (previewImg) {
      previewImg.src = state.shop.pharmacist_photo || './photos/pharmacist-avatar.svg';
    }
    const dlPhotoBtn = $('btn-download-resized-photo');
    if (dlPhotoBtn) {
      dlPhotoBtn.hidden = !String(state.shop.pharmacist_photo || '').startsWith('data:image/jpeg');
    }
    renderQrPreview();
  }

  function resizePharmacistPhotoToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          URL.revokeObjectURL(objectUrl);
          const TARGET_SIZE = 400;
          const MAX_BYTES = 95 * 1024;
          const canvas = document.createElement('canvas');
          canvas.width = TARGET_SIZE;
          canvas.height = TARGET_SIZE;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);

          // Square center-crop (biased slightly upward so faces/headroom frame well)
          const srcW = img.naturalWidth || img.width;
          const srcH = img.naturalHeight || img.height;
          const side = Math.min(srcW, srcH);
          const sx = Math.round((srcW - side) / 2);
          const sy = Math.round((srcH - side) * 0.22);

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

          let quality = 0.86;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          const byteLen = (url) => Math.round(((url.length - url.indexOf(',') - 1) * 3) / 4);

          while (byteLen(dataUrl) > MAX_BYTES && quality > 0.42) {
            quality -= 0.08;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }

          resolve({
            dataUrl,
            width: TARGET_SIZE,
            height: TARGET_SIZE,
            sizeKb: Math.max(1, Math.round(byteLen(dataUrl) / 1024))
          });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not decode image file.'));
      };
      img.src = objectUrl;
    });
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const bin = atob(parts[1]);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return new Blob([buf], { type: mime });
  }

  function renderQrPreview() {
    const rawDomain = ($('prof-domain') ? $('prof-domain').value : state.shop.domain) || '';
    const cleaned = rawDomain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || 'shribalajimedical.in';
    const fullUrl = `https://${cleaned}`;

    const isTemp = /\.pages\.dev/i.test(cleaned) || /localhost|127\.0\.0\.1/i.test(cleaned);
    const domainWarn = $('domain-warning');
    const qrWarn = $('admin-qr-warning');
    if (domainWarn) domainWarn.hidden = !isTemp;
    if (qrWarn) qrWarn.hidden = !isTemp;

    const urlEl = $('admin-qr-url');
    if (urlEl) urlEl.textContent = fullUrl;

    const box = $('admin-qr-container');
    if (!box) return;

    if (window.PharmacyQR && typeof window.PharmacyQR.renderSVG === 'function') {
      try {
        const svg = window.PharmacyQR.renderSVG(fullUrl, {
          margin: 3,
          dark: '#0B1F1C',
          light: '#FFFFFF',
          title: `Counter QR for ${escapeHtml(cleaned)}`
        });
        box.innerHTML = svg;
        state.lastQrSvg = svg;
      } catch (err) {
        state.lastQrSvg = '';
        box.innerHTML = `<div class="field-hint">${escapeHtml(err.message)}</div>`;
      }
    } else {
      state.lastQrSvg = '';
      box.innerHTML = `<div class="field-hint">QR encoder unavailable.<br><code>${escapeHtml(fullUrl)}</code></div>`;
    }
  }

  function bindProfileEvents() {
    $('prof-domain').addEventListener('input', renderQrPreview);

    const photoInput = $('prof-pharm-photo-file');
    const photoStatus = $('prof-photo-status');
    const dlPhotoBtn = $('btn-download-resized-photo');

    $('btn-upload-photo').addEventListener('click', () => photoInput.click());

    photoInput.addEventListener('change', async () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
        showToast('Please select a JPG, PNG, or WebP photo.', 'error');
        photoInput.value = '';
        return;
      }
      try {
        photoStatus.textContent = 'Resizing & compressing photo…';
        const resized = await resizePharmacistPhotoToDataUrl(file);
        state.shop.pharmacist_photo = resized.dataUrl;
        $('prof-photo-preview').src = resized.dataUrl;
        dlPhotoBtn.hidden = false;
        photoStatus.innerHTML = `<strong>Ready:</strong> ${resized.width}×${resized.height} px · ${resized.sizeKb} KB JPG (under 100 KB target). Click <em>Save Profile</em> &amp; <em>Publish</em> to update the public page.`;
        setDirty(true);
        showToast(`Photo resized to ${resized.width}×${resized.height} px (${resized.sizeKb} KB JPG).`);
      } catch (err) {
        photoStatus.textContent = 'Could not process image. Please try another photo.';
        showToast(err.message || 'Image resize failed.', 'error');
      } finally {
        photoInput.value = '';
      }
    });

    dlPhotoBtn.addEventListener('click', () => {
      const url = String(state.shop.pharmacist_photo || '');
      if (!url.startsWith('data:image/jpeg')) return;
      const blob = dataUrlToBlob(url);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'pharmacist.jpg';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 250);
      showToast('Downloaded resized pharmacist.jpg.');
    });

    $('btn-reset-photo').addEventListener('click', () => {
      state.shop.pharmacist_photo = './photos/pharmacist-avatar.svg';
      $('prof-photo-preview').src = './photos/pharmacist-avatar.svg';
      dlPhotoBtn.hidden = true;
      photoStatus.textContent = 'Default vector avatar restored. Upload any JPG, PNG, or WebP to auto-resize to 400×400 px JPG.';
      setDirty(true);
      showToast('Restored default pharmacist avatar.');
    });

    $('profile-form').addEventListener('submit', (e) => {
      e.preventDefault();
      for (const [elId, key] of PROFILE_FIELD_MAP) {
        const el = $(elId);
        if (!el) continue;
        if (key === 'domain') {
          state.shop[key] = el.value.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
        } else {
          state.shop[key] = el.value.trim();
        }
      }
      state.shop.sample_banner = Boolean($('prof-sample-banner').checked);
      setDirty(true);
      renderHeaderMeta();
      renderQrPreview();
      showToast('Profile saved (click Publish to Live Preview to update index.html).');
    });

    $('btn-download-qr-svg').addEventListener('click', () => {
      if (!state.lastQrSvg) {
        showToast('QR SVG is not ready yet.', 'error');
        return;
      }
      const domainSlug = (state.shop.domain || 'pharmacy').replace(/[^a-z0-9.-]/gi, '-');
      triggerDownload(`qr-${domainSlug}.svg`, state.lastQrSvg, 'image/svg+xml;charset=utf-8');
      showToast('Downloaded counter standee QR (SVG).');
    });
  }

  /* ------------------------------------------------------------------
   * TAB 5: Private Supplier KYC Register (Dec 10 Rule — Admin Only)
   * ------------------------------------------------------------------ */
  function checkAadhaarWarning() {
    const val = $('kyc-id-ref').value;
    $('kyc-aadhaar-warning').hidden = !hasUnmaskedAadhaar(val);
  }

  function renderKycTable() {
    const tbody = $('kyc-table-body');
    if (!state.kyc.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-cell">No private supplier KYC records added yet.</td></tr>';
      return;
    }

    tbody.innerHTML = state.kyc.map((r) => `
      <tr>
        <td><strong>${escapeHtml(r.agent_name)}</strong></td>
        <td>${escapeHtml(r.firm_name)}</td>
        <td><code>${escapeHtml(r.firm_dl_no)}</code></td>
        <td>${escapeHtml(r.mobile)}</td>
        <td>${escapeHtml(r.address || '—')}</td>
        <td><code class="masked-ref">${escapeHtml(r.id_proof_ref)}</code></td>
        <td>${escapeHtml(r.verified_date || '—')}</td>
        <td class="actions-col">
          <div class="row-actions">
            <button type="button" class="btn btn-ghost btn-xs" data-kyc-action="edit" data-id="${escapeHtml(r.id)}">Edit</button>
            <button type="button" class="btn btn-ghost btn-xs btn-ghost-danger" data-kyc-action="delete" data-id="${escapeHtml(r.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function resetKycForm() {
    $('kyc-form').reset();
    $('kyc-edit-id').value = '';
    $('btn-kyc-submit').textContent = 'Save KYC Record';
    $('btn-kyc-cancel-edit').hidden = true;
    $('kyc-aadhaar-warning').hidden = true;
  }

  function exportKycCsv() {
    if (!state.kyc.length) {
      showToast('No private KYC records to export.', 'error');
      return;
    }
    const headers = ['agent_name', 'firm_name', 'firm_dl_no', 'mobile', 'address', 'id_proof_ref', 'verified_date'];
    const lines = [headers.join(',')];
    for (const r of state.kyc) {
      lines.push(headers.map((h) => csvCell(r[h])).join(','));
    }
    triggerDownload('PRIVATE-supplier-kyc-backup.csv', lines.join('\n'), 'text/csv;charset=utf-8');
    showToast('Exported PRIVATE Supplier KYC backup CSV. Keep offline / private.');
  }

  function bindKycEvents() {
    $('kyc-id-ref').addEventListener('input', checkAadhaarWarning);

    $('btn-mask-aadhaar').addEventListener('click', () => {
      $('kyc-id-ref').value = maskAadhaarText($('kyc-id-ref').value);
      checkAadhaarWarning();
      showToast('ID proof reference masked to last 4 digits.');
    });

    $('kyc-form').addEventListener('submit', (e) => {
      e.preventDefault();
      let idRef = $('kyc-id-ref').value.trim();

      if (hasUnmaskedAadhaar(idRef)) {
        const maskNow = window.confirm(
          'Unmasked 12-digit number detected (possible raw Aadhaar). Click OK to auto-mask it (AADHAAR-****1234) before saving.'
        );
        if (!maskNow) {
          checkAadhaarWarning();
          $('kyc-id-ref').focus();
          return;
        }
        idRef = maskAadhaarText(idRef);
        $('kyc-id-ref').value = idRef;
        checkAadhaarWarning();
      }

      const editId = $('kyc-edit-id').value;
      const record = {
        id: editId || makeId('kyc'),
        agent_name: $('kyc-agent-name').value.trim(),
        firm_name: $('kyc-firm').value.trim(),
        firm_dl_no: $('kyc-dl').value.trim(),
        mobile: $('kyc-mobile').value.trim(),
        address: $('kyc-address').value.trim(),
        id_proof_ref: idRef,
        verified_date: $('kyc-date').value || ''
      };

      if (editId) {
        const idx = state.kyc.findIndex((r) => r.id === editId);
        if (idx !== -1) state.kyc[idx] = record;
        showToast(`Updated private KYC record for ${record.agent_name}.`);
      } else {
        state.kyc.unshift(record);
        showToast(`Saved private KYC record for ${record.agent_name} (never published).`);
      }

      saveKycToLocal();
      resetKycForm();
      renderKycTable();
    });

    $('btn-kyc-cancel-edit').addEventListener('click', resetKycForm);
    $('btn-export-kyc-csv').addEventListener('click', exportKycCsv);

    $('kyc-table-body').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-kyc-action]');
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.kycAction;
      const rec = state.kyc.find((r) => r.id === id);
      if (!rec) return;

      if (action === 'edit') {
        $('kyc-edit-id').value = rec.id;
        $('kyc-agent-name').value = rec.agent_name;
        $('kyc-firm').value = rec.firm_name;
        $('kyc-dl').value = rec.firm_dl_no;
        $('kyc-mobile').value = rec.mobile;
        $('kyc-address').value = rec.address;
        $('kyc-id-ref').value = rec.id_proof_ref;
        $('kyc-date').value = rec.verified_date;
        $('btn-kyc-submit').textContent = 'Update KYC Record';
        $('btn-kyc-cancel-edit').hidden = false;
        checkAadhaarWarning();
        $('kyc-agent-name').focus();
      } else if (action === 'delete') {
        if (!window.confirm(`Delete private KYC record for "${rec.agent_name}"?`)) return;
        state.kyc = state.kyc.filter((r) => r.id !== id);
        saveKycToLocal();
        renderKycTable();
        showToast(`Deleted KYC record for ${rec.agent_name}.`);
      }
    });
  }

  /* ------------------------------------------------------------------
   * Header Actions & Initialization
   * ------------------------------------------------------------------ */
  function bindHeaderEvents() {
    $('btn-publish').addEventListener('click', publishToLivePreview);
    $('btn-download-json').addEventListener('click', downloadDemoJson);
    $('btn-reset-sample').addEventListener('click', resetToOriginalSample);
    $('btn-lock-admin').addEventListener('click', lockAdmin);
  }

  async function init() {
    refreshGateUI();
    bindGateEvents();
    bindTabs();
    bindHeaderEvents();
    bindStockEvents();
    bindPasteEvents();
    bindUploadEvents();
    bindProfileEvents();
    bindKycEvents();
    startIstClock();
    renderDailyCapBadge();
    setInterval(renderDailyCapBadge, 30000);

    await loadInitialData();

    if (sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1') {
      unlockAdmin();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
