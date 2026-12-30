/**
 * Shared helpers for UP Pharmacy Disclosure Cloudflare Pages Functions.
 * Zero hardcoded secrets — all credentials come from Cloudflare Pages env vars.
 */

export const MAX_IMPORT_ROWS = 5000;
export const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
export const COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_PHOTO_DATA_URL_CHARS = 138000; // ~100 KB binary base64

export const ALLOWED_MEDICINE_KEYS = Object.freeze([
  'medicine_name',
  'salt',
  'pack',
  'schedule',
  'status',
  'manufacturer',
  'ptr',
  'ptc',
]);

const ALLOWED_STATUS_MAP = Object.freeze({
  'in stock': 'In Stock',
  available: 'In Stock',
  'low stock': 'Low Stock',
  low: 'Low Stock',
  limited: 'Low Stock',
  'out of stock': 'Out of Stock',
  oos: 'Out of Stock',
  unavailable: 'Out of Stock',
});

const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30
const MONTHS_SHORT = Object.freeze([
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]);

// Unambiguous URL-safe alphabet (omits 0, O, 1, l, I for easy WhatsApp sharing)
const ACCESS_KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_';

const LOCAL_PHOTO_PATH_RE = /^(?:\.\/|\/)photos\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:jpe?g|png|webp|svg)$/i;
const DATA_URL_IMAGE_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

/**
 * Create a JSON Response with safe default security headers.
 */
export function json(data, status = 200, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  };
  return new Response(JSON.stringify(data), { status, headers });
}

/**
 * Compute lowercase SHA-256 hex digest using Web Crypto.
 */
export async function sha256Hex(value) {
  const input = typeof value === 'string' ? value : String(value ?? '');
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashBytes = new Uint8Array(hashBuffer);
  let hex = '';
  for (let i = 0; i < hashBytes.length; i++) {
    hex += hashBytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Constant-time string comparison using UTF-8 bytes.
 * Uses crypto.subtle.timingSafeEqual when available, with a constant-time XOR fallback.
 */
export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const enc = new TextEncoder();
  const bytesA = enc.encode(a);
  const bytesB = enc.encode(b);

  if (bytesA.length !== bytesB.length) return false;

  if (typeof crypto?.subtle?.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(bytesA, bytesB);
  }

  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

/**
 * Verify Super Admin Bearer token against env.SUPER_ADMIN_KEY.
 * Hashing both inputs before comparison avoids length leaks and keeps runtime constant.
 * Always returns false if env.SUPER_ADMIN_KEY is missing or empty.
 */
export async function isSuperAdmin(request, env) {
  const configuredKey = typeof env?.SUPER_ADMIN_KEY === 'string' ? env.SUPER_ADMIN_KEY.trim() : '';
  if (!configuredKey) return false;

  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  const providedKey = match[1].trim();
  if (!providedKey) return false;

  const [providedHash, configuredHash] = await Promise.all([
    sha256Hex(providedKey),
    sha256Hex(configuredKey),
  ]);
  return timingSafeEqualStr(providedHash, configuredHash);
}

/**
 * Normalize a hostname or URL-like domain string:
 * lowercases, strips scheme, path/query/hash, trailing slashes, and port.
 */
export function normalizeDomain(raw) {
  if (typeof raw !== 'string') return '';
  let d = raw.trim().toLowerCase();
  if (!d) return '';

  // Strip protocol (http://, https://, etc.)
  d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  // Strip any path, query string, or fragment
  d = d.split(/[/?#]/)[0];
  // Strip trailing slashes (defensive) and port number
  d = d.replace(/\/+$/, '');
  d = d.replace(/:\d+$/, '');
  // Strip trailing root dot if present
  d = d.replace(/\.+$/, '');
  return d;
}

/**
 * Return current (or provided) timestamp formatted in IST (UTC+05:30).
 */
export function getIstNow(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const monthIdx = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const seconds = shifted.getUTCSeconds();

  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hours).padStart(2, '0');
  const min = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  return {
    iso: `${year}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`,
    display: `${dd} ${MONTHS_SHORT[monthIdx]} ${year}, ${hh}:${min} IST`,
    dateKey: `${year}-${mm}-${dd}`,
    timeDisplay: `${hh}:${min} IST`,
  };
}

function cleanText(val, maxLen, fallback = '') {
  if (val === null || val === undefined) return fallback;
  const s = String(val).replace(/\s+/g, ' ').trim();
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

function normalizePrice(val) {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = typeof val === 'string' ? val.replace(/[₹,\s]/g, '') : val;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

function normalizeSchedule(val) {
  const s = cleanText(val, 32, 'OTC').toUpperCase();
  if (s === 'H1' || s === 'SCH H1' || s === 'SCHEDULE H1') return 'H1';
  if (s === 'H' || s === 'SCH H' || s === 'SCHEDULE H' || s === 'RX') return 'H';
  if (s === 'X' || s === 'SCH X' || s === 'SCHEDULE X') return 'X';
  if (s === 'OTC' || s === 'GENERAL' || s === 'NON-RX') return 'OTC';
  return cleanText(val, 32, 'OTC');
}

function normalizeStatus(val) {
  const key = cleanText(val, 64, 'In Stock').toLowerCase();
  return ALLOWED_STATUS_MAP[key] || 'In Stock';
}

/**
 * Strictly sanitize a raw medicine row using ALLOWED_MEDICINE_KEYS.
 * Unknown/private columns (mob_no, adhr, pt_name, inv#, rx_no, etc.) are always dropped.
 * Returns null if medicine_name is missing/empty.
 */
export function sanitizeMedicineRow(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const picked = {};
  for (const key of ALLOWED_MEDICINE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(raw, key)) {
      picked[key] = raw[key];
    }
  }

  const medicine_name = cleanText(picked.medicine_name, 200, '');
  if (!medicine_name) return null;

  return {
    medicine_name,
    salt: cleanText(picked.salt, 300, '—'),
    pack: cleanText(picked.pack, 100, ''),
    schedule: normalizeSchedule(picked.schedule),
    status: normalizeStatus(picked.status),
    manufacturer: cleanText(picked.manufacturer, 150, ''),
    ptr: normalizePrice(picked.ptr),
    ptc: normalizePrice(picked.ptc),
  };
}

/**
 * Validate pharmacist photo URL/value.
 * Accepts safe local /photos/*.(jpg|jpeg|png|webp|svg) paths or compact base64
 * jpeg/png/webp data URLs strictly under 138,000 chars (~100 KB binary).
 * Rejects javascript:, SVG data URIs, path traversal, and external arbitrary URLs.
 */
export function validatePhotoValue(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: './photos/pharmacist-avatar.svg' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'pharmacist_photo must be a string.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: './photos/pharmacist-avatar.svg' };
  }

  // Reject control characters or path traversal
  if (/[\x00-\x1f\x7f]/.test(trimmed) || trimmed.includes('..')) {
    return { ok: false, error: 'Invalid pharmacist_photo value.' };
  }

  if (LOCAL_PHOTO_PATH_RE.test(trimmed)) {
    return { ok: true, value: trimmed };
  }

  if (trimmed.startsWith('data:')) {
    if (trimmed.length >= MAX_PHOTO_DATA_URL_CHARS) {
      return { ok: false, error: 'pharmacist_photo data URL exceeds maximum size (~100 KB).' };
    }
    if (!DATA_URL_IMAGE_RE.test(trimmed)) {
      return { ok: false, error: 'pharmacist_photo data URL must be base64 JPEG, PNG, or WebP.' };
    }
    return { ok: true, value: trimmed };
  }

  return {
    ok: false,
    error: 'pharmacist_photo must be a local /photos/ image path or a compact JPEG/PNG/WebP data URL.',
  };
}

/**
 * Generate a cryptographically random URL-safe access key using rejection sampling.
 */
export function generateAccessKey(length = 24) {
  const len = Number.isInteger(length) && length > 0 ? length : 24;
  const alphabetLen = ACCESS_KEY_ALPHABET.length;
  const maxValidByte = 256 - (256 % alphabetLen);
  const chars = [];

  while (chars.length < len) {
    const buf = new Uint8Array(Math.max(len - chars.length, 16) * 2);
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && chars.length < len; i++) {
      const byte = buf[i];
      if (byte < maxValidByte) {
        chars.push(ACCESS_KEY_ALPHABET[byte % alphabetLen]);
      }
    }
  }

  return chars.join('');
}

/**
 * Read and parse a JSON request body enforcing Content-Type and byte limit.
 * Streams chunks so chunked requests without Content-Length are still capped.
 */
export async function readJsonBodyWithLimit(request, maxBytes = MAX_BODY_BYTES) {
  const contentType = request.headers.get('Content-Type') || '';
  if (!/^application\/json(?:\s*;|$)/i.test(contentType.trim())) {
    return {
      ok: false,
      response: json({ error: 'Content-Type must be application/json.' }, 415),
    };
  }

  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      return {
        ok: false,
        response: json({ error: `Request body exceeds ${maxBytes} byte limit.` }, 413),
      };
    }
  }

  if (!request.body) {
    return {
      ok: false,
      response: json({ error: 'Request body is required.' }, 400),
    };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return {
          ok: false,
          response: json({ error: `Request body exceeds ${maxBytes} byte limit.` }, 413),
        };
      }
      chunks.push(value);
    }
  } catch {
    return {
      ok: false,
      response: json({ error: 'Failed to read request body.' }, 400),
    };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let parsed;
  try {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(combined);
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      response: json({ error: 'Invalid JSON payload.' }, 400),
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      response: json({ error: 'JSON payload must be an object.' }, 400),
    };
  }

  return { ok: true, body: parsed };
}
