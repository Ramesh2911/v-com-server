const { ok, okPaginated, created, noContent, body, security } = require('../components');

const paths = {
  '/technician/profile': {
    get: { tags: ['Technician'], summary: 'Technician profile', security: security(), responses: { 200: ok(null, { id: 1, name: 'Karim' }) } },
  },
  '/technician/status/duty': {
    put: {
      tags: ['Technician'], summary: 'Toggle on/off duty', security: security(),
      requestBody: body({ type: 'object', properties: { on_duty: { type: 'boolean' } } }),
      responses: { 200: ok(null, { on_duty: true }) },
    },
  },
  '/technician/skills': {
    get: { tags: ['Technician'], summary: 'My skills', security: security(), responses: { 200: ok(null, ['CCTV', 'Networking']) } },
  },
  '/technician/dashboard': {
    get: { tags: ['Technician'], summary: 'Technician dashboard', security: security(), responses: { 200: ok(null, { today_jobs: 3, active: 1, earnings: 2500 }) } },
  },
  '/technician/jobs': {
    get: {
      tags: ['Technician'], summary: 'Assigned jobs', security: security(),
      parameters: [{ name: 'stage', in: 'query', schema: { type: 'string' } }],
      responses: { 200: okPaginated('#/components/schemas/Job') },
    },
  },
  '/technician/jobs/{id}': {
    get: { tags: ['Technician'], summary: 'Job detail (includes work: started_at/ended_at/active_seconds/break_seconds/on_break — null until OTP-verified work start)', security: security(), parameters: [{ $ref: '#/components/parameters/idPath' }], responses: { 200: ok('#/components/schemas/Job') } },
  },
  '/technician/jobs/{id}/status': {
    put: {
      tags: ['Technician'], summary: 'Update job stage', security: security(),
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      requestBody: body({ type: 'object', required: ['stage'], properties: { stage: { type: 'string' } } }),
      responses: { 200: ok('#/components/schemas/Job') },
    },
  },
  '/technician/jobs/{id}/verify-otp': {
    post: {
      tags: ['Technician'], summary: 'Verify customer OTP at site', security: security(),
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      requestBody: body({ type: 'object', required: ['otp'], properties: { otp: { type: 'string' } } }),
      responses: { 200: ok(null, { verified: true }), 400: { $ref: '#/components/responses/ValidationError' } },
    },
  },
  '/technician/jobs/{id}/site-visit': {
    post: {
      tags: ['Technician'], summary: 'Mark site visit done (idempotent; prerequisite for a site estimate). Adds site_visited_at to job detail',
      security: security(),
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      responses: { 200: ok(null, { id: 'JOB-2026-1', site_visited_at: '16 Dec 2026, 6:30 PM' }) },
    },
  },
  '/technician/jobs/{id}/break': {
    post: {
      tags: ['Technician'], summary: 'Pause/resume work timer (action start|end). Break time is excluded from active work duration; requires work started (OTP verified), before job completion',
      security: security(),
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      requestBody: body({ type: 'object', required: ['action'], properties: { action: { type: 'string', enum: ['start', 'end'] } } }),
      responses: {
        200: ok(null, { id: 'JOB-2026-1', on_break: false, break_seconds: 125 }),
        400: { $ref: '#/components/responses/ValidationError' },
      },
    },
  },
  '/technician/estimates': {
    get: {
      tags: ['Technician'], summary: 'My site-visit estimates', security: security(),
      parameters: [{ name: 'status', in: 'query', schema: { type: 'string' } }],
      responses: { 200: ok(null, [{ $ref: '#/components/schemas/Quotation' }]) },
    },
    post: {
      tags: ['Technician'], summary: 'Submit a site-visit estimate (status pending_admin; requires a marked site visit on the assigned request)',
      security: security(),
      requestBody: body({
        type: 'object', required: ['request_id', 'items'],
        properties: {
          request_id: { type: 'integer' },
          items: { type: 'array', items: { type: 'object', required: ['item_name'], properties: { item_name: { type: 'string' }, description: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string' }, rate: { type: 'number' } } } },
          tax_rate: { type: 'number' }, discount: { type: 'number' }, notes: { type: 'string' }, valid_until: { type: 'string', format: 'date' },
        },
      }),
      responses: { 201: created('#/components/schemas/Quotation'), 400: { $ref: '#/components/responses/ValidationError' } },
    },
  },
  '/technician/estimates/{id}': {
    get: { tags: ['Technician'], summary: 'Estimate detail', security: security(), parameters: [{ $ref: '#/components/parameters/idPath' }], responses: { 200: ok('#/components/schemas/Quotation') } },
  },
  '/technician/estimates/{id}/withdraw': {
    post: {
      tags: ['Technician'], summary: 'Withdraw own estimate while still pending_admin', security: security(),
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      responses: { 200: ok(null, { withdrawn: true }) },
    },
  },
  '/technician/jobs/{id}/complete': {
    post: {
      tags: ['Technician'], summary: 'Mark job complete', security: security(),
      parameters: [{ $ref: '#/components/parameters/idPath' }],
      requestBody: body({ type: 'object', properties: { notes: { type: 'string' }, service_rating_request: { type: 'boolean' } } }),
      responses: { 200: ok('#/components/schemas/Job') },
    },
  },
  '/technician/attendance': {
    get: {
      tags: ['Technician'], summary: 'My attendance (calendar + punch in/out times)', security: security(),
      responses: {
        200: ok(null, {
          today: { date: '2026-12-05', is_marked_today: true, status_text: 'Today: On Duty (Punched In)', time_in: '09:15:00', time_out: null, is_punched_in: true, is_punched_out: false },
          attended_days: ['2026-12-05'],
          records: [{ date: '2026-12-05', status: 'present', time_in: '09:15:00', time_out: '18:30:00' }],
        }),
      },
    },
    post: {
      tags: ['Technician'], summary: 'Punch in / punch out (clock in/out)', security: security(),
      description: 'With `action: "in"` punches in (sets time_in, is_online=1); with `action: "out"` punches out (sets time_out, is_online=0). Omitting `action` toggles: punches in when not yet punched in, punches out when punched in and not yet out. latitude/longitude are accepted and ignored (use /technician/location/update).',
      requestBody: body({ type: 'object', properties: { action: { type: 'string', enum: ['in', 'out'] }, date: { type: 'string', format: 'date' }, latitude: { type: 'number' }, longitude: { type: 'number' } } }),
      responses: {
        200: ok(null, { action: 'out', date: '2026-12-05', time_in: '09:15:00', time_out: '18:30:00', is_punched_out: true, status_text: 'Today: Punched Out (Duty Ended)' }),
        201: ok(null, { action: 'in', date: '2026-12-05', time_in: '09:15:00', time_out: null, is_punched_in: true, status_text: 'Today: Attendance Marked & Active' }),
        400: { $ref: '#/components/responses/ValidationError' },
      },
    },
  },
  '/technician/location/update': {
    post: {
      tags: ['Technician'], summary: 'Update live location', security: security(),
      requestBody: body({ type: 'object', required: ['latitude', 'longitude'], properties: { latitude: { type: 'number' }, longitude: { type: 'number' }, job_id: { type: 'integer' } } }),
      responses: { 200: noContent('Location updated') },
    },
  },
  '/technician/earnings': {
    get: { tags: ['Technician'], summary: 'Earnings summary', security: security(), responses: { 200: ok(null, { total: 45000, this_month: 8000 }) } },
  },
  '/technician/earnings/history': {
    get: { tags: ['Technician'], summary: 'Earnings history', security: security(), parameters: [{ $ref: '#/components/parameters/page' }], responses: { 200: okPaginated(null) } },
  },
  '/technician/safety-guidelines': {
    get: { tags: ['Technician'], summary: 'Safety guidelines content', security: security(), responses: { 200: ok(null, { text: '…' }) } },
  },
  '/technician/support/messages': {
    post: {
      tags: ['Technician'], summary: 'Send support message', security: security(),
      requestBody: body({ type: 'object', required: ['message'], properties: { message: { type: 'string' }, subject: { type: 'string' } } }),
      responses: { 201: ok(null, { sent: true }) },
    },
  },
};

module.exports = paths;
