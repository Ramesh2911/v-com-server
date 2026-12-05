# 👷 V-Com Vendor App - Field Technician API Specification

**Base URL**: `https://v-com-server.onrender.com/api/v1`  
**Authentication**: All requests require `Authorization: Bearer <accessToken>` header.

---

## 1. Authentication & Session (Login Only)

> ⚠️ **Important Business Rules for Field Technicians**:
> 1. **No Self-Registration**: Field Technicians **CANNOT** create an account or register themselves via the mobile app. All technicians are created and onboarded exclusively by their Service Provider / Vendor Admin (via `POST /vendor/technicians`).
> 2. **Login Only**: Technicians can only log in using their registered mobile number via OTP verification.
> 3. **Unregistered Numbers**: If an unregistered mobile number attempts to verify OTP with `client: "technician"`, the server returns `404 Not Found` with an instruction to contact their vendor administrator.

### 1.1 Send Login OTP
Sends a 6-digit OTP to the technician's mobile number.

- **Method**: `POST`
- **Endpoint**: `/auth/otp/send`
- **Headers**: `Content-Type: application/json`
- **Request Body**:
```json
{
  "phone": "9830123456"
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "OTP sent successfully to +91 9830123456",
  "data": {
    "phone": "9830123456",
    "expiresIn": 300,
    "devOtp": "123456"
  }
}
```
- **Response `400 Bad Request`**:
```json
{
  "success": false,
  "message": "Valid 10-digit mobile number is required"
}
```

---

### 1.2 Verify Login OTP
Verifies the OTP entered by the technician and returns authorization tokens.

- **Method**: `POST`
- **Endpoint**: `/auth/otp/verify`
- **Headers**: `Content-Type: application/json`
- **Request Body**:
```json
{
  "phone": "9830123456",
  "client": "technician",
  "code": "123456"
}
```

- **Response `200 OK` (Login Successful - Registered & Active Technician)**:
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": 14,
      "name": "Rakesh Sardar",
      "email": "rakesh.sardar@vcompartner.in",
      "phone": "9830123456",
      "user_type": "technician",
      "role_id": 15,
      "role_name": "Field Technician",
      "role_slug": "technician",
      "avatar": "https://v-com-server.onrender.com/uploads/technicians/14.jpg",
      "status": "active"
    },
    "technician": {
      "id": 5,
      "employee_code": "TECH-8921",
      "name": "Rakesh Sardar",
      "vendor_id": 1,
      "business_name": "SecureTech Solutions",
      "status": "active",
      "is_on_duty": true,
      "rating": 4.9
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "isNewUser": false
  }
}
```

- **Response `404 Not Found` (Unregistered Technician - Cannot Register)**:
```json
{
  "success": false,
  "message": "This mobile number is not registered as a field technician. Please contact your Service Provider / Vendor to add you to their team."
}
```

- **Response `403 Forbidden` (Pending / Inactive Technician Account)**:
```json
{
  "success": false,
  "message": "Your technician account has not been activated or approved yet. Please contact your Vendor Administrator.",
  "data": {
    "status": "pending"
  }
}
```

- **Response `400 Bad Request` (Invalid / Expired Code)**:
```json
{
  "success": false,
  "message": "Invalid or expired OTP code"
}
```

---

### 1.3 Refresh Access Token
Exchanges a valid refresh token for a fresh short-lived JWT access token.

- **Method**: `POST`
- **Endpoint**: `/auth/refresh`
- **Headers**: `Content-Type: application/json`
- **Request Body**:
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Access token refreshed successfully",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### 1.4 Logout
Invalidates the refresh token and terminates the technician's authenticated session.

- **Method**: `POST`
- **Endpoint**: `/auth/logout`
- **Headers**: `Content-Type: application/json`, `Authorization: Bearer <accessToken>`
- **Request Body**:
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

---

## 2. Technician Profile & Duty Status

### 2.1 Get Technician Profile
Returns personal details, assigned vendor name, rating, and duty status.

- **Method**: `GET`
- **Endpoint**: `/technician/profile`
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Technician profile retrieved",
  "data": {
    "id": 14,
    "name": "Rakesh Sardar",
   
    "Score":"98%",
    "phone": "+91 98301 23456",
    "email": "rakesh.sardar@vcompartner.in",
    "address": "12/B Bosepukur Road, Kasba, Kolkata - 700042",
    "photo": "https://v-com-server.onrender.com/uploads/technicians/14.jpg",
    "employee_code": "TECH-8921",
    "vendor": {
      "id": 1,
      "business_name": "SecureTech Solutions",
      "contact_phone": "+91 9609226651"
    },
    "is_on_duty": true,
    "rating": 4.9,
    "total_jobs_completed": 142,
   
  }
}
```

### 2.2 Toggle Duty Status (Online / Offline)
Used by the technician to go on-duty or off-duty for receiving field jobs.

- **Method**: `PUT`
- **Endpoint**: `/technician/status/duty`
- **Request Body**:
```json
{
  "is_on_duty": true
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Duty status updated to On-Duty",
  "data": {
    "is_on_duty": true
  }
}
```

### 2.3 Get Assigned Skills
- **Method**: `GET`
- **Endpoint**: `/technician/skills`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    { "id": 45, 
      "name": "AC Deep Cleaning & Gas Refill", 
      "category": "AC Service", 
      "level": "Expert" ,
      "Status":"Active",
      "Photo":"url"
    },
    { "id": 52, 
      "name": "Switchboard & Wiring Repair", 
      "category": "Electrical", 
      "level": "Skilled",
      "Status":"Active",
      "Photo":"url" 
    }
  ]
}
```

---

## 3. Attendance & Shifts (Calendar & Punch In/Out)

### 3.1 Get Attendance & Monthly Calendar Data
Returns technician info, today's punch status (time in/out), and the monthly records for the calendar grid.

- **Method**: `GET`
- **Endpoint**: `/technician/attendance`
- **Query Parameters**:
  - `month`: int (e.g. `11`)
  - `year`: int (e.g. `2026`)
- **Headers**:
  - `Authorization`: `Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Attendance records retrieved successfully",
  "data": {
    "technician": {
      "name": "Rahul Sharma",
      "avatar": "RS",
      "designation": "AC & Electrical Specialist",
      "employee_code": "#VCOM-4092",
      "is_verified": true
    },
    "today": {
      "date": "2026-11-09",
      "is_marked_today": true,
      "status_text": "Today: On Duty (Punched In)",
      "time_in": "09:15:00",
      "time_out": null,
      "is_punched_in": true,
      "is_punched_out": false
    },
    "month": 11,
    "year": 2026,
    "month_name": "November",
    "total_days_joined": 8,
    "summary_text": "You've joined 8 days this month",
    "attended_days": ["2026-11-01", "2026-11-02"],
    "records": [
      { "date": "2026-11-09", "status": "present", "time_in": "09:15:00", "time_out": null },
      { "date": "2026-11-08", "status": "present", "time_in": "10:02:00", "time_out": "18:30:00" }
    ]
  }
}
```
- **`today.status_text` values**:
  - `Today: Not Marked Yet (Duty Pending)` — not punched in yet
  - `Today: On Duty (Punched In)` — punched in, not yet out
  - `Today: Punched Out (Duty Ended)` — punch out done
  - `Today: Attendance Marked & Active` — legacy row without punch times

> **UI Mapping Guide (`technician_attendance_screen.dart`)**:
> - **Top Greeting Card**: Displays technician `name` (`"Rahul Sharma"`), `designation` & `employee_code`, status dot (green when `is_punched_in && !is_punched_out`), and `status_text`.
> - **Punch times**: show `today.time_in` / `today.time_out` (`"HH:MM:SS"` or null).
> - **Calendar Grid**: Days in `attended_days` get green circular badges; per-day `records[]` gives each day's `time_in`/`time_out`.
> - **Action Button**: `is_punched_in === false` → **"Punch In"**; `is_punched_in && !is_punched_out` → **"Punch Out"**; both true → disabled "Duty Completed".

---

### 3.2 Punch In / Punch Out (Clock in/out)
Marks the technician's attendance for the day. First call punches in; a follow-up call punches out.

- **Method**: `POST`
- **Endpoint**: `/technician/attendance`
- **Headers**:
  - `Content-Type`: `application/json`
  - `Authorization`: `Bearer <accessToken>`
- **Request Body (punch in)**:
```json
{
  "action": "in",
  "date": "2026-11-09"
}
```
- **Response `201 Created` (punch in)**:
```json
{
  "success": true,
  "message": "Attendance marked successfully! Duty activated for today.",
  "data": {
    "date": "2026-11-09",
    "action": "in",
    "is_marked_today": true,
    "total_days_joined": 9,
    "status": "present",
    "status_text": "Today: Attendance Marked & Active",
    "time_in": "09:15:00",
    "time_out": null,
    "is_punched_in": true,
    "is_punched_out": false
  }
}
```
- **Request Body (punch out)**:
```json
{
  "action": "out",
  "date": "2026-11-09"
}
```
- **Response `200 OK` (punch out)**:
```json
{
  "success": true,
  "message": "Punched out successfully. Duty ended.",
  "data": {
    "date": "2026-11-09",
    "action": "out",
    "is_marked_today": true,
    "total_days_joined": 9,
    "status": "present",
    "status_text": "Today: Punched Out (Duty Ended)",
    "time_in": "09:15:00",
    "time_out": "18:30:00",
    "is_punched_in": true,
    "is_punched_out": true
  }
}
```
- **`action` omitted** → toggle: punches in when not yet punched in, punches out when punched in and not yet out.
- **Side effects**: punch in sets `technicians.is_online = 1`; punch out sets `is_online = 0`.
- **Response `400 Bad Request`**:
  - `{"message": "Attendance already marked for today (2026-11-09)"}` — punch in again
  - `{"message": "Already punched out today (2026-11-09)"}` — punch out twice
  - `{"message": "Punch in first"}` — punch out with no attendance row
  - `{"message": "action must be 'in' or 'out'"}` — invalid action

---

## 4. Technician Dashboard

### 4.1 Get Daily Summary & Active Job
Returns current active task, today's earnings, and performance metrics.

- **Method**: `GET`
- **Endpoint**: `/technician/dashboard`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "is_on_duty": true,
    "today_earnings": 1850.00,
    "today_completed_jobs": 4,
    "pending_tasks": 2,
    "active_job": {
      "id": "VC-8891",
      "service": "AC Deep Cleaning & Gas Refill",
      "category": "AC Service",
      "status": "on_the_way",
      "customer_name": "Anirban Mukherjee",
      "customer_phone": "+91 98301 23456",
      "address": "Flat 4B, Silver Oak Heights, Salt Lake Sector 2, Kolkata - 700091",
      "distance": "2.4 km away",
      "customer_lat": 22.5890,
      "customer_lng": 88.4110,
      "scheduled_time": "Today, 4:30 PM",
      "amount": 1299.00,
      "is_urgent": true,
      "customer_otp": "4826",
      "instructions": "Please wear shoe covers. AC unit in master bedroom."
    },
    "weekly_chart": [
      { "day": "Mon", "amount": 1200, "jobs": 3, "ratio": 0.50 },
      { "day": "Tue", "amount": 1650, "jobs": 4, "ratio": 0.68 },
      { "day": "Wed", "amount": 950,  "jobs": 2, "ratio": 0.39 },
      { "day": "Thu", "amount": 1850, "jobs": 4, "ratio": 0.77 },
      { "day": "Fri", "amount": 2100, "jobs": 5, "ratio": 0.87 },
      { "day": "Sat", "amount": 2400, "jobs": 6, "ratio": 1.0, "is_highest": true },
      { "day": "Sun", "amount": 1850, "jobs": 4, "ratio": 0.77 }
    ]
  }
}
```

---

## 5. Jobs & Task Management

### 5.1 Get Assigned Jobs
Lists jobs filtered by status tabs (`assigned`, `ongoing`, `completed`).

- **Method**: `GET`
- **Endpoint**: `/technician/jobs`
- **Query Parameters**: `status` (`assigned` | `ongoing` | `completed`)
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "VC-8891",
      "service": "AC Deep Cleaning & Gas Refill",
      "category": "AC Service",
      "status": "ongoing",
      "sub_status": "on_the_way",
      "customer_name": "Anirban Mukherjee",
      "customer_phone": "+91 98301 23456",
      "address": "Salt Lake Sector 2, Kolkata",
      "distance": "2.4 km",
      "time": "Today, 4:30 PM",
      "amount": 1299.00,
      "is_urgent": true
    },
    {
      "id": "VC-8895",
      "service": "Switchboard & Fan Repair",
      "category": "Electrical",
      "status": "assigned",
      "sub_status": "assigned",
      "customer_name": "Priya Sen",
      "customer_phone": "+91 94330 98765",
      "address": "New Town Action Area 1, Kolkata",
      "distance": "4.1 km",
      "time": "Today, 6:00 PM",
      "amount": 650.00,
      "is_urgent": false
    }
  ]
}
```

### 5.2 Get Job Details
- **Method**: `GET`
- **Endpoint**: `/technician/jobs/{id}`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "id": "VC-8891",
    "service": "AC Deep Cleaning & Gas Refill",
    "category": "AC Service",
    "status": "on_the_way",
    "amount": 1299.00,
    "payment_mode": "Online",
    "is_urgent": true,
    "customer": {
      "name": "Anirban Mukherjee",
      "phone": "+91 98301 23456",
      "address": "Flat 4B, Silver Oak Heights, Salt Lake Sector 2, Kolkata - 700091",
      "latitude": 22.5890,
      "longitude": 88.4110
    },
    "customer_otp": "4826",
    "notes": "Please wear shoe covers. AC unit in master bedroom.",
    "service_items": [
      { "name": "AC Deep Jet Cleaning (Split 1.5T)", "qty": 1, "price": 899.00 },
      { "name": "R32 Gas Top-up", "qty": 1, "price": 400.00 }
    ],
    "timeline": [
      { "step": "Job Assigned", "time": "15:00", "is_done": true },
      { "step": "On The Way", "time": "16:05", "is_done": true },
      { "step": "Reached Location", "time": null, "is_done": false },
      { "step": "Service In Progress", "time": null, "is_done": false },
      { "step": "Job Completed", "time": null, "is_done": false }
    ]
  }
}
```

### 5.3 Update Job Status Timeline
Updates status step as technician moves towards completion.

- **Method**: `PUT`
- **Endpoint**: `/technician/jobs/{id}/status`
- **Request Body**:
```json
{
  "status": "reached" // "on_the_way" | "reached" | "started"
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Job status updated to reached",
  "data": {
    "id": "VC-8891",
    "status": "reached"
  }
}
```

### 5.4 Verify Customer Start OTP
Validates the customer-provided 4-digit OTP before beginning work.

- **Method**: `POST`
- **Endpoint**: `/technician/jobs/{id}/verify-otp`
- **Request Body**:
```json
{
  "otp": "4826"
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "OTP verified successfully. Work can now be started.",
  "data": {
    "id": "VC-8891",
    "is_otp_verified": true,
    "status": "in_progress"
  }
}
```

### 5.5 Complete Job (With Proof Photos)
Submits final before/after photos and payment confirmation to complete the task.

- **Method**: `POST`
- **Endpoint**: `/technician/jobs/{id}/complete`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `completion_notes`: string (Optional)
  - `extra_parts_cost`: float (Optional, e.g. `150.00`)
  - `payment_collected`: boolean (True if COD collected)
- **Files**:
  - `before_photo`: binary image (Required)
  - `after_photo`: binary image (Required)
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Job completed successfully! Commission credited.",
  "data": {
    "id": "VC-8891",
    "status": "completed",
    "earned_commission": 350.00,
    "completion_time": "2026-11-13 17:45:00"
  }
}
```

---

## 6. Live GPS Location Tracking

### 6.1 Push Realtime Location
Periodically sends live GPS coordinates so customers and vendor admins can track the technician's arrival route on the map.

- **Method**: `POST`
- **Endpoint**: `/technician/location/update`
- **Request Body**:
```json
{
  "latitude": 22.58914,
  "longitude": 88.41125,
  "heading": 182.5,
  "speed": 24.0,
  "active_job_id": "VC-8891"
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Location updated"
}
```

---

## 7. Earnings & Commission

### 7.1 Get Earnings Overview & Analytics (With Smooth Wave Trend & Donut Share Charts)
Returns data matching `technician_earnings_screen.dart` including Hero Net Earnings, Digital Wallet vs Cash in Hand, and both interactive chart modes (Trend & Donut Share).

- **Method**: `GET`
- **Endpoint**: `/technician/earnings`
- **Query Parameters**:
  - `period`: `today` (default) | `this_week` | `this_month`
- **Headers**:
  - `Authorization`: `Bearer <accessToken>`
- **Response `200 OK` (Period: `today`)**:
```json
{
  "success": true,
  "message": "Earnings details retrieved successfully",
  "data": {
    "period": "today",
    "hero_card": {
      "total_amount": "₹1,850",
      "currency": "INR",
      "growth_percentage": "+18.4%",
      "completed_tasks": "3 Jobs",
      "average_per_job": "₹617"
    },
    "cash_vs_digital": {
      "digital_wallet": {
        "label": "Digital Wallet",
        "amount": "₹3,240",
        "subtext": "Online Paid"
      },
      "cash_in_hand": {
        "label": "Cash In Hand",
        "amount": "₹1,299",
        "subtext": "Cash Collected"
      }
    },
    "analytics": {
      "trend_chart": {
        "title": "Earnings Analytics",
        "subtitle": "Growth trajectory & sources",
        "growth_badge": "+24.8% growth",
        "active_index": 3,
        "points": [
          { "label": "10 AM", "amount": 350.0, "formatted": "₹350" },
          { "label": "1 PM", "amount": 780.0, "formatted": "₹780" },
          { "label": "4 PM", "amount": 1240.0, "formatted": "₹1,240" },
          { "label": "7 PM", "amount": 1850.0, "formatted": "₹1,850" },
          { "label": "10 PM", "amount": 1850.0, "formatted": "₹1,850" }
        ]
      },
      "donut_share": {
        "total_amount": "₹1,850",
        "portions": [
          {
            "title": "Commission",
            "percentage": "75%",
            "amount": "₹1,440",
            "ratio": 0.75,
            "color": "#0066FF"
          },
          {
            "title": "Fuel Allowance",
            "percentage": "15%",
            "amount": "₹260",
            "ratio": 0.15,
            "color": "#10B981"
          },
          {
            "title": "Customer Tips",
            "percentage": "10%",
            "amount": "₹150",
            "ratio": 0.10,
            "color": "#F59E0B"
          }
        ]
      }
    }
  }
}
```

> **UI Mapping Guide (`technician_earnings_screen.dart`)**:
> - **Period Selector Filter**: `Today`, `This Week`, `This Month`.
> - **Earnings Hero Card**:
>   - Net Earnings: `hero_card.total_amount` (`"₹1,850"`).
>   - Growth Badge: `hero_card.growth_percentage` (`"+18.4%"`).
>   - Bottom Metrics: `hero_card.completed_tasks` (`"3 Jobs"`) and `hero_card.average_per_job` (`"₹617"`).
> - **Cash vs Digital Card**:
>   - Digital Wallet: `cash_vs_digital.digital_wallet.amount` (`"₹3,240"`).
>   - Cash In Hand: `cash_vs_digital.cash_in_hand.amount` (`"₹1,299"`).
> - **Earnings Analytics (Chart Switcher)**:
>   - **📈 Trend Mode**: Renders the custom smooth wave curve area chart from `points` with selectable hour/day points.
>   - **🍩 Share Mode**: Renders the multi-colored donut ring with center total (`"₹1,850"`) and 3 legend breakdown rows (Commission 75%, Fuel Allowance 15%, Customer Tips 10%).

---

### 7.2 Get Recent Job Earnings List
Returns the itemized history of settlements and earnings from completed jobs, filtered by time period (`today`, `this_week`, `this_month`).

- **Method**: `GET`
- **Endpoint**: `/technician/earnings/history`
- **Query Parameters**:
  - `period`: `today` (default) | `this_week` | `this_month`
- **Headers**:
  - `Authorization`: `Bearer <accessToken>`
- **Response `200 OK` (Period: `today`)**:
```json
{
  "success": true,
  "message": "Recent job earnings retrieved",
  "data": {
    "period": "today",
    "total_jobs": 4,
    "total_payout": "₹3,160",
    "payout_history": [
      {
        "id": "#VC-8891",
        "service": "AC Deep Cleaning & Gas Refill",
        "customer": "Anirban Mukherjee",
        "date": "Today, 5:15 PM",
        "amount": "₹1,040",
        "mode": "Online Paid",
        "status": "Received"
      },
      {
        "id": "#VC-8874",
        "service": "Split AC Water Leakage Repair",
        "customer": "Sunita Ghosh",
        "date": "Yesterday, 3:45 PM",
        "amount": "₹760",
        "mode": "Cash Collected",
        "status": "Cash Collected"
      },
      {
        "id": "#VC-8869",
        "service": "Full House MCB Tripping Diagnostic",
        "customer": "Kaushik Banerjee",
        "date": "07 Nov 2026",
        "amount": "₹880",
        "mode": "Online Paid",
        "status": "Received"
      },
      {
        "id": "#VC-8840",
        "service": "Ceiling Fan Installation & Wiring",
        "customer": "Ramesh Saha",
        "date": "06 Nov 2026",
        "amount": "₹480",
        "mode": "Online Paid",
        "status": "Received"
      }
    ]
  }
}
```

---

## 8. Safety Guidelines & Chat Support

### 8.1 Get Safety Guidelines
- **Method**: `GET`
- **Endpoint**: `/technician/safety-guidelines`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "title": "Electrical Safety",
      "rules": [
        "Always turn off the main circuit breaker before inspection.",
        "Wear rubber insulated gloves and safety boots."
      ]
    },
    {
      "title": "Customer Etiquette",
      "rules": [
        "Always wear shoe covers upon entering homes.",
        "Verify customer OTP before disassembling any unit."
      ]
    }
  ]
}
```

### 8.2 Send Message to Vendor Admin / Support
- **Method**: `POST`
- **Endpoint**: `/technician/support/messages`
- **Request Body**:
```json
{
  "message": "Customer is requesting an extra gas top-up for AC unit #VC-8891.",
  "job_id": "VC-8891"
}
```
- **Response `201 Created`**:
```json
{
  "success": true,
  "message": "Message sent to Admin",
  "data": {
    "message_id": 9812,
    "sent_at": "2026-11-13 16:40:12"
  }
}
```
