/**
 * GET /api/stock
 * Public read-only endpoint returning one pharmacy's disclosure profile and stock list.
 * Strict tenant isolation: resolved strictly from request hostname (no ?shop_id= override).
 * Never exposes access_key_hash or supplier_kyc.
 */

import { json, normalizeDomain } from './_utils.js';

const PUBLIC_SHOP_COLUMNS = `
  shop_id,
  domain,
  shop_name,
  shop_name_hi,
  tagline,
  tagline_hi,
  licence_holder,
  licence_no_20,
  licence_no_21,
  licence_valid_upto,
  district,
  state,
  address,
  address_hi,
  phone,
  whatsapp,
  maps_url,
  pharmacist_name,
  pharmacist_name_hi,
  pharmacist_qualification,
  pharmacist_qualification_hi,
  pharmacist_reg_no,
  pharmacist_reg_valid,
  pharmacist_photo,
  update_frequency,
  drug_inspector_office,
  last_updated,
  last_updated_display,
  is_active,
  mode,
  sample_banner
`;

export async function onRequestGet({ request, env }) {
  if (!env?.DB) {
    return json({ error: 'Database binding is not configured.' }, 500);
  }

  const domain = normalizeDomain(new URL(request.url).hostname);
  if (!domain) {
    return json({ error: 'Invalid request hostname.' }, 400);
  }

  let shop;
  try {
    shop = await env.DB.prepare(
      `SELECT ${PUBLIC_SHOP_COLUMNS} FROM shops WHERE domain = ? LIMIT 1`
    )
      .bind(domain)
      .first();
  } catch (err) {
    console.error('GET /api/stock shop query failed:', err);
    return json({ error: 'Failed to load store data.' }, 500);
  }

  if (!shop) {
    return json({ error: 'Store not found for this domain.' }, 404);
  }

  // Return a clean paused notice instead of stale stock when a shop is inactive
  if (!shop.is_active) {
    return json({
      shop: {
        shop_id: shop.shop_id,
        domain: shop.domain,
        shop_name: shop.shop_name,
        phone: shop.phone,
        district: shop.district,
        is_active: 0,
        paused: true,
      },
      medicines: [],
    });
  }

  // Omit wholesale purchase price (ptr) in retail mode
  const isHospitalMode = shop.mode === 'hospital';
  const medColumns = isHospitalMode
    ? 'id, medicine_name, salt, pack, schedule, status, manufacturer, ptr, ptc'
    : 'id, medicine_name, salt, pack, schedule, status, manufacturer, ptc';

  let result;
  try {
    result = await env.DB.prepare(
      `SELECT ${medColumns} FROM medicines WHERE shop_id = ? ORDER BY medicine_name COLLATE NOCASE ASC`
    )
      .bind(shop.shop_id)
      .all();
  } catch (err) {
    console.error('GET /api/stock medicines query failed:', err);
    return json({ error: 'Failed to load medicine stock.' }, 500);
  }

  const publicShop = {
    ...shop,
    is_active: Number(shop.is_active) === 1 ? 1 : 0,
    sample_banner: Boolean(shop.sample_banner),
  };

  return json({
    shop: publicShop,
    medicines: result?.results || [],
  });
}
