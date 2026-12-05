const { ok, created, body, multipart, security } = require('../components');

const tags = ['VendorPosts'];

const authErrs = () => ({
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
});

const notFound = (msg) => ({
  404: {
    description: msg,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' }, example: { success: false, message: msg } } },
  },
});

const badRequest = (msg) => ({
  400: {
    description: msg,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' }, example: { success: false, message: msg } } },
  },
});

const listGet = (summary, description, example) => ({
  tags,
  summary,
  description,
  security: security(),
  responses: {
    200: ok(null, example),
    ...authErrs(),
  },
});

const del = (summary, message) => ({
  tags,
  summary,
  security: security(),
  responses: {
    200: {
      description: message,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string', example: message },
              data: { type: 'object', nullable: true },
            },
          },
          example: { success: true, message, data: null },
        },
      },
    },
    ...authErrs(),
    ...notFound('Not found'),
  },
});

const postOp = (summary, description, schema, createdRef, createdDesc) => ({
  tags,
  summary,
  description,
  security: security(),
  requestBody: multipart(schema),
  responses: {
    201: createdRef
      ? {
          description: createdDesc,
          content: {
            'application/json': {
              schema: {
                allOf: [
                  { $ref: '#/components/schemas/SuccessEnvelope' },
                  { type: 'object', properties: { data: { $ref: createdRef } } },
                ],
              },
            },
          },
        }
      : created(null),
    ...authErrs(),
    ...badRequest('Validation failed (missing/invalid required field)'),
  },
});

/* ================= 9. SOS categories ================= */

const sosListExample = [
  { id: 1, title: 'Medical Emergency', description: '24x7 medical emergency response', helpline: '108', theme_color: '#FF3B30', image_url: 'https://v-com-server.onrender.com/uploads/sos/medical.jpg', is_active: true, responder_unit: 'Ambulance Team', response_eta: '10-15 mins', request_status: 'APPROVED', rejection_reason: null, admin_remark: null },
  { id: 2, title: 'Police Assistance', description: 'Police control room support', helpline: '100', theme_color: '#0A84FF', image_url: null, is_active: true, responder_unit: 'Control Room', response_eta: '5-10 mins', request_status: 'APPROVED', rejection_reason: null, admin_remark: null },
];

const sosPostSchema = {
  type: 'object',
  required: ['title', 'description', 'helpline', 'theme_color'],
  properties: {
    title: { type: 'string', example: 'Fire Emergency' },
    description: { type: 'string', example: 'Fire brigade dispatch within city limits' },
    helpline: { type: 'string', example: '101' },
    theme_color: { type: 'string', example: '#FF9500' },
    responder_unit: { type: 'string', example: 'Fire Brigade' },
    response_eta: { type: 'string', example: '8-12 mins' },
    request_status: { type: 'string', description: 'Ignored — vendor submissions always start as PENDING_ADMIN' },
    image: { type: 'string', format: 'binary', description: 'Optional image file' },
  },
};

/* ================= 10. Events & Offers ================= */

const eventListExample = [
  { id: 'ev-abc123def', title: 'Kolkata Food Festival', category: 'Festival', organizer: 'Kolkata Tourism Board', start_date: '2026-12-20', end_date: '2026-12-22', start_time: '09:30 AM', end_time: '08:00 PM', location: 'Kolkata', venue_name: 'Eco Park', description: 'Annual food and cultural festival', key_highlights: ['Live music', 'Street food'], amenities: ['Parking', 'WiFi'], has_website: false, website_url: null, has_registration_fee: true, registration_price: '299', image_url: 'https://v-com-server.onrender.com/uploads/events/food-fest.jpg', status: 'APPROVED', rejection_reason: null, admin_remark: null },
];

const eventPostSchema = {
  type: 'object',
  required: ['title', 'category', 'organizer', 'start_date', 'end_date', 'start_time', 'end_time', 'location', 'venue_name', 'description', 'has_website', 'has_registration_fee'],
  properties: {
    title: { type: 'string', example: 'Kolkata Food Festival' },
    category: { type: 'string', example: 'Festival' },
    organizer: { type: 'string', example: 'Kolkata Tourism Board' },
    start_date: { type: 'string', example: '2026-12-20', description: 'YYYY-MM-DD or 20 Dec 2026' },
    end_date: { type: 'string', example: '2026-12-22' },
    start_time: { type: 'string', example: '09:30 AM' },
    end_time: { type: 'string', example: '08:00 PM' },
    location: { type: 'string', example: 'Kolkata' },
    venue_name: { type: 'string', example: 'Eco Park' },
    description: { type: 'string', example: 'Annual food and cultural festival' },
    key_highlights: { type: 'string', example: '["Live music","Street food"]', description: 'JSON array of strings (multipart)' },
    amenities: { type: 'string', example: '["Parking","WiFi"]' },
    has_website: { type: 'string', example: 'false', description: 'true/false (required)' },
    website_url: { type: 'string', example: '', description: 'Required when has_website=true' },
    has_registration_fee: { type: 'string', example: 'true' },
    registration_price: { type: 'string', example: '299', description: 'Required when has_registration_fee=true' },
    banner_image: { type: 'string', format: 'binary', description: 'Optional banner file' },
    status: { type: 'string', description: 'Ignored — starts as PENDING_ADMIN' },
  },
};

const offerListExample = [
  { id: 'of-1', store_name: 'City Electronics', category: 'Electronics', discount_title: 'Flat 20% Off', discount_subtitle: 'On all accessories', coupon_code: 'CITY20', valid_till: '20 Dec 2026', location: 'Kolkata', description: 'Exclusive discount on accessories', items: [{ name: 'Case', price: '499' }], image_url: null, status: 'APPROVED', rejection_reason: null, admin_remark: null },
];

const offerPostSchema = {
  type: 'object',
  required: ['store_name', 'category', 'discount_title', 'discount_subtitle', 'coupon_code', 'valid_till', 'location', 'description', 'items'],
  properties: {
    store_name: { type: 'string', example: 'City Electronics' },
    category: { type: 'string', example: 'Electronics' },
    discount_title: { type: 'string', example: 'Flat 20% Off' },
    discount_subtitle: { type: 'string', example: 'On all accessories' },
    coupon_code: { type: 'string', example: 'CITY20' },
    valid_till: { type: 'string', example: '20 Dec 2026' },
    location: { type: 'string', example: 'Kolkata' },
    description: { type: 'string', example: 'Exclusive discount on accessories' },
    items: { type: 'string', example: '[{"name":"Case","price":"499"}]', description: 'JSON array of item objects (multipart)' },
    banner_image: { type: 'string', format: 'binary', description: 'Optional banner image file(s) — up to 5 images, any fieldname; first = cover (image_url), all stored in images[]' },
    status: { type: 'string', description: 'Ignored — starts as PENDING_ADMIN' },
  },
};

/* ================= 11. HR job openings ================= */

const hrListExample = [
  { id: 'hr-1', job_title: 'Senior Electrician', department: 'Field Operations', employment_type: 'Full-time', work_mode: 'On-site', vacancies: 4, experience: '3-5 years', min_salary: '25,000', max_salary: '40,000', location: 'Kolkata', qualification: 'ITI / Diploma', deadline: '31 Dec 2026', contact_phone: '9830000000', skills: ['Wiring', 'Troubleshooting'], description: 'Install and maintain electrical systems', image_url: null, status: 'APPROVED', rejection_reason: null, admin_remark: null },
];

const hrPostSchema = {
  type: 'object',
  required: ['job_title', 'department', 'employment_type', 'work_mode', 'vacancies', 'experience', 'location', 'qualification', 'deadline', 'contact_phone', 'description'],
  properties: {
    job_title: { type: 'string', example: 'Senior Electrician' },
    department: { type: 'string', example: 'Field Operations' },
    employment_type: { type: 'string', example: 'Full-time' },
    work_mode: { type: 'string', example: 'On-site' },
    vacancies: { type: 'string', example: '4', description: 'Integer 1-999' },
    experience: { type: 'string', example: '3-5 years' },
    min_salary: { type: 'string', example: '25,000' },
    max_salary: { type: 'string', example: '40,000' },
    location: { type: 'string', example: 'Kolkata' },
    qualification: { type: 'string', example: 'ITI / Diploma' },
    deadline: { type: 'string', example: '31 Dec 2026' },
    contact_phone: { type: 'string', example: '9830000000' },
    skills: { type: 'string', example: '["Wiring","Troubleshooting"]', description: 'JSON array or CSV (multipart)' },
    description: { type: 'string', example: 'Install and maintain electrical systems' },
    poster_image: { type: 'string', format: 'binary', description: 'Optional poster file' },
    status: { type: 'string', description: 'Ignored — starts as PENDING_ADMIN' },
  },
};

/* ================= 12. Stay properties & admissions ================= */

const stayListExample = [
  {
    id: 'stay-101', property_name: 'The Grand Residency', category: 'Hotels', location: 'Park Street, Kolkata', address: '12 Park Street, Kolkata 700016', contact_phone: '9830000000', description: 'Premium stay in the heart of the city', amenities: ['WiFi', 'AC'],
    rooms: [{ name: 'Deluxe AC Room', view: 'City view', bed_type: '1 King Bed', room_size: '280 sq ft', Image: 'https://v-com-server.onrender.com/uploads/stays/room.jpg', max_adults: 2, max_children: 1, available_rooms: 5, description: 'Spacious room', bathroom_features: ['Hot water'], room_inclusions: ['Breakfast'], plans: [{ title: 'EP – Room Only', price: '3,499' }, { title: 'CP – Breakfast Only', price: '4,199' }] }],
    image_url: null, status: 'APPROVED', rejection_reason: null, admin_remark: null,
  },
];

const stayPostSchema = {
  type: 'object',
  required: ['property_name', 'category', 'location', 'address', 'contact_phone', 'description', 'rooms'],
  properties: {
    property_name: { type: 'string', example: 'The Grand Residency' },
    category: { type: 'string', example: 'Hotels', description: 'Category title (Hotels, Resorts, Villas & Private Stays, Boutique & Heritage) or id' },
    location: { type: 'string', example: 'Park Street, Kolkata', description: 'Last comma segment becomes city' },
    address: { type: 'string', example: '12 Park Street, Kolkata 700016' },
    contact_phone: { type: 'string', example: '9830000000' },
    description: { type: 'string', example: 'Premium stay in the heart of the city' },
    amenities: { type: 'string', example: '["WiFi","AC"]', description: 'JSON array (multipart)' },
    rooms: {
      type: 'string',
      example: '[{"name":"Deluxe AC Room","view":"City view","bed_type":"1 King Bed","room_size":"280 sq ft","Image":"https://...","max_adults":2,"max_children":1,"available_rooms":5,"description":"Spacious","bathroom_features":["Hot water"],"room_inclusions":["Breakfast"],"plans":[{"title":"EP – Room Only","price":"3,499"},{"title":"CP – Breakfast Only","price":"4,199"}]}]',
      description: 'JSON array of room objects (required). plans[].title prefix EP/CP/MAP/AP maps to rate columns; Image key is capital I.',
    },
    cover_image: { type: 'string', format: 'binary', description: 'Optional cover file' },
    status: { type: 'string', description: 'Ignored — starts as PENDING_ADMIN' },
  },
};

const admissionListExample = [
  { id: 'adm-1', institute_name: 'City Institute of Technology', short_name: 'CIT', category: 'Engineering', stream_category: 'B.Tech', institute_type: 'Private', nirf_rank: '120', nirf_category: 'Engineering', nirf_overall: null, location: 'Kolkata', address: 'Salt Lake, Kolkata', academic_year: '2026-27', admission_status: 'Open', apply_start_date: '2026-12-01', apply_end_date: '2027-03-31', counselling_period: null, has_website: true, website_url: 'https://cit.example.edu', key_highlights: ['NAAC A'], courses: [{ name: 'B.Tech CSE', duration: '4 years', seats: 120 }], image_url: null, status: 'APPROVED', rejection_reason: null, admin_remark: null },
];

const admissionPostSchema = {
  type: 'object',
  required: ['institute_name', 'short_name', 'category', 'stream_category', 'institute_type', 'location', 'address', 'academic_year', 'admission_status', 'apply_start_date', 'apply_end_date', 'has_website', 'courses'],
  properties: {
    institute_name: { type: 'string', example: 'City Institute of Technology' },
    short_name: { type: 'string', example: 'CIT' },
    category: { type: 'string', example: 'Engineering' },
    stream_category: { type: 'string', example: 'B.Tech' },
    institute_type: { type: 'string', example: 'Private' },
    nirf_rank: { type: 'string', example: '120' },
    nirf_category: { type: 'string', example: 'Engineering' },
    nirf_overall: { type: 'string', example: '' },
    location: { type: 'string', example: 'Kolkata' },
    address: { type: 'string', example: 'Salt Lake, Kolkata' },
    academic_year: { type: 'string', example: '2026-27' },
    admission_status: { type: 'string', example: 'Open', description: 'Open | Upcoming | Closed' },
    apply_start_date: { type: 'string', example: '2026-12-01' },
    apply_end_date: { type: 'string', example: '2027-03-31' },
    counselling_period: { type: 'string', example: 'Jun-Jul 2027' },
    has_website: { type: 'string', example: 'true' },
    website_url: { type: 'string', example: 'https://cit.example.edu', description: 'Required when has_website=true' },
    key_highlights: { type: 'string', example: '["NAAC A"]', description: 'JSON array (multipart)' },
    courses: { type: 'string', example: '[{"name":"B.Tech CSE","duration":"4 years","seats":120}]', description: 'JSON array of course objects (required)' },
    campus_image: { type: 'string', format: 'binary', description: 'Optional campus file' },
    status: { type: 'string', description: 'Ignored — starts as PENDING_ADMIN' },
  },
};

/* ================= 13. Legal services ================= */

const legalListExample = [
  { id: 'leg-1', title: 'Property & Real Estate Law', description: 'Legal help for property disputes', advocate_name: 'Adv. Sen', experience_years: '12 years', jurisdiction: 'Kolkata, Howrah', languages: ['Bengali', 'English'], consultation_fee: '500', theme_color: '#1B4D3E', image_url: null, status: 'APPROVED', rejection_reason: null, admin_remark: null },
];

const legalPostSchema = {
  type: 'object',
  required: ['title', 'description', 'advocate_name', 'experience_years', 'jurisdiction', 'consultation_fee', 'theme_color'],
  properties: {
    title: { type: 'string', example: 'Property & Real Estate Law' },
    description: { type: 'string', example: 'Legal help for property disputes' },
    advocate_name: { type: 'string', example: 'Adv. Sen' },
    experience_years: { type: 'string', example: '12 years' },
    jurisdiction: { type: 'string', example: 'Kolkata, Howrah' },
    languages: { type: 'string', example: '["Bengali","English"]', description: 'JSON array or CSV (multipart)' },
    consultation_fee: { type: 'string', example: '500' },
    theme_color: { type: 'string', example: '#1B4D3E' },
    image: { type: 'string', format: 'binary', description: 'Optional image file' },
    status: { type: 'string', description: 'Ignored — starts as PENDING_ADMIN' },
  },
};

/* ================= 14. Scrap categories ================= */

const scrapListExample = [
  { id: 'scrap-9', name: 'Old Furniture', description: 'Tables, chairs, sofas and wooden items', theme_color: '#8B5A2B', image_url: '', status: 'APPROVED', rejection_reason: null, admin_remark: null },
];

const scrapPostSchema = {
  type: 'object',
  required: ['name', 'description', 'theme_color'],
  properties: {
    name: { type: 'string', example: 'Old Furniture' },
    description: { type: 'string', example: 'Tables, chairs, sofas and wooden items' },
    theme_color: { type: 'string', example: '#8B5A2B' },
    image: { type: 'string', format: 'binary', description: 'Optional image file' },
    status: { type: 'string', description: 'Ignored — starts as PENDING_ADMIN' },
  },
};

/* ================= 15. Tracker ================= */

const trackerParams = [
  { name: 'module', in: 'query', schema: { type: 'string', enum: ['ALL', 'SOS', 'EVENT', 'OFFER', 'HR_JOB', 'STAY_BOOKING', 'ADMISSION', 'LEGAL', 'SCRAP'], default: 'ALL' } },
  { name: 'status', in: 'query', schema: { type: 'string', enum: ['ALL', 'PENDING_ADMIN', 'APPROVED', 'REJECTED'], default: 'ALL' } },
];

const trackerListResponse = (message) => ({
  description: 'Post requests with module/status counts',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: message },
          counts: {
            type: 'object',
            properties: {
              total: { type: 'integer', example: 3 },
              approved: { type: 'integer', example: 1 },
              pending: { type: 'integer', example: 1 },
              rejected: { type: 'integer', example: 1 },
            },
          },
          data: { type: 'array', items: { $ref: '#/components/schemas/PostRequest' } },
        },
      },
      example: {
        success: true,
        message,
        counts: { total: 3, approved: 1, pending: 1, rejected: 1 },
        data: [
          { id: 'of-1', request_code: '#REQ-OFF-1', module_type: 'OFFER', title: 'Flat 20% Off', subtitle: 'Electronics • Code: CITY20', status: 'PENDING_ADMIN', rejection_reason: null, admin_remark: null, image_url: null, requested_at: '2026-12-04 17:20:11', reviewed_at: null },
        ],
      },
    },
  },
});

const trackerItemResponse = {
  description: 'Single post request',
  content: {
    'application/json': {
      schema: {
        allOf: [
          { $ref: '#/components/schemas/SuccessEnvelope' },
          { type: 'object', properties: { data: { $ref: '#/components/schemas/PostRequest' } } },
        ],
      },
    },
  },
};

/* ================= paths ================= */

module.exports = {
  '/vendor/sos-categories': {
      get: listGet('List SOS categories', 'Master categories (vendor_id NULL) plus the vendor\'s own submissions. Own rows are hidden until admin approval. Master rows carry a per-vendor is_active override — toggling one hides/shows it for this vendor only (base row untouched).', sosListExample),
    post: postOp(
      'Submit an Emergency SOS request',
      'Vendor SOS submission. `request_status` is always forced to `PENDING_ADMIN` (hidden until approved).',
      sosPostSchema,
      '#/components/schemas/VendorSosCategory',
      'Emergency SOS request submitted to Admin'
    ),
  },
  '/vendor/sos-categories/{id}/status': {
    patch: {
      tags,
        summary: 'Toggle SOS category visibility',
        description: 'Own rows update directly. Master (vendor_id NULL) rows store a per-vendor override — other vendors unaffected; setting back to the base value removes the override. Non-existent or other-vendor rows -> 404.',
        security: security(),
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      requestBody: body({ type: 'object', required: ['is_active'], properties: { is_active: { type: 'boolean', example: false } } }, { is_active: false }),
      responses: {
        200: ok(null, { id: 11, is_active: false }),
        ...authErrs(),
        ...badRequest('is_active is required'),
        ...notFound('SOS category not found'),
      },
    },
  },

  '/vendor/events': {
    get: listGet('List own events', 'All events created by the logged-in vendor (any review status).', eventListExample),
    post: postOp('Submit an event', 'Vendor event submission starts hidden (`status=0`, `request_status=PENDING_ADMIN`) and appears on public GET /events only after admin approval.', eventPostSchema, '#/components/schemas/VendorEvent', 'Event request submitted to Admin'),
  },
  '/vendor/events/{id}': {
    delete: del('Delete own event', 'Event deleted successfully'),
  },

  '/vendor/offers': {
    get: listGet('List own offers', 'All offers created by the logged-in vendor.', offerListExample),
    post: postOp('Submit a store offer', 'Vendor offer submission starts as PENDING_ADMIN. Multipart accepts up to 5 image files (optional); image_url = first image (cover), images = all.', offerPostSchema, '#/components/schemas/VendorOffer', 'Offer request submitted to Admin'),
  },
  '/vendor/offers/{id}': {
    delete: del('Delete own offer', 'Offer deleted successfully'),
  },

  '/vendor/hr-jobs': {
    get: listGet('List own job openings', 'All HR job openings created by the logged-in vendor.', hrListExample),
    post: postOp('Submit a job opening', 'Vendor HR job submission starts as PENDING_ADMIN.', hrPostSchema, '#/components/schemas/VendorHrJob', 'Job request submitted to Admin'),
  },
  '/vendor/hr-jobs/{id}': {
    delete: del('Delete own job opening', 'Job removed successfully'),
  },

  '/vendor/bookings/properties': {
    get: listGet('List own stay properties', 'Vendor stay properties with their rooms and EP/CP/MAP/AP plan rates.', stayListExample),
    post: postOp('Submit a stay property', 'Vendor stay submission. `category` accepts a category title (Hotels, Resorts, …) or id; `rooms` is a required JSON array. New property gets id `stay-N` and stays `inactive` until approved.', stayPostSchema, '#/components/schemas/VendorStayProperty', 'Stay property request submitted to Admin'),
  },
  '/vendor/bookings/properties/{id}': {
    delete: del('Delete own stay property', 'Property deleted successfully'),
  },

  '/vendor/admissions': {
    get: listGet('List own admission listings', 'All admission listings created by the logged-in vendor.', admissionListExample),
    post: postOp('Submit an admission listing', 'Vendor admission submission. Response on create is the reduced payload (12.5). `courses` JSON array is required.', admissionPostSchema, null, 'Admission listing request submitted to Admin'),
  },
  '/vendor/admissions/{id}': {
    delete: del('Delete own admission listing', 'Admission deleted successfully'),
  },

  '/vendor/legal-services': {
    get: listGet('List own legal services', 'All legal services created by the logged-in vendor.', legalListExample),
    post: postOp('Submit a legal service', 'Vendor legal service submission starts as PENDING_ADMIN.', legalPostSchema, '#/components/schemas/VendorLegalService', 'Legal service request submitted to Admin'),
  },
  '/vendor/legal-services/{id}': {
    delete: del('Delete own legal service', 'Legal service deleted successfully'),
  },

  '/vendor/scrap-categories': {
    get: listGet('List scrap categories', 'Master scrap categories (vendor_id NULL) plus the vendor\'s own submissions.', scrapListExample),
    post: postOp('Submit a scrap category', 'Vendor scrap category submission starts as PENDING_ADMIN.', scrapPostSchema, '#/components/schemas/VendorScrapCategory', 'Scrap category request submitted to Admin'),
  },
  '/vendor/scrap-categories/{id}': {
    delete: del('Delete own scrap category', 'Scrap category deleted successfully'),
  },

  '/vendor/post-requests': {
    get: {
      tags,
      summary: 'Vendor post-requests tracker (all modules)',
      description: 'Unified review queue across SOS, EVENT, OFFER, HR_JOB, STAY_BOOKING, ADMISSION, LEGAL and SCRAP. Counts are computed over the module-filtered set before the status filter.',
      security: security(),
      parameters: trackerParams,
      responses: {
        200: trackerListResponse('Vendor post requests retrieved'),
        ...authErrs(),
        ...badRequest('Unknown module or status value'),
      },
    },
  },
  '/vendor/post-requests/{id}': {
    get: {
      tags,
      summary: 'Get one post request by tracker id',
      description: 'Accepts any prefixed tracker id (`of-1`, `ev-…`, `stay-101`, `scrap-9`, …).',
      security: security(),
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: 'of-1' }],
      responses: {
        200: trackerItemResponse,
        ...authErrs(),
        ...notFound('Post request not found'),
      },
    },
  },

  '/admin/post-requests': {
    get: {
      tags: ['Admin'],
      summary: 'Unified post-requests review list (all modules)',
      description: 'Requires any of: modules.all, sos.manage, events.manage, offers.manage, hr.manage, hotel.manage, requests.manage, scrap.manage. Rows without a workflow status (seeds) are excluded.',
      security: security(),
      parameters: trackerParams,
      responses: {
        200: trackerListResponse('Post requests retrieved'),
        ...authErrs(),
        ...badRequest('Unknown module or status value'),
      },
    },
  },
  '/admin/post-requests/{module}/{id}': {
    patch: {
      tags: ['Admin'],
      summary: 'Approve or reject a post request',
      description:
        'Dynamic per-module permission check (or modules.all). APPROVED flips live visibility (SOS is_active=1, event status=1, stay active); REJECTED hides again and stores `rejection_reason`. `id` accepts a prefixed tracker id or a raw PK.',
      security: security(),
      parameters: [
        { name: 'module', in: 'path', required: true, schema: { type: 'string', enum: ['SOS', 'EVENT', 'OFFER', 'HR_JOB', 'STAY_BOOKING', 'ADMISSION', 'LEGAL', 'SCRAP'] } },
        { name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: 'of-1' },
      ],
      requestBody: body(
        {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'string', enum: ['APPROVED', 'REJECTED'], example: 'APPROVED' },
            rejection_reason: { type: 'string', nullable: true, example: 'Duplicate listing', description: 'Stored only when status=REJECTED' },
            admin_remark: { type: 'string', nullable: true, example: 'Looks good' },
          },
        },
        { status: 'APPROVED', admin_remark: 'Looks good' }
      ),
      responses: {
        200: trackerItemResponse,
        ...authErrs(),
        ...badRequest('status must be APPROVED or REJECTED / Unknown module'),
        ...notFound('Post request not found'),
      },
    },
  },
};
