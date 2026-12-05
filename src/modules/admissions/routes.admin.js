const express = require('express');
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess } = require('../../utils/response');
const { authMiddleware } = require('../../middlewares/auth');
const { requireAnyPermission } = require('../../middlewares/rbac');
const { writeAudit } = require('../../utils/audit');

const router = express.Router();

const requireCud = [authMiddleware, requireAnyPermission('hr.manage', 'modules.all')];

const cleanStr = (v) => String(v === undefined || v === null ? '' : v).trim();

const slugify = (s) =>
  String(s)
    .toLowerCase()
    .trim()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/* ================= GET /admin/admissions/categories =================
   Public per doc (auth optional) — customer/vendor apps load filter pills from here. */
router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT ac.id, ac.name, ac.slug, ac.sort_order, ac.is_active,
              (SELECT COUNT(*) FROM vendor_admissions v
                WHERE v.request_status = 'APPROVED'
                  AND LOWER(v.stream_category) IN (LOWER(ac.name), LOWER(ac.slug))) AS institutes_count
         FROM admission_categories ac
        ORDER BY ac.sort_order, ac.id`
    );
    sendSuccess(
      res,
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        sort_order: Number(r.sort_order),
        is_active: Boolean(Number(r.is_active)),
        institutes_count: Number(r.institutes_count),
      })),
      'Admission categories retrieved from admin panel'
    );
  })
);

/* ================= POST /admin/admissions/categories ================= */
router.post(
  '/categories',
  ...requireCud,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const name = cleanStr(b.name);
    if (!name) throw ApiError.badRequest('name is required');
    if (name.length > 100) throw ApiError.badRequest('name must be 100 characters or fewer');
    const slug = slugify(name);
    if (!slug) throw ApiError.badRequest('name must contain letters or numbers');
    const [[dup]] = await pool.query('SELECT id FROM admission_categories WHERE slug = ?', [slug]);
    if (dup) throw ApiError.conflict('Category already exists');
    const sortOrder = b.sort_order === undefined || b.sort_order === '' ? 0 : Number(b.sort_order);
    if (!Number.isInteger(sortOrder)) throw ApiError.badRequest('sort_order must be an integer');
    const isActive = b.is_active === undefined || b.is_active === '' ? 1 : Number(b.is_active) ? 1 : 0;
    const id = `cat-${slug}`;
    await pool.query(
      'INSERT INTO admission_categories (id, name, slug, sort_order, is_active) VALUES (?,?,?,?,?)',
      [id, name, slug, sortOrder, isActive]
    );
    await writeAudit({ actor: req.user, action: 'admission_category.create', entity: 'admission_categories', entityId: id, req });
    sendSuccess(res, { id }, 'Admission category created', 201);
  })
);

/* ================= PATCH /admin/admissions/categories/:id ================= */
router.patch(
  '/categories/:id',
  ...requireCud,
  asyncHandler(async (req, res) => {
    const id = cleanStr(req.params.id);
    const [rows] = await pool.query('SELECT * FROM admission_categories WHERE id = ?', [id]);
    if (!rows.length) throw ApiError.notFound('Category not found');
    const b = req.body || {};
    const sets = [];
    const vals = [];
    if ('name' in b) {
      const name = cleanStr(b.name);
      if (!name) throw ApiError.badRequest('name is required');
      if (name.length > 100) throw ApiError.badRequest('name must be 100 characters or fewer');
      const slug = slugify(name);
      if (!slug) throw ApiError.badRequest('name must contain letters or numbers');
      const [[dup]] = await pool.query('SELECT id FROM admission_categories WHERE slug = ? AND id != ?', [slug, id]);
      if (dup) throw ApiError.conflict('Category already exists');
      sets.push('name = ?', 'slug = ?');
      vals.push(name, slug);
    }
    if ('sort_order' in b && b.sort_order !== '' && b.sort_order !== null) {
      const sortOrder = Number(b.sort_order);
      if (!Number.isInteger(sortOrder)) throw ApiError.badRequest('sort_order must be an integer');
      sets.push('sort_order = ?');
      vals.push(sortOrder);
    }
    if ('is_active' in b && b.is_active !== '' && b.is_active !== null) {
      sets.push('is_active = ?');
      vals.push(Number(b.is_active) ? 1 : 0);
    }
    if (sets.length) {
      await pool.query(`UPDATE admission_categories SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    }
    await writeAudit({ actor: req.user, action: 'admission_category.update', entity: 'admission_categories', entityId: id, req });
    sendSuccess(res, null, 'Admission category updated');
  })
);

/* ================= DELETE /admin/admissions/categories/:id ================= */
router.delete(
  '/categories/:id',
  ...requireCud,
  asyncHandler(async (req, res) => {
    const id = cleanStr(req.params.id);
    const [rows] = await pool.query('SELECT id FROM admission_categories WHERE id = ?', [id]);
    if (!rows.length) throw ApiError.notFound('Category not found');
    await pool.query('DELETE FROM admission_categories WHERE id = ?', [id]);
    await writeAudit({ actor: req.user, action: 'admission_category.delete', entity: 'admission_categories', entityId: id, req });
    sendSuccess(res, null, 'Admission category deleted');
  })
);

/* ================= INSTITUTE TYPES ================= */

router.get(
  '/institute-types',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      'SELECT id, name, sort_order, is_active FROM admission_institute_types ORDER BY sort_order, id'
    );
    sendSuccess(
      res,
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        sort_order: Number(r.sort_order),
        is_active: Boolean(Number(r.is_active)),
      })),
      'Institute types retrieved successfully'
    );
  })
);

router.post(
  '/institute-types',
  ...requireCud,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const name = cleanStr(b.name);
    if (!name) throw ApiError.badRequest('name is required');
    if (name.length > 80) throw ApiError.badRequest('name must be 80 characters or fewer');
    const [[dup]] = await pool.query('SELECT id FROM admission_institute_types WHERE name = ?', [name]);
    if (dup) throw ApiError.conflict('Institute type already exists');
    const sortOrder = b.sort_order === undefined || b.sort_order === '' ? 0 : Number(b.sort_order);
    if (!Number.isInteger(sortOrder)) throw ApiError.badRequest('sort_order must be an integer');
    const isActive = b.is_active === undefined || b.is_active === '' ? 1 : Number(b.is_active) ? 1 : 0;
    const [result] = await pool.query(
      'INSERT INTO admission_institute_types (name, sort_order, is_active) VALUES (?,?,?)',
      [name, sortOrder, isActive]
    );
    await writeAudit({ actor: req.user, action: 'admission_institute_type.create', entity: 'admission_institute_types', entityId: result.insertId, req });
    sendSuccess(res, { id: result.insertId }, 'Institute type created', 201);
  })
);

router.patch(
  '/institute-types/:id',
  ...requireCud,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw ApiError.badRequest('Valid id required');
    const [rows] = await pool.query('SELECT id FROM admission_institute_types WHERE id = ?', [id]);
    if (!rows.length) throw ApiError.notFound('Institute type not found');
    const b = req.body || {};
    const sets = [];
    const vals = [];
    if ('name' in b) {
      const name = cleanStr(b.name);
      if (!name) throw ApiError.badRequest('name is required');
      if (name.length > 80) throw ApiError.badRequest('name must be 80 characters or fewer');
      const [[dup]] = await pool.query('SELECT id FROM admission_institute_types WHERE name = ? AND id != ?', [name, id]);
      if (dup) throw ApiError.conflict('Institute type already exists');
      sets.push('name = ?');
      vals.push(name);
    }
    if ('sort_order' in b && b.sort_order !== '' && b.sort_order !== null) {
      const sortOrder = Number(b.sort_order);
      if (!Number.isInteger(sortOrder)) throw ApiError.badRequest('sort_order must be an integer');
      sets.push('sort_order = ?');
      vals.push(sortOrder);
    }
    if ('is_active' in b && b.is_active !== '' && b.is_active !== null) {
      sets.push('is_active = ?');
      vals.push(Number(b.is_active) ? 1 : 0);
    }
    if (sets.length) {
      await pool.query(`UPDATE admission_institute_types SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    }
    await writeAudit({ actor: req.user, action: 'admission_institute_type.update', entity: 'admission_institute_types', entityId: id, req });
    sendSuccess(res, null, 'Institute type updated');
  })
);

router.delete(
  '/institute-types/:id',
  ...requireCud,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw ApiError.badRequest('Valid id required');
    const [rows] = await pool.query('SELECT id FROM admission_institute_types WHERE id = ?', [id]);
    if (!rows.length) throw ApiError.notFound('Institute type not found');
    await pool.query('DELETE FROM admission_institute_types WHERE id = ?', [id]);
    await writeAudit({ actor: req.user, action: 'admission_institute_type.delete', entity: 'admission_institute_types', entityId: id, req });
    sendSuccess(res, null, 'Institute type deleted');
  })
);

module.exports = router;
