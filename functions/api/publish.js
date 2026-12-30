/**
 * POST /api/publish
 * Protected stock publish endpoint supporting:
 *   1. Super Admin (Authorization: Bearer <SUPER_ADMIN_KEY>) — bypasses daily cap & cooldown
 *   2. Self-serve shopkeeper (domain-bound + access_key SHA-256 hash) — enforces cap & cooldown
 *
 * Computes a true row-level diff against D1 and executes batched writes (100 stmts/chunk).
 */

import {
  COOLDOWN_MS,
  MAX_BODY_BYTES,
  MAX_IMPORT_ROWS,
  getIstNow,
  isSuperAdmin,
  json,
  normalizeDomain,
  readJsonBodyWithLimit,
  sanitizeMedicineRow,
  sha256Hex,
  timingSafeEqualStr,
} from './_utils.js';

const BATCH_CHUNK_SIZE = 100;

const SHOP_AUTH_COLUMNS = `
  shop_id,
  domain,
  shop_name,
  can_self_edit,
  is_active,
  access_key_hash,
  max_bulk_per_day,
  today_publish_date,
  today_publish_count,
  last_publish_ts
`;

function rowsDiffer(existing, incoming) {
  return (
    existing.medicine_name !== incoming.medicine_name ||
    (existing.salt || '—') !== incoming.salt ||
    (existing.pack || '') !== incoming.pack ||
    (existing.schedule || 'OTC') !== incoming.schedule ||
    (existing.status || 'In Stock') !== incoming.status ||
    (existing.manufacturer || '') !== incoming.manufacturer ||
    Number(existing.ptr || 0) !== Number(incoming.ptr || 0) ||
    Number(existing.ptc || 0) !== Number(incoming.ptc || 0)
  );
}

export async function onRequestPost({ request, env }) {
  if (!env?.DB) {
    return json({ error: 'Database binding is not configured.' }, 500);
  }

  const parsed = await readJsonBodyWithLimit(request, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return parsed.response;
  }
  const body = parsed.body;

  const superAdmin = await isSuperAdmin(request, env);
  const requestDomain = normalizeDomain(new URL(request.url).hostname);
  const requestedShopId = typeof body.shop_id === 'string' ? body.shop_id.trim() : '';

  let shop;
  try {
    if (superAdmin) {
      if (requestedShopId) {
        shop = await env.DB.prepare(
          `SELECT ${SHOP_AUTH_COLUMNS} FROM shops WHERE shop_id = ? LIMIT 1`
        )
          .bind(requestedShopId)
          .first();
      } else if (requestDomain) {
        shop = await env.DB.prepare(
          `SELECT ${SHOP_AUTH_COLUMNS} FROM shops WHERE domain = ? LIMIT 1`
        )
          .bind(requestDomain)
          .first();
      } else {
        return json({ error: 'shop_id is required.' }, 400);
      }
    } else {
      if (!requestDomain) {
        return json({ error: 'Invalid request hostname.' }, 400);
      }
      shop = await env.DB.prepare(
        `SELECT ${SHOP_AUTH_COLUMNS} FROM shops WHERE domain = ? LIMIT 1`
      )
        .bind(requestDomain)
        .first();
    }
  } catch (err) {
    console.error('POST /api/publish shop lookup failed:', err);
    return json({ error: 'Failed to look up shop.' }, 500);
  }

  if (!shop) {
    return json({ error: 'Store not found.' }, 404);
  }

  const ist = getIstNow();
  const nowMs = Date.now();

  if (!superAdmin) {
    // Reject cross-tenant shop_id mismatch
    if (requestedShopId && requestedShopId !== shop.shop_id) {
      return json({ error: 'Forbidden: shop_id does not match this domain.' }, 403);
    }

    if (!shop.is_active) {
      return json({ error: 'Store disclosure page is currently paused. Contact support to reactivate.' }, 403);
    }

    if (!shop.can_self_edit || !shop.access_key_hash) {
      return json({ error: 'Managed plan — send your CSV on WhatsApp for updates.' }, 403);
    }

    const providedKey =
      typeof body.access_key === 'string' && body.access_key.trim()
        ? body.access_key.trim()
        : (request.headers.get('X-Access-Key') || '').trim();

    if (!providedKey) {
      return json({ error: 'Access key is required.' }, 401);
    }

    const providedHash = await sha256Hex(providedKey);
    const storedHash = String(shop.access_key_hash).toLowerCase();
    if (!timingSafeEqualStr(providedHash, storedHash)) {
      return json({ error: 'Invalid access key.' }, 401);
    }

    // Enforce 15-minute cooldown between self-serve publishes
    const lastTs = Number(shop.last_publish_ts || 0);
    if (lastTs > 0 && nowMs - lastTs < COOLDOWN_MS) {
      const waitSec = Math.ceil((COOLDOWN_MS - (nowMs - lastTs)) / 1000);
      const waitMin = Math.ceil(waitSec / 60);
      return json(
        { error: `Please wait ${waitMin} minute(s) before publishing again.` },
        429,
        { 'Retry-After': String(waitSec) }
      );
    }

    // Enforce daily soft cap (default 2 publishes per IST day)
    const dailyCap = Number(shop.max_bulk_per_day) > 0 ? Number(shop.max_bulk_per_day) : 2;
    const todayCount = shop.today_publish_date === ist.dateKey ? Number(shop.today_publish_count || 0) : 0;
    if (todayCount >= dailyCap) {
      return json(
        {
          error: `Daily limit reached (${dailyCap} bulk updates/day). Try again tomorrow or send your CSV on WhatsApp.`,
        },
        429
      );
    }
  }

  // Validate upload mode
  const rawMode = body.upload_mode ?? body.uploadMode ?? 'replace';
  const uploadMode = typeof rawMode === 'string' ? rawMode.trim().toLowerCase() : '';
  if (uploadMode !== 'replace' && uploadMode !== 'merge') {
    return json({ error: 'upload_mode must be "replace" or "merge".' }, 400);
  }

  // Validate rows array & limit
  if (!Array.isArray(body.rows)) {
    return json({ error: 'rows must be an array of medicine objects.' }, 400);
  }
  if (body.rows.length > MAX_IMPORT_ROWS) {
    return json(
      { error: `Maximum ${MAX_IMPORT_ROWS} rows allowed per upload (received ${body.rows.length}).` },
      400
    );
  }

  // Strictly sanitize every row via allowlist and collapse case-insensitive duplicates
  const incomingMap = new Map();
  let skippedInvalid = 0;
  let duplicatesCollapsed = 0;

  for (const rawRow of body.rows) {
    const clean = sanitizeMedicineRow(rawRow);
    if (!clean) {
      skippedInvalid++;
      continue;
    }
    const key = clean.medicine_name.toLowerCase();
    if (incomingMap.has(key)) {
      duplicatesCollapsed++;
    }
    incomingMap.set(key, clean);
  }

  if (uploadMode === 'replace' && incomingMap.size === 0 && !body.confirm_clear) {
    return json(
      { error: 'Refusing to clear all stock with an empty replace payload unless confirm_clear is true.' },
      400
    );
  }

  // Fetch existing stock rows strictly scoped to this shop_id (uses idx_medicines_shop_id)
  let existingResult;
  try {
    existingResult = await env.DB.prepare(
      `SELECT id, medicine_name, salt, pack, schedule, status, manufacturer, ptr, ptc
       FROM medicines
       WHERE shop_id = ?`
    )
      .bind(shop.shop_id)
      .all();
  } catch (err) {
    console.error('POST /api/publish load existing failed:', err);
    return json({ error: 'Failed to read current stock.' }, 500);
  }

  const existingRows = existingResult?.results || [];
  const existingMap = new Map();
  for (const row of existingRows) {
    existingMap.set(String(row.medicine_name || '').toLowerCase(), row);
  }

  // Compute true diff
  const toInsert = [];
  const toUpdate = [];
  let unchanged = 0;

  for (const [key, incoming] of incomingMap.entries()) {
    const existing = existingMap.get(key);
    if (!existing) {
      toInsert.push(incoming);
    } else if (rowsDiffer(existing, incoming)) {
      toUpdate.push({ id: existing.id, ...incoming });
    } else {
      unchanged++;
    }
  }

  const toDeleteIds = [];
  if (uploadMode === 'replace') {
    for (const [key, existing] of existingMap.entries()) {
      if (!incomingMap.has(key)) {
        toDeleteIds.push(existing.id);
      }
    }
  }

  // Build parameterized statements (DELETE -> UPDATE -> INSERT -> metadata/log)
  const statements = [];

  for (const id of toDeleteIds) {
    statements.push(
      env.DB.prepare('DELETE FROM medicines WHERE id = ? AND shop_id = ?').bind(id, shop.shop_id)
    );
  }

  for (const item of toUpdate) {
    statements.push(
      env.DB.prepare(
        `UPDATE medicines
         SET medicine_name = ?, salt = ?, pack = ?, schedule = ?, status = ?, manufacturer = ?, ptr = ?, ptc = ?
         WHERE id = ? AND shop_id = ?`
      ).bind(
        item.medicine_name,
        item.salt,
        item.pack,
        item.schedule,
        item.status,
        item.manufacturer,
        item.ptr,
        item.ptc,
        item.id,
        shop.shop_id
      )
    );
  }

  for (const item of toInsert) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO medicines (shop_id, medicine_name, salt, pack, schedule, status, manufacturer, ptr, ptc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        shop.shop_id,
        item.medicine_name,
        item.salt,
        item.pack,
        item.schedule,
        item.status,
        item.manufacturer,
        item.ptr,
        item.ptc
      )
    );
  }

  // Update shop IST timestamp and publish counters (increment counter on self-serve writes)
  const nextPublishCount = superAdmin
    ? (shop.today_publish_date === ist.dateKey ? Number(shop.today_publish_count || 0) : 0)
    : (shop.today_publish_date === ist.dateKey ? Number(shop.today_publish_count || 0) + 1 : 1);
  const nextPublishTs = superAdmin ? Number(shop.last_publish_ts || 0) : nowMs;
  const nextPublishDate = superAdmin
    ? (shop.today_publish_date || null)
    : ist.dateKey;

  statements.push(
    env.DB.prepare(
      `UPDATE shops
       SET last_updated = ?, last_updated_display = ?, today_publish_date = ?, today_publish_count = ?, last_publish_ts = ?
       WHERE shop_id = ?`
    ).bind(
      ist.iso,
      ist.display,
      nextPublishDate,
      nextPublishCount,
      nextPublishTs,
      shop.shop_id
    )
  );

  statements.push(
    env.DB.prepare(
      `INSERT INTO publish_logs (shop_id, actor, upload_mode, added_count, updated_count, removed_count, unchanged_count, created_at_ist)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      shop.shop_id,
      superAdmin ? 'super_admin' : 'shop_self_edit',
      uploadMode,
      toInsert.length,
      toUpdate.length,
      toDeleteIds.length,
      unchanged,
      ist.display
    )
  );

  // Execute batched D1 writes in chunks of 100 statements
  try {
    for (let i = 0; i < statements.length; i += BATCH_CHUNK_SIZE) {
      const chunk = statements.slice(i, i + BATCH_CHUNK_SIZE);
      await env.DB.batch(chunk);
    }
  } catch (err) {
    console.error('POST /api/publish batch write failed:', err);
    return json({ error: 'Failed to save stock updates.' }, 500);
  }

  return json({
    ok: true,
    shop_id: shop.shop_id,
    upload_mode: uploadMode,
    diff: {
      added: toInsert.length,
      updated: toUpdate.length,
      removed: toDeleteIds.length,
      unchanged,
    },
    skipped_invalid: skippedInvalid,
    duplicates_collapsed: duplicatesCollapsed,
    last_updated: ist.iso,
    last_updated_display: ist.display,
  });
}
