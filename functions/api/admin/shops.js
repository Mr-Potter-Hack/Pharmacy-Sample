/**
 * /api/admin/shops — Super Admin tenant management endpoint.
 * Strictly requires Authorization: Bearer <SUPER_ADMIN_KEY>.
 * Never returns access_key_hash; newly generated access keys are returned ONCE.
 */

import {
  generateAccessKey,
  isSuperAdmin,
  json,
  normalizeDomain,
  readJsonBodyWithLimit,
  sha256Hex,
  validatePhotoValue,
} from '../_utils.js';

const SHOP_ID_RE = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const SAFE_SHOP_SELECT = `
  s.shop_id,
  s.domain,
  s.shop_name,
  s.shop_name_hi,
  s.tagline,
  s.tagline_hi,
  s.licence_holder,
  s.licence_no_20,
  s.licence_no_21,
  s.licence_valid_upto,
  s.district,
  s.state,
  s.address,
  s.address_hi,
  s.phone,
  s.whatsapp,
  s.maps_url,
  s.pharmacist_name,
  s.pharmacist_name_hi,
  s.pharmacist_qualification,
  s.pharmacist_qualification_hi,
  s.pharmacist_reg_no,
  s.pharmacist_reg_valid,
  s.pharmacist_photo,
  s.update_frequency,
  s.drug_inspector_office,
  s.last_updated,
  s.last_updated_display,
  s.can_self_edit,
  s.is_active,
  CASE WHEN s.access_key_hash IS NOT NULL AND s.access_key_hash != '' THEN 1 ELSE 0 END AS has_access_key,
  s.max_bulk_per_day,
  s.mode,
  s.sample_banner,
  s.today_publish_date,
  s.today_publish_count,
  s.last_publish_ts,
  s.created_at,
  COALESCE(mc.cnt, 0) AS medicine_count
`;

const EDITABLE_TEXT_FIELDS = Object.freeze([
  'shop_name',
  'shop_name_hi',
  'tagline',
  'tagline_hi',
  'licence_holder',
  'licence_no_20',
  'licence_no_21',
  'licence_valid_upto',
  'district',
  'state',
  'address',
  'address_hi',
  'phone',
  'whatsapp',
  'maps_url',
  'pharmacist_name',
  'pharmacist_name_hi',
  'pharmacist_qualification',
  'pharmacist_qualification_hi',
  'pharmacist_reg_no',
  'pharmacist_reg_valid',
  'update_frequency',
  'drug_inspector_office',
]);

function formatShopRow(row) {
  if (!row) return null;
  return {
    ...row,
    can_self_edit: Number(row.can_self_edit) === 1 ? 1 : 0,
    is_active: Number(row.is_active) === 1 ? 1 : 0,
    sample_banner: Number(row.sample_banner) === 1 ? 1 : 0,
    has_access_key: Boolean(row.has_access_key),
    medicine_count: Number(row.medicine_count || 0),
  };
}

function toFlagInt(val, fallback = 0) {
  if (val === undefined || val === null) return fallback;
  if (val === true || val === 1 || val === '1' || val === 'true') return 1;
  if (val === false || val === 0 || val === '0' || val === 'false') return 0;
  return null;
}

function cleanStr(val, maxLen = 300, fallback = '') {
  if (val === undefined || val === null) return fallback;
  return String(val).trim().slice(0, maxLen);
}

async function fetchSingleShop(db, shopId) {
  const row = await db
    .prepare(
      `SELECT ${SAFE_SHOP_SELECT}
       FROM shops s
       LEFT JOIN (SELECT shop_id, COUNT(*) AS cnt FROM medicines GROUP BY shop_id) mc
         ON mc.shop_id = s.shop_id
       WHERE s.shop_id = ?
       LIMIT 1`
    )
    .bind(shopId)
    .first();
  return formatShopRow(row);
}

export async function onRequestGet({ request, env }) {
  if (!(await isSuperAdmin(request, env))) {
    return json({ error: 'Unauthorized.' }, 401);
  }
  if (!env?.DB) {
    return json({ error: 'Database binding is not configured.' }, 500);
  }

  try {
    const result = await env.DB.prepare(
      `SELECT ${SAFE_SHOP_SELECT}
       FROM shops s
       LEFT JOIN (SELECT shop_id, COUNT(*) AS cnt FROM medicines GROUP BY shop_id) mc
         ON mc.shop_id = s.shop_id
       ORDER BY s.created_at DESC, s.shop_name COLLATE NOCASE ASC`
    ).all();

    const shops = (result?.results || []).map(formatShopRow);
    return json({ ok: true, shops });
  } catch (err) {
    console.error('GET /api/admin/shops failed:', err);
    return json({ error: 'Failed to list shops.' }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await isSuperAdmin(request, env))) {
    return json({ error: 'Unauthorized.' }, 401);
  }
  if (!env?.DB) {
    return json({ error: 'Database binding is not configured.' }, 500);
  }

  const parsed = await readJsonBodyWithLimit(request);
  if (!parsed.ok) {
    return parsed.response;
  }
  const body = parsed.body;

  const shopId = cleanStr(body.shop_id, 64, '').toLowerCase();
  if (!SHOP_ID_RE.test(shopId)) {
    return json(
      { error: 'shop_id must be 3–64 lowercase alphanumeric/hyphen characters (no leading/trailing hyphen).' },
      400
    );
  }

  const domain = normalizeDomain(body.domain);
  if (!domain || !DOMAIN_RE.test(domain)) {
    return json({ error: 'A valid custom domain name is required (e.g., examplemedical.in).' }, 400);
  }

  const shopName = cleanStr(body.shop_name, 200, '');
  if (!shopName) {
    return json({ error: 'shop_name is required.' }, 400);
  }

  const photoCheck = validatePhotoValue(body.pharmacist_photo);
  if (!photoCheck.ok) {
    return json({ error: photoCheck.error }, 400);
  }

  const mode = cleanStr(body.mode, 16, 'retail').toLowerCase();
  if (mode !== 'retail' && mode !== 'hospital') {
    return json({ error: 'mode must be "retail" or "hospital".' }, 400);
  }

  const canSelfEdit = toFlagInt(body.can_self_edit, 0);
  const isActive = toFlagInt(body.is_active, 1);
  const sampleBanner = toFlagInt(body.sample_banner, 0);
  if (canSelfEdit === null || isActive === null || sampleBanner === null) {
    return json({ error: 'can_self_edit, is_active, and sample_banner must be 0/1 or boolean.' }, 400);
  }

  let maxBulkPerDay = 2;
  if (body.max_bulk_per_day !== undefined && body.max_bulk_per_day !== null && body.max_bulk_per_day !== '') {
    const n = Number(body.max_bulk_per_day);
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      return json({ error: 'max_bulk_per_day must be an integer between 1 and 50.' }, 400);
    }
    maxBulkPerDay = n;
  }

  // Generate a one-time access key if self-edit is enabled or explicitly requested
  let generatedAccessKey = null;
  let accessKeyHash = null;
  if (canSelfEdit === 1 || body.generate_key === true) {
    generatedAccessKey = generateAccessKey(24);
    accessKeyHash = await sha256Hex(generatedAccessKey);
  }

  try {
    await env.DB.prepare(
      `INSERT INTO shops (
         shop_id, domain, shop_name, shop_name_hi, tagline, tagline_hi,
         licence_holder, licence_no_20, licence_no_21, licence_valid_upto,
         district, state, address, address_hi, phone, whatsapp, maps_url,
         pharmacist_name, pharmacist_name_hi, pharmacist_qualification,
         pharmacist_qualification_hi, pharmacist_reg_no, pharmacist_reg_valid,
         pharmacist_photo, update_frequency, drug_inspector_office,
         can_self_edit, is_active, access_key_hash, max_bulk_per_day, mode, sample_banner
       ) VALUES (
         ?, ?, ?, ?, ?, ?,
         ?, ?, ?, ?,
         ?, ?, ?, ?, ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?, ?, ?, ?
       )`
    )
      .bind(
        shopId,
        domain,
        shopName,
        cleanStr(body.shop_name_hi, 200),
        cleanStr(body.tagline, 300),
        cleanStr(body.tagline_hi, 300),
        cleanStr(body.licence_holder, 150),
        cleanStr(body.licence_no_20, 100),
        cleanStr(body.licence_no_21, 100),
        cleanStr(body.licence_valid_upto, 60),
        cleanStr(body.district, 100),
        cleanStr(body.state, 100, 'Uttar Pradesh'),
        cleanStr(body.address, 400),
        cleanStr(body.address_hi, 400),
        cleanStr(body.phone, 40),
        cleanStr(body.whatsapp, 30),
        cleanStr(body.maps_url, 400),
        cleanStr(body.pharmacist_name, 150),
        cleanStr(body.pharmacist_name_hi, 150),
        cleanStr(body.pharmacist_qualification, 150),
        cleanStr(body.pharmacist_qualification_hi, 150),
        cleanStr(body.pharmacist_reg_no, 100),
        cleanStr(body.pharmacist_reg_valid, 60),
        photoCheck.value,
        cleanStr(body.update_frequency, 40, 'Weekly'),
        cleanStr(body.drug_inspector_office, 200),
        canSelfEdit,
        isActive,
        accessKeyHash,
        maxBulkPerDay,
        mode,
        sampleBanner
      )
      .run();
  } catch (err) {
    const msg = String(err?.message || err);
    if (msg.includes('UNIQUE constraint failed')) {
      return json({ error: 'A shop with this shop_id or domain already exists.' }, 409);
    }
    console.error('POST /api/admin/shops insert failed:', err);
    return json({ error: 'Failed to create shop.' }, 500);
  }

  const createdShop = await fetchSingleShop(env.DB, shopId);
  const response = { ok: true, shop: createdShop };
  if (generatedAccessKey) {
    // Returned ONCE — only the SHA-256 hash is persisted in D1
    response.generated_access_key = generatedAccessKey;
  }
  return json(response, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!(await isSuperAdmin(request, env))) {
    return json({ error: 'Unauthorized.' }, 401);
  }
  if (!env?.DB) {
    return json({ error: 'Database binding is not configured.' }, 500);
  }

  const parsed = await readJsonBodyWithLimit(request);
  if (!parsed.ok) {
    return parsed.response;
  }
  const body = parsed.body;

  const shopId = cleanStr(body.shop_id, 64, '').toLowerCase();
  if (!shopId) {
    return json({ error: 'shop_id is required.' }, 400);
  }

  if (body.rotate_access_key === true && body.clear_access_key === true) {
    return json({ error: 'Cannot set both rotate_access_key and clear_access_key.' }, 400);
  }

  let existing;
  try {
    existing = await env.DB.prepare('SELECT shop_id FROM shops WHERE shop_id = ? LIMIT 1')
      .bind(shopId)
      .first();
  } catch (err) {
    console.error('PATCH /api/admin/shops lookup failed:', err);
    return json({ error: 'Failed to look up shop.' }, 500);
  }

  if (!existing) {
    return json({ error: 'Shop not found.' }, 404);
  }

  const setClauses = [];
  const params = [];

  if (Object.prototype.hasOwnProperty.call(body, 'domain')) {
    const domain = normalizeDomain(body.domain);
    if (!domain || !DOMAIN_RE.test(domain)) {
      return json({ error: 'Invalid domain name.' }, 400);
    }
    setClauses.push('domain = ?');
    params.push(domain);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'can_self_edit')) {
    const flag = toFlagInt(body.can_self_edit, null);
    if (flag === null) return json({ error: 'can_self_edit must be 0/1 or boolean.' }, 400);
    setClauses.push('can_self_edit = ?');
    params.push(flag);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'is_active')) {
    const flag = toFlagInt(body.is_active, null);
    if (flag === null) return json({ error: 'is_active must be 0/1 or boolean.' }, 400);
    setClauses.push('is_active = ?');
    params.push(flag);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'sample_banner')) {
    const flag = toFlagInt(body.sample_banner, null);
    if (flag === null) return json({ error: 'sample_banner must be 0/1 or boolean.' }, 400);
    setClauses.push('sample_banner = ?');
    params.push(flag);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'mode')) {
    const mode = cleanStr(body.mode, 16, '').toLowerCase();
    if (mode !== 'retail' && mode !== 'hospital') {
      return json({ error: 'mode must be "retail" or "hospital".' }, 400);
    }
    setClauses.push('mode = ?');
    params.push(mode);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'max_bulk_per_day')) {
    const n = Number(body.max_bulk_per_day);
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      return json({ error: 'max_bulk_per_day must be an integer between 1 and 50.' }, 400);
    }
    setClauses.push('max_bulk_per_day = ?');
    params.push(n);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'pharmacist_photo')) {
    const photoCheck = validatePhotoValue(body.pharmacist_photo);
    if (!photoCheck.ok) {
      return json({ error: photoCheck.error }, 400);
    }
    setClauses.push('pharmacist_photo = ?');
    params.push(photoCheck.value);
  }

  for (const field of EDITABLE_TEXT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      const val = cleanStr(body[field], 400, '');
      if (field === 'shop_name' && !val) {
        return json({ error: 'shop_name cannot be empty.' }, 400);
      }
      setClauses.push(`${field} = ?`);
      params.push(val);
    }
  }

  let generatedAccessKey = null;
  if (body.clear_access_key === true) {
    setClauses.push('access_key_hash = NULL');
  } else if (body.rotate_access_key === true) {
    generatedAccessKey = generateAccessKey(24);
    const hash = await sha256Hex(generatedAccessKey);
    setClauses.push('access_key_hash = ?');
    params.push(hash);
  }

  if (setClauses.length === 0) {
    return json({ error: 'No valid fields provided to update.' }, 400);
  }

  params.push(shopId);

  try {
    await env.DB.prepare(`UPDATE shops SET ${setClauses.join(', ')} WHERE shop_id = ?`)
      .bind(...params)
      .run();
  } catch (err) {
    const msg = String(err?.message || err);
    if (msg.includes('UNIQUE constraint failed')) {
      return json({ error: 'Another shop already uses this domain.' }, 409);
    }
    console.error('PATCH /api/admin/shops update failed:', err);
    return json({ error: 'Failed to update shop.' }, 500);
  }

  const updatedShop = await fetchSingleShop(env.DB, shopId);
  const response = { ok: true, shop: updatedShop };
  if (generatedAccessKey) {
    // Returned ONCE — only the SHA-256 hash is persisted in D1
    response.generated_access_key = generatedAccessKey;
  }
  return json(response);
}
