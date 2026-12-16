# Special Services Requirements — API Additions

Phase A endpoints/fields added for the client requirements batch (Special Services / Customer Care / Vendor Management).

## 1. Support — public (no auth)

### GET `/api/v1/support/config`
Inbound customer-care window + open-now flag (IST wall clock, same pattern as consult).

```json
{ "success": true, "data": {
  "phone": "+91 98765 43210", "email": "support@veecando.in",
  "window_start": "09:00", "window_end": "18:00", "timezone": "Asia/Kolkata",
  "current_time": "16:14", "is_open_now": true, "chatbot_available": true
}}
```

### GET `/api/v1/support/track/{ticket_no}`
Track Your Ticket — status by `VCOM-SUP-000001`. Returns status only (no customer PII).
404 when not found.

## 2. Admissions — eligibility

### POST `/api/v1/admissions/eligibility-check`
Body: `{ institute_id: "col-1", stream?: "Science (PCM)", marks_percentage?: 55 }`

- No stream/marks → criteria only (`eligible: null`).
- With both → `eligible` + client message:
  `YOU ARE ELIGIBLE TO APPLY FOR THIS COURSE IN {INSTITUTE_NAME}` + `apply_allowed: true`.
- Criteria parsed from each course's free-text `eligibility`
  (first `NN%` → `min_marks`; science/commerce/arts keywords → `required_streams`).
- Nothing parseable → `eligible: null` + counsellor message.

## 3. HR — part-time applications

- `job_applications.job_type ENUM('full_time','part_time') DEFAULT 'full_time'`.
- `POST /api/v1/customer/job-applications` accepts `job_type` (multipart field);
  `part_time` submits the resume for part-time job options.
- GET list/detail return `job_type`.

## 4. Booking — special instructions

- `requests.special_instructions VARCHAR(500) NULL`.
- `POST /api/v1/customer/requests` (booking mode) accepts optional `special_instructions`
  (≤500 chars, remarks/gate-code/site notes); returned in create + detail responses.

## 5. Notifications — vendor contact on assignment

- Admin vendor assign (`POST /admin/requests/:id/assign`): customer notification body now
  includes `Vendor contact: {phone}` (data.vendor_contact) so customer care can connect.
- Vendor technician assign (`POST /vendor/bookings/:id/assign`): customer now notified —
  `Technician {name} assigned. Vendor contact: {phone}`.

## 6. Vendor status (Phase B prep, migration `db/requirements_upgrade.js`)

- `vendors.status` ENUM + `blacklisted`.
- `vendors.consecutive_defaults`, `vendors.suspended_until`, `vendors.suspension_count`.
- Settings: `support_window_start=09:00`, `support_window_end=18:00`.

Migration: `node db/requirements_upgrade.js local|remote|both` (idempotent).
