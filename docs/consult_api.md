# Consult a Doctor — API Contract (SOS special service)

Base URL: `https://v-com-server.onrender.com/api/v1/`
Auth: Bearer JWT (accessToken) unless marked public. Admin endpoints need permissions `doctors.view` / `doctors.manage`.

**Service window (IST):** daily `20:00–23:00`; Sunday full day `08:00–23:00` (settings: `doctor_window_*`, `doctor_sunday_*`).
**Fee:** base `doctor_fee_base` (400) + GST `doctor_gst_percent` (18%) = **₹472 total** (settings-driven).

---

## 1. GET `/consult/config` (public)

```json
{
  "success": true, "message": "Consult config fetched",
  "data": {
    "fee": { "base": 400, "gst_percent": 18, "gst": 72, "total": 472 },
    "window": { "start": "20:00", "end": "23:00", "sunday_mode": "full", "sunday_start": "08:00", "sunday_end": "23:00" },
    "disclaimer": "This service is a doctor-contact facilitation service, not an emergency response. For immediate medical emergencies, contact 112 or visit the nearest hospital.",
    "closed_message": "Please contact nearby hospitals or doctors for your emergency. This service is available only after 8 PM.",
    "is_open_now": false,
    "current_time": "16:54:23",
    "current_weekday": 1
  }
}
```

Use `is_open_now` + `closed_message` on the intro screen. `disclaimer` is always shown.

## 2. GET `/consult/doctors` (public, auth optional)

Query: `q`, `specialisation`, `location`, `online_only=1`, `page`, `limit`.

```json
{
  "success": true, "message": "Doctors fetched",
  "data": {
    "items": [ {
      "id": 1, "name": "Dr. Ramesh Kumar", "photo_url": null,
      "specialisation": "General Physician", "qualifications": "MBBS, MD",
      "experience_years": 15, "affiliation": "City Care Hospital",
      "languages": ["English", "Hindi"], "locations": ["Bengaluru", "Mysuru"],
      "phone": "987XXXX210", "phone_masked": "987XXXX210",
      "rating_avg": 4.8, "rating_count": 120,
      "is_online": true, "is_active": true,
      "call_unlocked": false, "is_available_now": true,
      "available_days": null, "available_from": null, "available_to": null
    } ],
    "specialisations": ["Cardiologist", "Dermatologist", "General Physician"],
    "is_open_now": true,
    "pagination": { "total": 8, "page": 1, "limit": 20, "totalPages": 1, "hasNext": false, "hasPrev": false }
  }
}
```

- `call_unlocked`: true → user paid for this doctor (full `phone` returned when true).
- `is_available_now`: doctor's effective window (per-doctor override or global).

## 3. GET `/consult/doctors/:id` (public, auth optional)

Same item shape + `service_open_now` (global gate).

## 4. POST `/consult/payments/order` (auth)

Body: `{ "doctor_id": 1 }` → creates Cashfree order + pending payment row.

```json
{ "success": true, "message": "Payment order created", "data": {
  "payment_id": 1,
  "order_id": "order_109349313NUdtI0NQCFZSfifFJAwSBC1xKr",
  "payment_session_id": "session_dTYn4...",
  "base_amount": 400, "gst_amount": 72, "total_amount": 472, "gst_percent": 18,
  "doctor": { "id": 1, "name": "Dr. Ramesh Kumar" } } }
```

Errors: `403` service closed / doctor unavailable; `400` doctor offline; `409` already unlocked; `401` no/invalid token.

**App flow:** take `payment_session_id` → `CashfreePGSDK.doPayment({payment_session_id, order_id})` → on callback call verify.

## 5. POST `/consult/payments/verify` (auth)

Body: `{ "order_id": "order_..." }` → server checks Cashfree order status (idempotent).

- Paid: `{ "status": "paid", "call_unlocked": true, "doctor_id": 1, "order_id": "..." }`
- Not completed: `{ "status": "pending", "call_unlocked": false, ... }`
- Failed/expired: `{ "status": "failed" | "expired", "call_unlocked": false, ... }`

## 6. POST `/consult/payments/webhook` (public)

Cashfree `notify_url` backup — `x-webhook-signature` verified when `CASHFREE_WEBHOOK_PUBLIC_KEY` set.

---

## Admin (web panel)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/admin/doctors` | doctors.view | `q`, `specialisation`, `active` filters |
| POST | `/admin/doctors` | doctors.manage | required: name, specialisation, qualifications, phone |
| GET | `/admin/doctors/:id` | doctors.view | |
| PUT | `/admin/doctors/:id` | doctors.manage | partial update |
| PATCH | `/admin/doctors/:id/status` | doctors.manage | `{ is_online: 1\|0 }` Go Online/Offline |
| PATCH | `/admin/doctors/:id/availability` | doctors.manage | `{ available_days: "1,2,3", available_from: "20:00", available_to: "23:00" }` |
| DELETE | `/admin/doctors/:id` | doctors.manage | soft delete (`is_active=0`) |
| GET | `/admin/doctors/payments` | doctors.view | `status`, `doctor_id`, `user_id` filters |

## Settings (admin → settings)

`doctor_fee_base`, `doctor_gst_percent`, `doctor_window_start`, `doctor_window_end`, `doctor_sunday_mode` (`full`|`evening`), `doctor_sunday_start`, `doctor_sunday_end`, `doctor_disclaimer`, `doctor_closed_message`.
