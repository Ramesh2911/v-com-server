const { ok, okPaginated, created, body, multipart, security, noSecurity } = require('../components');

const admin = (s) => ({ ...s, tags: ['Admin'], security: security() });
const vendor = (s) => ({ ...s, tags: ['Vendor'], security: security() });
const cust = (s) => ({ ...s, tags: ['Waste'], security: security() });

const idPath = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };

const STATUS_ENUM = ['REQUESTED', 'ASSIGNED', 'ESTIMATED', 'SCHEDULED', 'ADVANCE_SUBMITTED', 'ADVANCE_CONFIRMED', 'COMPLETED', 'CANCELLED'];

const paths = {
  // ===================== PUBLIC - WASTE =====================
  '/waste/categories': {
    get: {
      tags: ['Waste'],
      summary: 'List waste disposal categories (7)',
      description: 'Hospital & Bio-Medical, E-Waste, Construction, Hazardous, Textile, Organic, Other General.',
      security: noSecurity,
      responses: {
        200: ok(null, {
          success: true,
          message: 'Waste categories retrieved successfully',
          data: [
            { id: 1, code: 'HOSPITAL_BIO', name: 'Hospital & Bio-Medical Waste', subtitle: 'Needles, bandages, medicines and clinical waste', theme_color: '#DC2626' },
            { id: 7, code: 'GENERAL', name: 'Other General Waste', subtitle: 'Mixed household and commercial general waste', theme_color: '#0F766E' },
          ],
        }),
      },
    },
  },

  '/waste/prices': {
    get: {
      tags: ['Waste'],
      summary: 'Waste price card (materials with pickup & transportation charges)',
      security: noSecurity,
      responses: {
        200: ok(null, {
          success: true,
          message: 'Waste price card retrieved successfully',
          data: [
            { id: 1, category_id: 2, category_name: 'E-Waste', category_code: 'E_WASTE', material: 'Laptop / Computer', price: 120, pickup_charge: 100, transport_charge: 150 },
          ],
        }),
      },
    },
  },

  '/waste/requests': {
    post: cust({
      summary: 'Request waste collection (generates VW ticket)',
      description: 'Auth required. Status starts at REQUESTED; admin assigns a vendor.',
      requestBody: multipart({
        type: 'object',
        required: ['category_id', 'description', 'pickup_address', 'contact_phone'],
        properties: {
          category_id: { type: 'integer', example: 2 },
          description: { type: 'string', example: '5 old laptops and batteries to dispose' },
          quantity_note: { type: 'string', nullable: true, example: 'About 15 kg' },
          pickup_address: { type: 'string', example: 'Bejai Main Road, Mangalore' },
          contact_phone: { type: 'string', example: '9876543210' },
          latitude: { type: 'number', nullable: true },
          longitude: { type: 'number', nullable: true },
          special_instructions: { type: 'string', nullable: true },
          photo: { type: 'string', format: 'binary', description: 'Optional waste photo' },
        },
      }),
      responses: {
        201: created(null),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    }),
  },

  '/waste/my-requests': {
    get: cust({
      summary: 'My waste requests',
      parameters: [{ $ref: '#/components/parameters/page' }],
      responses: { 200: okPaginated(null) },
    }),
  },

  '/waste/requests/{id}/track': {
    get: cust({
      summary: 'Track waste request (estimate, advance, payment info)',
      description: 'Returns `payment.upi_id` + `payment.advance_percent` for advance payment screen.',
      parameters: [idPath],
      responses: { 200: ok(null, null, 'Waste request tracked successfully'), 404: { $ref: '#/components/responses/NotFound' } },
    }),
  },

  '/waste/requests/{id}/schedule': {
    post: cust({
      summary: 'Accept estimate & schedule pickup (ESTIMATED -> SCHEDULED)',
      parameters: [idPath],
      requestBody: body({ type: 'object', required: ['preferred_date'], properties: { preferred_date: { type: 'string', format: 'date', example: '2026-12-10' } } }),
      responses: { 200: ok(null, null, 'Pickup scheduled. Please complete the advance payment.'), 400: { $ref: '#/components/responses/ValidationError' } },
    }),
  },

  '/waste/requests/{id}/advance': {
    post: cust({
      summary: 'Submit advance payment proof (SCHEDULED -> ADVANCE_SUBMITTED)',
      description: 'Amount = ceil(estimate_total * waste_advance_percent / 100). Proof = payment screenshot (required).',
      parameters: [idPath],
      requestBody: multipart({
        type: 'object',
        required: ['utr', 'proof'],
        properties: {
          utr: { type: 'string', example: '415823791024' },
          proof: { type: 'string', format: 'binary', description: 'Payment screenshot (.jpg/.png)' },
        },
      }),
      responses: { 201: created(null), 400: { $ref: '#/components/responses/ValidationError' } },
    }),
  },

  '/waste/requests/{id}/comments': {
    get: cust({
      summary: 'Comment thread on waste request',
      parameters: [idPath],
      responses: { 200: ok(null, [{ id: 1, author_type: 'vendor', author_name: 'Ravi Traders', body: 'Site visit tomorrow 10 AM', created_at: '2026-12-09T10:00:00.000Z' }], 'Comments fetched successfully') },
    }),
    post: cust({
      summary: 'Add comment to waste request',
      parameters: [idPath],
      requestBody: body({ type: 'object', required: ['body'], properties: { body: { type: 'string' } } }),
      responses: { 201: created(null) },
    }),
  },

  '/waste/requests/{id}/cancel': {
    post: cust({
      summary: 'Cancel waste request (before advance payment)',
      parameters: [idPath],
      requestBody: body({ type: 'object', properties: { reason: { type: 'string' } } }),
      responses: { 200: ok(null, null, 'Waste request cancelled'), 409: { $ref: '#/components/responses/Conflict' } },
    }),
  },

  // ===================== ADMIN =====================
  '/admin/waste/requests': {
    get: admin({
      summary: 'List waste requests',
      parameters: [
        { name: 'status', in: 'query', schema: { type: 'string', enum: STATUS_ENUM } },
        { name: 'search', in: 'query', schema: { type: 'string' } },
        { $ref: '#/components/parameters/page' },
      ],
      responses: { 200: okPaginated(null) },
    }),
  },

  '/admin/waste/requests/{id}': {
    get: admin({
      summary: 'Waste request detail (estimate, advances, comments)',
      parameters: [idPath],
      responses: { 200: ok(null, null, 'Waste request fetched successfully'), 404: { $ref: '#/components/responses/NotFound' } },
    }),
  },

  '/admin/waste/requests/{id}/assign': {
    patch: admin({
      summary: 'Assign vendor to waste request (REQUESTED -> ASSIGNED)',
      description: 'Requires `waste.manage`. Notifies customer + vendor.',
      parameters: [idPath],
      requestBody: body({ type: 'object', required: ['vendor_id'], properties: { vendor_id: { type: 'integer', example: 3 } } }),
      responses: { 200: ok(null, null, 'Vendor assigned'), 400: { $ref: '#/components/responses/ValidationError' }, 404: { $ref: '#/components/responses/NotFound' } },
    }),
  },

  '/admin/waste/requests/{id}/status': {
    patch: admin({
      summary: 'Set terminal status (CANCELLED / COMPLETED)',
      description: 'Requires `waste.manage`. Other transitions use assign / advance-confirm / vendor complete endpoints.',
      parameters: [idPath],
      requestBody: body({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['CANCELLED', 'COMPLETED'] }, reason: { type: 'string' } } }),
      responses: { 200: ok(null, null, 'Status updated'), 400: { $ref: '#/components/responses/ValidationError' } },
    }),
  },

  '/admin/waste/requests/{id}/comments': {
    post: admin({
      summary: 'Admin comment on waste request',
      parameters: [idPath],
      requestBody: body({ type: 'object', required: ['body'], properties: { body: { type: 'string' } } }),
      responses: { 201: created(null) },
    }),
  },

  '/admin/waste/advances/{id}': {
    patch: admin({
      summary: 'Confirm / reject advance payment proof',
      description: 'Requires `waste.manage`. confirmed -> ADVANCE_CONFIRMED; rejected -> back to SCHEDULED (user resubmits).',
      parameters: [idPath],
      requestBody: body({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['confirmed', 'rejected'] } } }),
      responses: { 200: ok(null, null, 'Advance payment confirmed'), 400: { $ref: '#/components/responses/ValidationError' }, 404: { $ref: '#/components/responses/NotFound' } },
    }),
  },

  '/admin/waste/prices': {
    get: admin({
      summary: 'List waste price card rows',
      parameters: [{ name: 'category_id', in: 'query', schema: { type: 'integer' } }],
      responses: { 200: ok(null, [{ id: 1, category_id: 2, category_name: 'E-Waste', material: 'Laptop / Computer', price: 120, pickup_charge: 100, transport_charge: 150, is_active: true }], 'Waste prices retrieved successfully') },
    }),
    post: admin({
      summary: 'Create waste price row',
      description: 'Requires `waste.manage`.',
      requestBody: body({
        type: 'object',
        required: ['category_id', 'material', 'price'],
        properties: {
          category_id: { type: 'integer', example: 2 },
          material: { type: 'string', example: 'Laptop / Computer' },
          price: { type: 'number', example: 120 },
          pickup_charge: { type: 'number', example: 100 },
          transport_charge: { type: 'number', example: 150 },
          is_active: { type: 'integer' },
        },
      }),
      responses: { 201: created(null), 400: { $ref: '#/components/responses/ValidationError' } },
    }),
  },

  '/admin/waste/prices/{id}': {
    patch: admin({
      summary: 'Update waste price row',
      parameters: [idPath],
      requestBody: body({ type: 'object', properties: { category_id: { type: 'integer' }, material: { type: 'string' }, price: { type: 'number' }, pickup_charge: { type: 'number' }, transport_charge: { type: 'number' }, is_active: { type: 'integer' } } }),
      responses: { 200: ok(null, null, 'Waste price updated') },
    }),
    delete: admin({
      summary: 'Delete waste price row',
      parameters: [idPath],
      responses: { 200: ok(null, null, 'Waste price deleted') },
    }),
  },

  // ===================== VENDOR =====================
  '/vendor/waste/requests': {
    get: vendor({
      summary: 'Waste requests assigned to me',
      parameters: [
        { name: 'status', in: 'query', schema: { type: 'string', enum: STATUS_ENUM } },
        { name: 'search', in: 'query', schema: { type: 'string' } },
        { $ref: '#/components/parameters/page' },
      ],
      responses: { 200: okPaginated(null) },
    }),
  },

  '/vendor/waste/requests/{id}': {
    get: vendor({
      summary: 'Assigned waste request detail',
      parameters: [idPath],
      responses: { 200: ok(null, null, 'Waste request fetched successfully'), 404: { $ref: '#/components/responses/NotFound' } },
    }),
  },

  '/vendor/waste/requests/{id}/estimate': {
    post: vendor({
      summary: 'Submit / update estimation (ASSIGNED|ESTIMATED -> ESTIMATED)',
      description: 'total = material_price + pickup_charge + transport_charge. Notifies customer to accept.',
      parameters: [idPath],
      requestBody: body({
        type: 'object',
        required: ['material_price'],
        properties: {
          material_price: { type: 'number', example: 1200 },
          pickup_charge: { type: 'number', example: 200 },
          transport_charge: { type: 'number', example: 300 },
          note: { type: 'string', nullable: true, example: 'Includes manual loading' },
        },
      }),
      responses: { 201: created(null), 400: { $ref: '#/components/responses/ValidationError' } },
    }),
  },

  '/vendor/waste/requests/{id}/complete': {
    post: vendor({
      summary: 'Mark waste collected (ADVANCE_CONFIRMED -> COMPLETED)',
      parameters: [idPath],
      responses: { 200: ok(null, null, 'Waste request completed'), 400: { $ref: '#/components/responses/ValidationError' } },
    }),
  },

  '/vendor/waste/requests/{id}/comments': {
    get: vendor({
      summary: 'Comment thread',
      parameters: [idPath],
      responses: { 200: ok(null, [], 'Comments fetched successfully') },
    }),
    post: vendor({
      summary: 'Add comment (survey discussion)',
      parameters: [idPath],
      requestBody: body({ type: 'object', required: ['body'], properties: { body: { type: 'string' } } }),
      responses: { 201: created(null) },
    }),
  },

  '/vendor/waste/prices': {
    get: vendor({
      summary: 'Waste price card (estimate reference)',
      responses: { 200: ok(null, [], 'Waste price card retrieved successfully') },
    }),
  },
};

module.exports = paths;
