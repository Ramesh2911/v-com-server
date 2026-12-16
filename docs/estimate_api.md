# Site-Estimate (Professional Service) API

Technician site visit → line-item cost estimate → admin markup % → customer approve/reject.
Extends the existing `quotations` module (`source = 'site_visit'`); the vendor direct quotation flow is unchanged.

## Lifecycle

```
technician marks site visit            technician submits estimate          admin applies markup           customer decides
POST /technician/jobs/{id}/site-visit  POST /technician/estimates           POST /admin/quotations/{id}/markup   POST /customer/quotations/{id}/decision
        │                                      │                                    │                              │
        ▼                                      ▼                                    ▼                              ├─ accepted → quotation accepted, request approved,
  jobs.site_visited_at = NOW()          quotation status = pending_admin     status = pending_customer          │            open job linked (quotation_id + amount)
                                                                               (subtotal + markup before GST)   └─ rejected → quotation rejected,
                                                                                                                  request CANCELLED (site_visit source)
```

- Supersede rule: a newer site estimate (submit or markup send) rejects competing `pending_admin` / `pending_customer` site estimates on the same request.
- Vendor direct quotations (`source = 'vendor_direct'`) keep the old behaviour: reject → request back to `assigned`.

## Math (locked)

```
markup_amount = subtotal × markup_percent / 100
tax_amount    = (subtotal + markup_amount) × tax_rate / 100
total_amount  = subtotal + markup_amount + tax_amount − discount
```

`base_amount` = technician's total (subtotal + tax − discount, markup 0) snapshot at submission.
Default markup: setting `estimate_markup_default_percent` (seeded `15`).

## Statuses

| Status | Set by | Meaning |
|---|---|---|
| `pending_admin` | technician submit | waiting for admin markup |
| `pending_customer` | admin markup | customer sees final amount, can decide |
| `accepted` / `rejected` / `clarified` | customer or admin review | decided |
| `withdrawn` | technician | withdrawn before markup |

Request status after customer decision: accepted → `approved`; rejected (site_visit) → `cancelled` (closed_at set).

## Endpoints

### Technician (auth, technician account required)

| Method | Path | Notes |
|---|---|---|
| POST | `/technician/jobs/{id}/site-visit` | idempotent; job stage must not be completed/cancelled; job detail then returns `site_visited_at` + `site_estimate` |
| POST | `/technician/estimates` | body: `request_id`, `items[{item_name, quantity?, rate, unit?, description?}]`, `tax_rate?`, `discount?`, `notes?`, `valid_until?`. Requires: request assigned to this technician, request not completed/closed/cancelled, job with `site_visited_at` |
| GET | `/technician/estimates?status=` | own estimates (with items) |
| GET | `/technician/estimates/{id}` | id or ticket_no, own only |
| POST | `/technician/estimates/{id}/withdraw` | only while `pending_admin` |

### Admin (permission `quotations.view` / `quotations.manage`)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/quotations?status=&source=&technician_id=&vendor_id=&request_id=&search=&page=&limit=` | rows now include `source`, `technician_id`, `technician_name`, `base_amount`, `markup_percent`, `markup_amount` |
| POST | `/admin/quotations/{id}/markup` | body: `markup_percent` (0–1000). Only `source=site_visit` and status `pending_admin`/`pending_customer`. Sets `pending_customer`, notifies customer/vendor/technician, history note |
| POST | `/admin/quotations/{id}/review` | unchanged; competing rejection now also covers `pending_admin`/`pending_customer` |

### Customer (auth)

| Method | Path | Notes |
|---|---|---|
| GET | `/customer/quotations` | now includes `technician_name`, markup fields |
| POST | `/customer/quotations/{id}/decision` | decision `accepted` \| `rejected` \| `clarification_requested`; allowed while status `pending`, `pending_customer`, `clarification_requested`. Accept: request → `approved`, open job linked, competing estimates rejected. Reject + `source=site_visit`: request → `cancelled` + `closed_at` |

## Schema changes (`db/site_estimate_upgrade.js`)

- `quotations`: `source ENUM('vendor_direct','site_visit') DEFAULT 'vendor_direct'`, `technician_id` (FK → technicians, `idx_q_tech`), `site_visit_at`, `base_amount`, `markup_percent`, `markup_amount`; status enum + `pending_admin`, `pending_customer`.
- `jobs`: `site_visited_at DATETIME NULL`.
- `settings`: `estimate_markup_default_percent = 15` (group `quotes`).

## Permissions / notifications

- Staff notify on submit: `staffWithPermission('quotations.manage')`.
- Events: `quotation_submitted` (customer, on markup send), `quotation_decision` (vendor, on decision). Technician notified directly on markup send and on decision.
- Audit: `estimate.create`, `estimate.markup`, `estimate.withdraw`.
