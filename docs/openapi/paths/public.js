const { ok, okPaginated, created, noContent, body, security, noSecurity } = require('../components');

const paths = {
  // ===================== SERVICES =====================
  '/services': {
    get: {
      tags: ['Public'],
      summary: 'Service modules with active categories',
      description: 'Public. Professional (18) / Quick (7) / Special (6) modules — hidden (status=0) categories excluded.',
      security: noSecurity,
      responses: {
        200: ok(null, [
          { id: 1, code: 'special-service', name: 'Professional Service', status: 1, categories: [{ id: 1, name: 'CCTV and Automation', status: 1 }] },
        ]),
      },
    },
  },
  '/services/featured': {
    get: { tags: ['Public'], summary: 'Featured services/categories', security: noSecurity, responses: { 200: ok(null, []) } },
  },
  '/services/search': {
    get: {
      tags: ['Public'], summary: 'Search services', security: noSecurity,
      parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }],
      responses: { 200: ok(null, [{ id: 1, name: 'CCTV Installation' }]) },
    },
  },
  '/services/category/{id}': {
    get: {
      tags: ['Public'], summary: 'Category detail (module or category id)', security: noSecurity,
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      responses: { 200: ok(null, { id: 1, name: 'CCTV and Automation', review_summary: { service_avg: 4.5, service_count: 10 } }), 404: { $ref: '#/components/responses/NotFound' } },
    },
  },
  '/services/{id}': {
    get: {
      tags: ['Public'], summary: 'Service detail (module or category)', security: noSecurity,
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      responses: { 200: ok(null, { id: 1, name: 'CCTV and Automation' }), 404: { $ref: '#/components/responses/NotFound' } },
    },
  },
  '/services/{id}/reviews': {
    get: {
      tags: ['Public'], summary: 'Public reviews for a service', security: noSecurity,
      parameters: [{ $ref: '#/components/parameters/idPath' }, { $ref: '#/components/parameters/page' }],
      responses: { 200: ok(null, { review_summary: { service_avg: 4.5, service_count: 10, distribution: {} }, reviews: [] }) },
    },
  },
  '/categories/{id}/sub-services': {
    get: {
      tags: ['Public'], summary: 'Sub-services of a category', security: noSecurity,
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      responses: { 200: ok(null, [{ $ref: '#/components/schemas/SubService' }]) },
    },
  },

  // ===================== PROPERTIES =====================
  '/properties': {
    get: {
      tags: ['Public'], summary: 'List properties (sale/rent)', security: noSecurity,
      parameters: [
        { name: 'listing_type', in: 'query', schema: { type: 'string', enum: ["sale", "rent"] } },
        { name: 'city', in: 'query', schema: { type: 'string' } },
        { $ref: '#/components/parameters/page' }, { $ref: '#/components/parameters/limit' },
      ],
      responses: { 200: okPaginated('#/components/schemas/Property') },
    },
  },
  '/properties/filters': {
    get: {
      tags: ['Public'], summary: 'Property filter options (cities/types)', security: noSecurity,
      responses: { 200: ok(null, { cities: [], property_types: [] }) },
    },
  },
  '/properties/{id}': {
    get: {
      tags: ['Public'], summary: 'Property detail', security: noSecurity,
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      responses: { 200: ok('#/components/schemas/Property'), 404: { $ref: '#/components/responses/NotFound' } },
    },
  },
  '/properties/{id}/enquiry': {
    post: {
      tags: ['Public'], summary: 'Submit property enquiry', security: noSecurity,
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      requestBody: body({ type: 'object', required: ['name', 'phone'], properties: { name: { type: 'string' }, phone: { type: 'string' }, message: { type: 'string' } } }),
      responses: { 201: created(null) },
    },
  },

  // ===================== BANNERS / OFFERS / COUPONS =====================
  '/banners': {
    get: {
      tags: ['Public'], summary: 'Active banners (hero carousel)', security: noSecurity,
      responses: { 200: ok(null, [{ id: 1, title: 'Diwali Offer', image: 'https://…', slot: 1 }]) },
    },
  },
  '/offers': {
    get: {
      tags: ['Public'], summary: 'Approved & unexpired store offers (filter + paginate)', security: noSecurity,
      description: 'Only APPROVED offers with valid_till >= today. Optional token accepted.',
      parameters: [
        { name: 'city', in: 'query', schema: { type: 'string' }, description: 'Exact city match' },
        { name: 'category_id', in: 'query', schema: { type: 'string', enum: ['shopping', 'industrial', 'restaurants', 'beauty', 'wellness', 'travel', 'all'] } },
        { name: 'search', in: 'query', schema: { type: 'string' }, description: 'store_name / discount_title / coupon_code' },
        { $ref: '#/components/parameters/page' },
        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
      ],
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: { type: 'object', properties: {
            success: { type: 'boolean' }, message: { type: 'string' },
            data: { type: 'object', properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/StoreOffer' } },
              pagination: { type: 'object', properties: {
                current_page: { type: 'integer', example: 1 }, total_pages: { type: 'integer', example: 1 },
                total_items: { type: 'integer', example: 6 }, per_page: { type: 'integer', example: 20 },
              } },
            } },
          } }, example: { success: true, message: 'Offers retrieved successfully', data: { items: [{ $ref: '#/components/schemas/StoreOffer' }], pagination: { current_page: 1, total_pages: 1, total_items: 1, per_page: 20 } } } } },
        },
      },
    },
  },
  '/offers/categories': {
    get: {
      tags: ['Public'], summary: '6 offer categories with active offer counts', security: noSecurity,
      responses: { 200: ok(null, [{ id: 'shopping', name: 'Shopping', subtitle: 'Fashion & Lifestyle', image: null, color: '#E11D48', bg_color: '#FCE7F3', active_offers_count: 12 }]) },
    },
  },
  '/offers/cities': {
    get: {
      tags: ['Public'], summary: 'Cities that have active offers', security: noSecurity,
      parameters: [{ name: 'query', in: 'query', schema: { type: 'string' }, description: 'City name search (e.g. man → Mangalore)' }],
      responses: { 200: ok(null, ['Mangalore', 'Bangalore', 'Udupi', 'Kolkata']) },
    },
  },
  '/offers/{id}': {
    get: {
      tags: ['Public'], summary: 'Offer detail with terms & store info', security: noSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'off-101' } }],
      responses: { 200: ok('#/components/schemas/StoreOfferDetail'), 404: { $ref: '#/components/responses/NotFound' } },
    },
  },
  '/offers/{id}/items': {
    get: {
      tags: ['Public'], summary: 'Store offer items with department filter', security: noSecurity,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'off-101' } },
        { name: 'department', in: 'query', schema: { type: 'string', default: 'All' }, description: 'All | Women | Men | Kids | Home (from /admin/offers/departments)' },
      ],
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: { type: 'object', properties: {
            success: { type: 'boolean' }, message: { type: 'string' },
            departments: { type: 'array', items: { type: 'string' }, example: ['All', 'Women', 'Men', 'Kids', 'Home'] },
            data: { type: 'array', items: { $ref: '#/components/schemas/OfferItem' } },
          } }, example: { success: true, message: 'Vendor offer items retrieved successfully', departments: ['All', 'Women', 'Men', 'Kids', 'Home'], data: [{ id: 'item-1', name: 'Exclusive Collection Jacket', item_category: 'Women', offer_price: '₹1,499', original_price: '₹2,499', image_url: 'https://…' }] } } },
        },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/offers/{id}/claim': {
    post: {
      tags: ['Public'], summary: 'Track coupon copy / shop now / vendor redirect', security: noSecurity,
      description: 'Token optional — user_id saved when provided.',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'off-101' } }],
      requestBody: body({ type: 'object', required: ['action'], properties: {
        action: { type: 'string', enum: ['coupon_copy', 'shop_now', 'vendor_redirect'] },
        coupon_code: { type: 'string', example: 'VCOM40' },
      } }),
      responses: {
        200: ok(null, { offer_id: 'off-101', coupon_code: 'VCOM40', vendor_url: 'https://vcom.vendor.store/stylehub', activated_at: '2026-12-01T15:30:00.000Z' }, 'Offer coupon activated successfully'),
        400: { $ref: '#/components/responses/ValidationError' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/coupons/validate': {
    post: {
      tags: ['Public'], summary: 'Validate coupon code', security: noSecurity,
      requestBody: body({ type: 'object', required: ['code'], properties: { code: { type: 'string', example: 'SAVE10' }, amount: { type: 'number', description: 'Optional — compute discount' } } }),
      responses: {
        200: ok(null, { code: 'SAVE10', discount_type: 'percent', discount_value: 10, computed_discount: 50 }),
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ===================== EVENTS =====================
  '/events': {
    get: {
      tags: ['Public'], summary: 'Published events', security: noSecurity,
      parameters: [
        { name: 'city', in: 'query', schema: { type: 'string' } },
        { $ref: '#/components/parameters/page' }, { $ref: '#/components/parameters/limit' },
      ],
      responses: { 200: okPaginated('#/components/schemas/Event') },
    },
  },
  '/events/locations': {
    get: {
      tags: ['Public'], summary: 'Event locations (cities/venues)', security: noSecurity,
      responses: { 200: ok(null, [{ city: 'Dhaka', count: 3 }]) },
    },
  },
  '/events/locations/search': {
    post: {
      tags: ['Public'], summary: 'Search event locations', security: noSecurity,
      requestBody: body({ type: 'object', required: ['q'], properties: { q: { type: 'string' } } }),
      responses: { 200: ok(null, []) },
    },
  },
  '/events/{id}': {
    get: {
      tags: ['Public'], summary: 'Event detail', security: noSecurity,
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      responses: { 200: ok('#/components/schemas/Event'), 404: { $ref: '#/components/responses/NotFound' } },
    },
  },

  // ===================== ADMISSIONS =====================
  '/admissions/institute-types': {
    get: {
      tags: ['Public'], summary: 'Active admission institute types (vendor dropdown)', security: noSecurity,
      responses: { 200: ok(null, [{ id: 1, name: 'Government', sort_order: 0, is_active: true }], 'Institute types retrieved successfully') },
    },
  },
  '/admissions/locations': {
    get: {
      tags: ['Public'], summary: 'Admission locations (institute cities)', security: noSecurity,
      parameters: [{ name: 'query', in: 'query', schema: { type: 'string' }, description: 'Optional contains filter' }],
      responses: { 200: ok(null, ['New Delhi, Delhi', 'Bengaluru, Karnataka'], 'Admission locations retrieved successfully') },
    },
  },
  '/admissions/institutes': {
    get: {
      tags: ['Public'], summary: 'Approved institutes (filters + pagination)', security: noSecurity,
      description: 'Only APPROVED vendor admission listings. Customer id prefix col-.',
      parameters: [
        { name: 'stream', in: 'query', schema: { type: 'string' }, description: 'Category name or slug (Engineering, medical…); alias category_id' },
        { name: 'category_id', in: 'query', schema: { type: 'string' }, description: 'Alias of stream' },
        { name: 'location', in: 'query', schema: { type: 'string' }, description: 'Contains match (New Delhi matches "New Delhi, Delhi")' },
        { name: 'search', in: 'query', schema: { type: 'string' }, description: 'name / short_name / category / courses' },
        { name: 'admission_status', in: 'query', schema: { type: 'string', enum: ['Open', 'Upcoming', 'Closed'] } },
        { $ref: '#/components/parameters/page' },
        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, minimum: 1, maximum: 100 } },
      ],
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: { type: 'object', properties: {
            success: { type: 'boolean' }, message: { type: 'string' },
            data: { type: 'object', properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Institute' } },
              pagination: { type: 'object', properties: {
                current_page: { type: 'integer', example: 1 }, total_pages: { type: 'integer', example: 1 },
                total_items: { type: 'integer', example: 5 }, per_page: { type: 'integer', example: 20 },
              } },
            } },
          } } } },
        },
      },
    },
  },
  '/admissions/institutes/{id}': {
    get: {
      tags: ['Public'], summary: 'Institute detail', security: noSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'col-1' } }],
      responses: {
        200: ok('#/components/schemas/Institute', { id: 'col-1', name: 'All India Institute of Medical Sciences', short_name: 'AIIMS', location: 'New Delhi, Delhi', admission_status: 'Open' }, 'Institute details retrieved successfully'),
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/admissions/applications': {
    post: {
      tags: ['Public'], summary: 'Submit admission application', security: noSecurity,
      description: 'Auth optional — user_id saved when token provided. institutes_id required.',
      requestBody: body({ type: 'object', required: ['institutes_id', 'student_name', 'phone', 'email', 'marks_percentage'], properties: {
        institutes_id: { type: 'integer', example: 1 },
        student_name: { type: 'string', example: 'Priya Sharma' },
        phone: { type: 'string', example: '9876543210' },
        email: { type: 'string', format: 'email', example: 'priya@example.com' },
        qualifying_exam: { type: 'string', example: 'NEET-UG' },
        marks_percentage: { type: 'number', example: 88.5 },
        notes: { type: 'string', example: 'Interested in MBBS quota counselling' },
        applied_at: { type: 'string', format: 'date-time', description: 'Optional ISO-8601; server default now' },
      } }, { institutes_id: 1, student_name: 'Priya Sharma', phone: '9876543210', email: 'priya@example.com', qualifying_exam: 'NEET-UG', marks_percentage: 88.5 }),
      responses: {
        201: ok(null, { id: 1042, application_code: 'VCOM-ADM-1042', student_name: 'Priya Sharma', college_name: 'All India Institute of Medical Sciences', course_name: 'MBBS', status: 'SUBMITTED', counsellor_eta: 'Within 24 business hours', applied_at: '2026-12-01T16:00:00.000Z' }, 'Admission application submitted successfully'),
        400: { $ref: '#/components/responses/ValidationError' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/admissions/eligibility-check': {
    post: {
      tags: ['Public'], summary: 'Check course admission eligibility', security: noSecurity,
      description: 'Parses each course free-text `eligibility` (min % + stream keywords). Without stream/marks returns criteria only (eligible: null). With both returns eligible + client message "YOU ARE ELIGIBLE TO APPLY FOR THIS COURSE IN {INSTITUTE}".',
      requestBody: body({ type: 'object', required: ['institute_id'], properties: {
        institute_id: { type: 'string', description: 'col-{id} or numeric id', example: 'col-1' },
        stream: { type: 'string', description: 'Applicant stream, e.g. Science (PCM)', example: 'Science (PCM)' },
        marks_percentage: { type: 'number', minimum: 0, maximum: 100, example: 55 },
      } }, { institute_id: 'col-1', stream: 'Science (PCM)', marks_percentage: 55 }),
      responses: {
        200: ok(null, {
          institute_id: 'col-1', institute_name: 'John College of Engineering', stream_category: 'Engineering',
          stream: 'Science (PCM)', marks_percentage: 55, eligible: true,
          message: 'YOU ARE ELIGIBLE TO APPLY FOR THIS COURSE IN JOHN COLLEGE OF ENGINEERING',
          apply_allowed: true,
          criteria: [{ course_name: 'Diploma in Mechanical Engineering', eligibility_text: '10+2 Science Stream (PCM), Physics & Maths 50%', min_marks: 50, required_streams: ['science'], criteria_known: true, stream_ok: true, marks_ok: true, eligible: true }],
        }, 'Eligibility checked successfully'),
        400: { $ref: '#/components/responses/ValidationError' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ===================== SUPPORT (public) =====================
  '/support': {
    get: {
      tags: ['Public'], summary: 'Support config (phone, inbound hours, open-now)', security: noSecurity,
      description: 'Inbound customer support window (default 09:00-18:00 Asia/Kolkata). chatbot_available is always true (24/7).',
      responses: {
        200: ok(null, {
          phone: '+91 98765 43210', email: 'support@veecando.in',
          window_start: '09:00', window_end: '18:00', timezone: 'Asia/Kolkata',
          current_time: '16:14', is_open_now: true, chatbot_available: true,
        }),
      },
    },
  },
  '/support/track/{ticket_no}': {
    get: {
      tags: ['Public'], summary: 'Track support ticket status by ticket number', security: noSecurity,
      description: 'Public lookup — returns status only (no customer PII). Ticket format VCOM-SUP-000001.',
      parameters: [{ name: 'ticket_no', in: 'path', required: true, schema: { type: 'string' }, example: 'VCOM-SUP-000001' }],
      responses: {
        200: ok(null, {
          ticket_no: 'VCOM-SUP-000001', subject: 'Payment not reflected', category: null,
          priority: 'normal', status: 'in_progress', reply: 'Working on it', replied_at: '2026-12-10T10:00:00.000Z',
          created_at: '2026-12-09T08:30:00.000Z', updated_at: '2026-12-10T10:00:00.000Z',
        }, 'Support ticket tracked successfully'),
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
};

module.exports = paths;
