const { ok, okPaginated, created, body, security, noSecurity } = require('../components');

const paths = {
  // ===================== PUBLIC CONSULT A DOCTOR =====================
  '/consult/config': {
    get: {
      tags: ['ConsultDoctor'],
      summary: 'Consult-a-Doctor config (fee, service window, open state, disclaimers)',
      description:
        'Dynamic settings-driven config. `fee` = base + GST (default 400 + 18% = 472). `window` = IST service hours (default 20:00-23:00, Sunday full day 08:00-23:00). `is_open_now` computed against IST wall-clock.',
      security: noSecurity,
      responses: {
        200: ok(null, {
          success: true,
          message: 'Consult config fetched',
          data: {
            fee: { base: 400, gst_percent: 18, gst: 72, total: 472 },
            window: { start: '20:00', end: '23:00', sunday_mode: 'full', sunday_start: '08:00', sunday_end: '23:00' },
            disclaimer: 'This service is a doctor-contact facilitation service, not an emergency response...',
            closed_message: 'Please contact nearby hospitals or doctors for your emergency. This service is available only after 8 PM.',
            is_open_now: true,
            current_time: '21:05:33',
            current_weekday: 1,
          },
        }),
      },
    },
  },

  '/consult/doctors': {
    get: {
      tags: ['ConsultDoctor'],
      summary: 'List verified doctors (search + specialisation + location + online filters)',
      description:
        'Active doctors ordered online-first then rating. Phone hidden in list (masked in detail, full only when unlocked). Returns `specialisations` facet list. Auth optional — logged-in users get `call_unlocked` per doctor.',
      security: noSecurity,
      parameters: [
        { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Name / specialisation / hospital search' },
        { name: 'specialisation', in: 'query', schema: { type: 'string' }, example: 'Cardiologist' },
        { name: 'location', in: 'query', schema: { type: 'string' }, example: 'Bengaluru' },
        { name: 'online_only', in: 'query', schema: { type: 'string', enum: ['1'] } },
        { name: 'page', in: 'query', schema: { type: 'integer' } },
        { name: 'limit', in: 'query', schema: { type: 'integer' } },
      ],
      responses: {
        200: ok(null, {
          success: true,
          message: 'Doctors fetched',
          data: {
            items: [
              {
                id: 1, name: 'Dr. Ramesh Kumar', photo_url: null, specialisation: 'General Physician',
                qualifications: 'MBBS, MD', experience_years: 15, affiliation: 'City Care Hospital',
                languages: ['English', 'Hindi'], locations: ['Bengaluru', 'Mysuru'],
                phone: '987XXXX210', phone_masked: '987XXXX210', rating_avg: 4.8, rating_count: 120,
                is_online: true, is_active: true, call_unlocked: false, is_available_now: true,
                available_days: null, available_from: null, available_to: null,
              },
            ],
            specialisations: ['Cardiologist', 'Dermatologist', 'General Physician'],
            is_open_now: true,
            pagination: { total: 8, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false },
          },
        }),
      },
    },
  },

  '/consult/doctors/{id}': {
    get: {
      tags: ['ConsultDoctor'],
      summary: 'Doctor detail (profile + service_open_now + call_unlocked)',
      security: noSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: {
        200: ok(null, { success: true, message: 'Doctor fetched', data: { id: 1, name: 'Dr. Ramesh Kumar', call_unlocked: false, service_open_now: true } }),
        404: { description: 'Doctor not found' },
      },
    },
  },

  '/consult/payments/order': {
    post: {
      tags: ['ConsultDoctor'],
      summary: 'Create Cashfree payment order (₹400 + GST) to unlock calling for a doctor',
      description:
        'Customer auth required. Gates: service window open (403), doctor active+online+available (400/403), not already unlocked (409). Creates Cashfree order + pending `doctor_payments` row, returns `payment_session_id` for the app checkout SDK.',
      security,
      requestBody: body(
        { type: 'object', required: ['doctor_id'], properties: { doctor_id: { type: 'integer', example: 1 } } },
        { doctor_id: 1 }
      ),
      responses: {
        201: created({
          payment_id: 1,
          order_id: 'order_109349313NUdtI0NQCFZSfifFJAwSBC1xKr',
          payment_session_id: 'session_dTYn4...',
          base_amount: 400, gst_amount: 72, total_amount: 472, gst_percent: 18,
          doctor: { id: 1, name: 'Dr. Ramesh Kumar' },
        }),
        400: { description: 'Doctor offline / invalid doctor_id' },
        401: { description: 'Unauthorized' },
        403: { description: 'Service closed (outside 8 PM–11 PM window) or doctor unavailable' },
        409: { description: 'Calling already unlocked for this doctor' },
      },
    },
  },

  '/consult/payments/verify': {
    post: {
      tags: ['ConsultDoctor'],
      summary: 'Verify payment with Cashfree → unlock calling (idempotent)',
      description: 'Server-to-server order status check. PAID → marks row paid + `call_unlocked: true`. Already-paid returns immediately.',
      security,
      requestBody: body(
        { type: 'object', required: ['order_id'], properties: { order_id: { type: 'string', example: 'order_109349313NUdtI0NQCFZSfifFJAwSBC1xKr' } } },
        { order_id: 'order_109349313NUdtI0NQCFZSfifFJAwSBC1xKr' }
      ),
      responses: {
        200: ok(null, { status: 'paid', call_unlocked: true, doctor_id: 1, order_id: 'order_...' }),
        404: { description: 'Payment order not found' },
      },
    },
  },

  '/consult/payments/webhook': {
    post: {
      tags: ['ConsultDoctor'],
      summary: 'Cashfree webhook (notify_url backup to /verify)',
      description:
        'Verifies `x-webhook-signature` (RSA-SHA256) when CASHFREE_WEBHOOK_PUBLIC_KEY is configured. PAYMENT_SUCCESS → marks order paid.',
      security: noSecurity,
      responses: { 200: ok(null, { received: true }) },
    },
  },

  // ===================== ADMIN =====================
  '/admin/doctors': {
    get: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: list doctors',
      security,
      parameters: [
        { name: 'q', in: 'query', schema: { type: 'string' } },
        { name: 'specialisation', in: 'query', schema: { type: 'string' } },
        { name: 'active', in: 'query', schema: { type: 'string', enum: ['0', '1'] } },
      ],
      responses: { 200: okPaginated() },
    },
    post: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: create doctor (permission doctors.manage)',
      security,
      requestBody: body(
        {
          type: 'object',
          required: ['name', 'specialisation', 'qualifications', 'phone'],
          properties: {
            name: { type: 'string', example: 'Dr. Ramesh Kumar' },
            specialisation: { type: 'string', example: 'General Physician' },
            qualifications: { type: 'string', example: 'MBBS, MD' },
            phone: { type: 'string', example: '+919876543210' },
            experience_years: { type: 'integer', example: 15 },
            affiliation: { type: 'string', example: 'City Care Hospital' },
            languages: { type: 'string', example: 'English, Hindi' },
            locations: { type: 'string', example: 'Bengaluru, Mysuru' },
            rating_avg: { type: 'number', example: 4.8 },
            rating_count: { type: 'integer', example: 120 },
            available_days: { type: 'string', example: '1,2,3,4,5,6' },
            available_from: { type: 'string', example: '20:00' },
            available_to: { type: 'string', example: '23:00' },
            is_online: { type: 'integer', example: 1 },
            consent_to_share: { type: 'integer', example: 1 },
          },
        },
        { name: 'Dr. New Doctor', specialisation: 'Cardiologist', qualifications: 'MBBS, MD', phone: '9812345678' }
      ),
      responses: { 201: created({ id: 9, name: 'Dr. New Doctor' }) },
    },
  },

  '/admin/doctors/payments': {
    get: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: doctor call-unlock payments list',
      security,
      parameters: [
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'paid', 'failed', 'expired'] } },
        { name: 'doctor_id', in: 'query', schema: { type: 'integer' } },
      ],
      responses: { 200: okPaginated() },
    },
  },

  '/admin/doctors/{id}': {
    get: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: doctor detail',
      security,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: ok(null, { id: 1, name: 'Dr. Ramesh Kumar' }), 404: { description: 'Not found' } },
    },
    put: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: update doctor (permission doctors.manage)',
      security,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: ok(null, { id: 1 }), 404: { description: 'Not found' } },
    },
    delete: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: deactivate doctor (soft delete, permission doctors.manage)',
      security,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: ok(null, { id: 1, is_active: false }) },
    },
  },

  '/admin/doctors/{id}/status': {
    patch: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: Go Online / Go Offline toggle',
      security,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      requestBody: body({ type: 'object', required: ['is_online'], properties: { is_online: { type: 'integer', example: 1 } } }, { is_online: 1 }),
      responses: { 200: ok(null, { id: 1, is_online: true }) },
    },
  },

  '/admin/doctors/{id}/availability': {
    patch: {
      tags: ['ConsultDoctor'],
      summary: 'Admin: update availability (days + window)',
      security,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      requestBody: body(
        {
          type: 'object',
          properties: {
            available_days: { type: 'string', example: '1,2,3,4,5,6', description: 'Comma weekday numbers 0-6, null = global window' },
            available_from: { type: 'string', example: '20:00' },
            available_to: { type: 'string', example: '23:00' },
          },
        },
        { available_days: '0,1,2,3,4,5,6', available_from: '20:00', available_to: '23:00' }
      ),
      responses: { 200: ok(null, { id: 1, available_days: '0,1,2,3,4,5,6' }) },
    },
  },
};

module.exports = paths;
