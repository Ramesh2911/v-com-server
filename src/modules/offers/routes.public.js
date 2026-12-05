const express = require('express');
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess } = require('../../utils/response');
const { toPublicUrl } = require('../../middlewares/upload');
const { optionalAuth } = require('../../middlewares/auth');
const { parseOfferDate, parseImages } = require('../submissions/serialize');

const offers = express.Router();
const coupons = express.Router();

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* stored valid_till ('2026-12-31' | '31 Dec 2026' | '31/12/2026') → doc display + end-of-day UTC ISO */
const fmtOfferDate = (raw) => {
  const p = parseOfferDate(raw);
  if (!p) return { display: raw || null, iso: null };
  const display = `${String(p.d).padStart(2, '0')} ${MONTHS[p.mo - 1]} ${p.y}`;
  const iso = new Date(Date.UTC(p.y, p.mo - 1, p.d, 23, 59, 59)).toISOString();
  return { display, iso };
};

/* effective city: city column, fallback location (legacy rows) */
const CITY_EXPR = "COALESCE(NULLIF(v.city, ''), v.location)";

/* approved + not expired (valid_till >= CURRENT_DATE) */
const ACTIVE_WHERE = `v.request_status = 'APPROVED'
  AND COALESCE(DATE(v.valid_till), STR_TO_DATE(v.valid_till, '%d %b %Y'), STR_TO_DATE(v.valid_till, '%d/%m/%Y')) >= CURDATE()`;

const parseOfferPk = (raw) => {
  const s = String(raw || '').trim().replace(/^off-/, '');
  if (!/^\d+$/.test(s)) return null;
  const id = Number(s);
  return id >= 1 ? id : null;
};

const loadActiveOffer = async (id) => {
  const [rows] = await pool.query(
    `SELECT v.*, oc.subtitle AS category_subtitle
       FROM vendor_offers v
       LEFT JOIN offer_categories oc ON oc.id = v.category_id
      WHERE v.id = ? AND ${ACTIVE_WHERE}`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Offer not found');
  return rows[0];
};

const offerListItem = (r, items) => {
  const dt = fmtOfferDate(r.valid_till);
  return {
    id: `off-${r.id}`,
    store_name: r.store_name,
    store_category: r.category_subtitle || null,
    category_id: r.category_id || null,
    discount_title: r.discount_title,
    discount_subtitle: r.discount_subtitle,
    city: r.city || r.location || null,
    valid_till: dt.display,
    valid_till_iso: dt.iso,
    coupon_code: r.coupon_code,
    terms: parseTerms(r.terms),
    image_url: toPublicUrl(r.image_url),
    images: parseImages(r),
    gradient_start: r.gradient_start || null,
    gradient_end: r.gradient_end || null,
    is_verified: Boolean(Number(r.is_verified)),
    vendor_url: r.vendor_url || null,
    address: r.address || null,
    phone: r.phone || null,
    status: 'APPROVED',
    items: items === undefined ? undefined : items,
  };
};

const parseTerms = (v) => {
  if (v === null || v === undefined || v === '') return [];
  if (Array.isArray(v)) return v;
  try {
    const p = JSON.parse(v);
    return Array.isArray(p) ? p : [];
  } catch (e) {
    return [];
  }
};

const parseItems = (v) => {
  if (v === null || v === undefined || v === '') return [];
  if (Array.isArray(v)) return v;
  try {
    const p = JSON.parse(v);
    return Array.isArray(p) ? p : [];
  } catch (e) {
    return [];
  }
};

/* vendor item → customer item (doc keys, scoped item-N id) */
const mapItem = (it, i) => ({
  id: `item-${i + 1}`,
  name: it.name || null,
  item_category: it.item_category || null,
  offer_price: it.offer_price !== undefined && it.offer_price !== null ? String(it.offer_price) : (it.price !== undefined && it.price !== null ? String(it.price) : null),
  original_price: it.original_price !== undefined && it.original_price !== null ? String(it.original_price) : null,
  image_url: it.image_url ? toPublicUrl(it.image_url) : null,
});

// ============================== 1. GET /offers/categories ==============================
offers.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT oc.id, oc.name, oc.subtitle, oc.image, oc.color, oc.bg_color,
              (SELECT COUNT(*) FROM vendor_offers v
                WHERE v.category_id = oc.id AND ${ACTIVE_WHERE}) AS active_offers_count
         FROM offer_categories oc
        ORDER BY oc.sort_order, oc.id`
    );
    sendSuccess(
      res,
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        subtitle: r.subtitle,
        image: toPublicUrl(r.image),
        color: r.color,
        bg_color: r.bg_color,
        active_offers_count: Number(r.active_offers_count),
      })),
      'Offer categories retrieved successfully'
    );
  })
);

// ============================== 2. GET /offers/cities ==============================
offers.get(
  '/cities',
  asyncHandler(async (req, res) => {
    const where = [ACTIVE_WHERE, `${CITY_EXPR} IS NOT NULL`, `${CITY_EXPR} != ''`];
    const params = [];
    const q = String(req.query.query || '').trim();
    if (q) {
      where.push(`${CITY_EXPR} LIKE ?`);
      params.push(`%${q}%`);
    }
    const [rows] = await pool.query(
      `SELECT DISTINCT ${CITY_EXPR} AS city
         FROM vendor_offers v
        WHERE ${where.join(' AND ')}
        ORDER BY city`,
      params
    );
    sendSuccess(res, rows.map((r) => r.city), 'Offer cities retrieved successfully');
  })
);

// ============================== 3. GET /offers ==============================
offers.get(
  '/',
  asyncHandler(async (req, res) => {
    const where = [ACTIVE_WHERE];
    const params = [];

    const city = String(req.query.city || '').trim();
    if (city) {
      where.push(`${CITY_EXPR} = ?`);
      params.push(city);
    }
    const categoryId = String(req.query.category_id || '').trim();
    if (categoryId && categoryId !== 'all') {
      where.push('v.category_id = ?');
      params.push(categoryId);
    }
    const search = String(req.query.search || '').trim();
    if (search) {
      where.push('(v.store_name LIKE ? OR v.discount_title LIKE ? OR v.coupon_code LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM vendor_offers v WHERE ${where.join(' AND ')}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT v.*, oc.subtitle AS category_subtitle
         FROM vendor_offers v
         LEFT JOIN offer_categories oc ON oc.id = v.category_id
        WHERE ${where.join(' AND ')}
        ORDER BY v.id DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const items = rows.map((r) => {
      const mapped = offerListItem(r);
      mapped.items = parseItems(r.items).map(mapItem);
      return mapped;
    });

    res.status(200).json({
      success: true,
      message: 'Offers retrieved successfully',
      data: {
        items,
        pagination: {
          current_page: page,
          total_pages: Math.max(1, Math.ceil(total / limit)),
          total_items: total,
          per_page: limit,
        },
      },
    });
  })
);

// ============================== 4. GET /offers/:id ==============================
offers.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseOfferPk(req.params.id);
    if (!id) throw ApiError.notFound('Offer not found');
    const r = await loadActiveOffer(id);
    const detail = offerListItem(r);
    delete detail.items;
    detail.description = r.description || null;
    sendSuccess(res, detail, 'Offer details retrieved successfully');
  })
);

// ============================== 5. GET /offers/:id/items ==============================
offers.get(
  '/:id/items',
  asyncHandler(async (req, res) => {
    const id = parseOfferPk(req.params.id);
    if (!id) throw ApiError.notFound('Offer not found');
    const r = await loadActiveOffer(id);

    const [deptRows] = await pool.query(
      'SELECT name FROM offer_departments WHERE is_active = 1 ORDER BY sort_order, id'
    );
    const departments = ['All', ...deptRows.map((d) => d.name)];

    const all = parseItems(r.items).map(mapItem);
    const department = String(req.query.department || 'All').trim() || 'All';
    const data =
      department.toLowerCase() === 'all'
        ? all
        : all.filter((it) => String(it.item_category || '').toLowerCase() === department.toLowerCase());

    res.status(200).json({
      success: true,
      message: 'Vendor offer items retrieved successfully',
      departments,
      data,
    });
  })
);

// ============================== 6. POST /offers/:id/claim ==============================
offers.post(
  '/:id/claim',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const id = parseOfferPk(req.params.id);
    if (!id) throw ApiError.notFound('Offer not found');
    const r = await loadActiveOffer(id);

    const action = String((req.body && req.body.action) || '').trim();
    if (!['coupon_copy', 'shop_now', 'vendor_redirect'].includes(action)) {
      throw ApiError.badRequest('action must be coupon_copy, shop_now or vendor_redirect');
    }
    const bodyCoupon = req.body && req.body.coupon_code !== undefined && req.body.coupon_code !== null
      ? String(req.body.coupon_code).trim().slice(0, 60)
      : '';
    const couponCode = bodyCoupon || r.coupon_code || null;

    await pool.query(
      'INSERT INTO offer_claims (offer_id, user_id, action, coupon_code) VALUES (?,?,?,?)',
      [id, req.user ? req.user.id : null, action, couponCode]
    );

    sendSuccess(
      res,
      {
        offer_id: `off-${r.id}`,
        coupon_code: couponCode,
        vendor_url: r.vendor_url || null,
        activated_at: new Date().toISOString(),
      },
      'Offer coupon activated successfully'
    );
  })
);

// ============================== POST /coupons/validate (unchanged) ==============================
coupons.post(
  '/validate',
  asyncHandler(async (req, res) => {
    const code = String(req.body.code || '').trim().toUpperCase();
    if (!code) throw ApiError.badRequest('code is required');

    const [rows] = await pool.query('SELECT * FROM coupons WHERE code = ?', [code]);
    if (!rows.length) throw ApiError.notFound('Coupon not found');
    const c = rows[0];

    if (!c.status) throw ApiError.notFound('Coupon is not active');
    if (c.starts_at && new Date(c.starts_at) > new Date()) throw ApiError.notFound('Coupon is not active yet');
    if (c.ends_at && new Date(c.ends_at) < new Date()) throw ApiError.notFound('Coupon has expired');
    if (c.usage_limit !== null && c.used_count >= c.usage_limit) {
      throw ApiError.notFound('Coupon usage limit reached');
    }

    let amount = null;
    if (req.body.amount !== undefined && req.body.amount !== null && req.body.amount !== '') {
      amount = Number(req.body.amount);
      if (Number.isNaN(amount) || amount < 0) throw ApiError.badRequest('amount must be a non-negative number');
      if (c.min_amount !== null && amount < Number(c.min_amount)) {
        throw ApiError.badRequest(`A minimum amount of ${c.min_amount} is required for this coupon`);
      }
    }

    let computedDiscount = null;
    if (amount !== null) {
      if (c.discount_type === 'percent') {
        computedDiscount = (amount * Number(c.discount_value)) / 100;
        if (c.max_discount !== null) computedDiscount = Math.min(computedDiscount, Number(c.max_discount));
      } else {
        computedDiscount = Math.min(Number(c.discount_value), amount);
      }
      computedDiscount = Math.round(computedDiscount * 100) / 100;
    }

    sendSuccess(res, {
      code: c.code,
      title: c.title,
      discount_type: c.discount_type,
      discount_value: Number(c.discount_value),
      max_discount: c.max_discount === null ? null : Number(c.max_discount),
      min_amount: c.min_amount === null ? null : Number(c.min_amount),
      applies_to: c.applies_to,
      category_id: c.category_id,
      computed_discount: computedDiscount,
    });
  })
);

module.exports = { offers, coupons };
