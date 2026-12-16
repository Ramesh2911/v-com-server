# Work-Time Tracking API (technician)

Running work timer with break support: break time is excluded from the active work duration.

## Model

Work window starts at **OTP verification** (`jobs.started_at`, set by `POST /technician/jobs/{id}/verify-otp`) and ends at **job completion** (`jobs.completed_at`).

| Column | Meaning |
|---|---|
| `jobs.started_at` | work start (existing, unchanged) |
| `jobs.break_seconds` | total completed break seconds |
| `jobs.break_started_at` | running break (NULL = working / not started) |
| `jobs.completed_at` | work end (existing, unchanged) |

```
active_seconds = (completed_at ?? NOW()) − started_at − break_seconds
                 − (on break AND not completed ? NOW() − break_started_at : 0)
```

- **Working:** `active_seconds` ticks every second (client computes locally from the `server_time` anchor).
- **On break:** frozen — elapsed break seconds are not counted.
- **Completed:** frozen final value; an open break is auto-folded into `break_seconds` by `POST /technician/jobs/{id}/complete`.

## Endpoints

### `POST /technician/jobs/{id}/break`

Pause/resume the work timer. Requires `requireTechnician` (own job), work started, job not `completed`/`cancelled`.

Body: `{ "action": "start" | "end" }`

| Case | Result |
|---|---|
| `start` while working | `break_started_at = NOW()`, history note `Break started`, `{ on_break: true }` |
| `start` while already on break | 400 `Already on break` |
| `end` while on break | `break_seconds += TIMESTAMPDIFF(SECOND, break_started_at, NOW())`, `break_started_at = NULL`, history note `Break ended`, `{ on_break: false, break_seconds }` |
| `end` while working | 400 `Not on break` |
| work not started | 400 `Work has not started yet` |
| job completed/cancelled | 400 |

### `GET /technician/jobs/{id}` — `work` field

`null` until work starts; afterwards:

```json
{
  "started_at": "16 Dec 2026, 2:08 PM",
  "ended_at": null,
  "active_seconds": 341,
  "break_seconds": 125,
  "on_break": false,
  "break_started_at": null,
  "server_time": "2026-12-16 08:38:43"
}
```

`ended_at` non-null ⇒ completed (frozen). `on_break: true` ⇒ `active_seconds` frozen; show a Resume button.

## Notes

- Breaks are only allowed **after OTP start and before completion** (not during on-the-way/reached).
- Migration: `db/worktime_upgrade.js` (idempotent, `local|remote|both`).
- Local smoke: `se_worktime.js` 22/22 (freeze on break, growth after resume, 400 guards, complete-fold, regressions).
