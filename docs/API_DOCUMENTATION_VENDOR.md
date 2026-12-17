# 🛠️ V-Com Vendor App - Admin Technician (Vendor) API Specification

**Base URL**: `https://v-com-server.onrender.com/api/v1`  
**Authentication**: All endpoints require `Authorization: Bearer <accessToken>` header unless specified as public.

---

## 1. Authentication & Session (Overview)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/auth/otp/send` | Send OTP to mobile number |
| `POST` | `/auth/otp/verify` | Verify OTP and return `accessToken` or `verifyToken` |
| `POST` | `/auth/register` | Multipart vendor registration with 5 KYC documents |
| `POST` | `/auth/refresh` | Refresh expired access token |
| `POST` | `/auth/logout` | Invalidate refresh token and logout |

---

## 2. Vendor Profile & Duty Status

### 2.1 Get Vendor Profile
Retrieves the logged-in vendor's business profile and current verification status.

- **Method**: `GET`
- **Endpoint**: `/vendor/profile`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Vendor profile retrieved",
  "data": {
    "id": 1,
    "user_id": 8,
    "business_name": "SecureTech Solutions",
    "owner_name": "Rakesh Sardar",
    "phone": "9609226651",
    "email": "vendor@vcom.com",
    "address": "Salt Lake Sector 2, Kolkata - 700091",
    "city": "Kolkata",
    "state": "West Bengal",
    "pincode": "700091",
    "gst_no": "19AAAAA0000A1Z5",
    "photo": "https://v-com-server.onrender.com/uploads/vendors/photo.jpg",
    "status": "approved",
    "is_online": true,
    "rating": 4.8,
    "total_ratings": 128,
    "created_at": "2026-11-01 10:00:00"
  }
}
```

### 2.2 Update Vendor Profile
Updates business name, address, contact person, or notification settings.

- **Method**: `PUT`
- **Endpoint**: `/vendor/profile`
- **Headers**: `Content-Type: application/json`, `Authorization: Bearer <accessToken>`
- **Request Body**:
```json
{
  "business_name": "SecureTech Solutions Private Limited",
  "address": "Plot 12, Salt Lake Sector 2, Kolkata - 700091",
  "email": "contact@securetech.in",
  "Photo":null //(optional)
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": { ... }
}
```

### 2.3 Toggle Online / Offline Status
Controls whether the vendor is currently accepting incoming booking requests.

- **Method**: `PUT`
- **Endpoint**: `/vendor/status/toggle`
- **Headers**: `Content-Type: application/json`, `Authorization: Bearer <accessToken>`
- **Request Body**:
```json
{
  "is_online": true
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Vendor status set to Online",
  "data": {
    "is_online": true
  }
}
```

---

## 3. Dashboard & Analytics

### 3.1 Get Unified Dashboard Data (Single API)
Returns all data required to render the entire Home / Dashboard screen in a single request:
1. **Top Blue Strip**: Today's Earnings & Jobs Done
2. **Performance Overview Grid (4 Cards)**: Total Earnings, Active Bookings, Technicians, Vendor Rating
3. **Weekly Revenue Pulse**: Interactive 7-day mini bar chart
4. **Incoming Requests**: Real-time list of pending bookings waiting for vendor action (Approve / Reject)

- **Method**: `GET`
- **Endpoint**: `/vendor/dashboard`
- **Headers**:
  - `Authorization`: `Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Dashboard data retrieved successfully",
  "data": {
    "is_online": true,
    "stats": {
      "today_earnings": {
        "amount": "₹3,450.00",
        "jobs_done": 4,
        "display_text": "• 4 Jobs Done"
      },
      "total_earnings": {
        "amount": "₹28,450",
        "growth": "+18% this week"
      },
      "active_bookings": {
        "count": 6,
        "display_text": "6 Orders",
        "awaiting_dispatch": 2,
        "subtitle": "2 awaiting dispatch"
      },
      "technicians": {
        "active_count": 5,
        "display_text": "5 Active",
        "on_duty": 1,
        "subtitle": "1 on service duty"
      },
      "vendor_rating": {
        "rating": 4.9,
        "display_text": "4.9 ★",
        "reviews_count": 142,
        "subtitle": "Based on 142 reviews"
      }
    },
    "revenue_chart": {
      "title": "Weekly Revenue Pulse",
      "total_earned": "₹28,450",
      "subtitle": "₹28,450 earned this week",
      "growth_badge": "+22% vs Last Week",
      "selected_day": "Sat",
      "chart": [
        { "day": "Mon", "amount": "₹3,200", "ratio": 0.52, "is_highest": false },
        { "day": "Tue", "amount": "₹4,100", "ratio": 0.65, "is_highest": false },
        { "day": "Wed", "amount": "₹2,800", "ratio": 0.44, "is_highest": false },
        { "day": "Thu", "amount": "₹4,600", "ratio": 0.74, "is_highest": false },
        { "day": "Fri", "amount": "₹5,300", "ratio": 0.85, "is_highest": false },
        { "day": "Sat", "amount": "₹6,250", "ratio": 1.0, "is_highest": true },
        { "day": "Sun", "amount": "₹4,800", "ratio": 0.76, "is_highest": false }
      ]
    },
    "incoming_requests": [
      {
        "id": "#VC-8891",
        "service": "AC Deep Cleaning & Gas Refill",
        "category": "AC Service",
        "customer": "Anirban Mukherjee",
        "phone": "+91 98301 23456",
        "address": "Salt Lake Sector 2, Kolkata - 700091",
        "time": "Today, 4:30 PM",
        "amount": "₹1,299",
        "status": "Pending",
        "technician": "Unassigned",
      
      },
      {
        "id": "#VC-8899",
        "service": "Water Purifier Filter Change",
        "category": "Appliance",
        "customer": "Rajesh Ghosh",
        "phone": "+91 98311 99887",
        "address": "Behala Chowrasta, South Kolkata",
        "time": "Today, 6:00 PM",
        "amount": "₹899",
        "status": "Pending",
        "technician": "Unassigned",
    
      }
    ]
  }
}
```

> **UI Mapping Guide (`home_screen.dart`)**:
> - **`is_online`**: Controls the top Online/Offline toggle switch.
> - **`stats.today_earnings`**: Top blue banner (`amount: "₹3,450.00"`, `jobs_done: 4`).
> - **`stats.total_earnings`**: Grid card 1 (`amount: "₹28,450"`, `growth: "+18% this week"`).
> - **`stats.active_bookings`**: Grid card 2 (`display_text: "6 Orders"`, `subtitle: "2 awaiting dispatch"`).
> - **`stats.technicians`**: Grid card 3 (`display_text: "5 Active"`, `subtitle: "1 on service duty"`).
> - **`stats.vendor_rating`**: Grid card 4 (`display_text: "4.9 ★"`, `subtitle: "Based on 142 reviews"`).
> - **`revenue_chart`**: 7-bar mini chart with heights determined by `ratio`, `is_highest` on peak day (Sat), and amount tooltip.
> - **`incoming_requests`**: List of pending cards directly under "Incoming Requests" with Call, Reject, and Approve buttons. Clicking the card opens `BookingDetailsScreen`.

---

## 4. Bookings Management

### 4.1 Get Bookings List
Lists bookings with pagination and status filters matching the app's tabs.

- **Method**: `GET`
- **Endpoint**: `/vendor/bookings`
- **Query Parameters**:
  - `status`: `all` | `pending` | `accepted` | `in_progress` | `completed` | `cancelled`
  - `page`: int (default `1`)
  - `limit`: int (default `20`)
  - `search`: string (optional, searches ID / customer / address)
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Bookings retrieved",
  "data": {
    "total": 48,
    "page": 1,
    "limit": 20,
    "bookings": [
      {
        "id": "VC-8891",
        "service": "AC Deep Cleaning & Gas Refill",
        "category_id": 45,
        "category_name": "AC Service",
        "customer_name": "Anirban Mukherjee",
        "customer_phone": "+91 98301 23456",
        "address": "Flat 4B, Silver Oak Heights, Salt Lake Sector 2, Kolkata - 700091",
        "scheduled_time": "2026-11-13T16:30:00Z",
        "display_time": "Today, 4:30 PM",
        "amount": 1299.00,
        "payment_status": "Paid (Online)",
        "status": "pending",
        "technician": null
      },
      {
        "id": "VC-8895",
        "service": "Switchboard & Fan Repair",
        "category_id": 52,
        "category_name": "Electrical",
        "customer_name": "Priya Sen",
        "customer_phone": "+91 94330 98765",
        "address": "New Town Action Area 1, Kolkata",
        "scheduled_time": "2026-11-14T11:00:00Z",
        "display_time": "Tomorrow, 11:00 AM",
        "amount": 650.00,
        "payment_status": "COD",
        "status": "in_progress",
        "is_urgent": false,
        "technician": {
          "id": 14,
          "name": "Amit Das",
          "phone": "+91 98301 54321",
          "photo": "https://placehold.co/200"
        }
      }
    ]
  }
}
```

### 4.2 Get Booking Details
- **Method**: `GET`
- **Endpoint**: `/vendor/bookings/{id}`
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Booking details retrieved successfully",
  "data": {
    "id": "#VC-8895",
    "service": "Switchboard & Fan Repair",
    "category": "Electrical",
    "customer": "Priya Sen",
    "phone": "+91 94330 98765",
    "address": "New Town Action Area 1, Kolkata",
    "time": "Tomorrow, 11:00 AM",
    "amount": "₹650",
    "status": "Accepted",
    "technician": "Amit Das",
    "Photo": null,
    "payment_summary": {
      "base_fee": "₹650",
      "visiting_charges": "₹0 (Free)",
      "platform_fee_taxes": "Included",
      "total_payable": "₹650",
      "payment_mode": "Cash on Delivery (COD) / UPI"
    },
    "timeline": [
      {
        "title": "Order Placed by Customer",
        "subtitle": "Booking request created successfully",
        "is_completed": true
      },
      {
        "title": "Vendor Approval",
        "subtitle": "Approved by you",
        "is_completed": true
      },
      {
        "title": "Technician Assignment",
        "subtitle": "Assigned to Amit Das",
        "is_completed": true
      },
      {
        "title": "Service Execution",
        "subtitle": "Scheduled for Tomorrow, 11:00 AM",
        "is_completed": false
      }
    ]
  }
}
```

> **UI Mapping Guide (directly matching `booking_details_screen.dart`):**
> 1. **Header & Status Badge**: `status` ("Pending" | "Accepted" | "Completed" | "Rejected")
> 2. **Service Card**: `id` ("#VC-8895"), `amount` ("₹650"), `service` ("Switchboard & Fan Repair"), `category` ("Electrical"), `time` ("Tomorrow, 11:00 AM")
> 3. **Customer Details Card**: `customer` ("Priya Sen"), `phone` ("+91 94330 98765"), `address` ("New Town Action Area 1, Kolkata")
> 4. **Assigned Technician Card**: `technician` ("Amit Das" or "Unassigned"), `technician_designation` ("ProTech Verified Specialist")
> 5. **Payment & Invoice Summary Card**: Base Fee, Visiting Charges, Platform Fee, Total Customer Payable, Payment Mode
> 6. **Booking Timeline**: 4 chronological steps indicating real-time completion state.


### 4.3 Accept / Reject Booking
- **Method**: `PUT`
- **Endpoint**: `/vendor/bookings/{id}/action`
- **Request Body**:
```json
{
  "action": "accept", // "accept" | "reject"
  "reason": "Technician not available in this zone" // optional if reject
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Booking accepted successfully",
  "data": {
    "id": "VC-8891",
    "status": "accepted"
  }
}
```

### 4.4 Assign Technician to Booking
- **Method**: `POST`
- **Endpoint**: `/vendor/bookings/{id}/assign`
- **Request Body**:
```json
{
  "technician_id": 14
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Technician assigned successfully",
  "data": {
    "booking_id": "VC-8891",
    "technician_id": 14,
    "technician_name": "Amit Das",
    "status": "assigned"
  }
}
```

---

## 5. Technician Management (Admin Flow)

### 5.1 Get Technicians List
Lists all field technicians employed under this vendor.

- **Method**: `GET`
- **Endpoint**: `/vendor/technicians`
- **Query Parameters**: `status` (`all` | `active` | `on_duty` | `offline`)
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": 14,
      "name": "Amit Das",
      "phone": "+91 98301 54321",
      "email": "amit.das@vcompartner.in",
      "photo": "https://placehold.co/200/png",
      "is_online": true,
      "rating": 4.9,
      "completed_jobs": 142,
      "active_job_id": "VC-8895",
      "services": ["AC Repair & Service", "Electrical Works"]
    },
    {
      "id": 15,
      "name": "Rahul Sharma",
      "phone": "+91 97480 12345",
      "email": "rahul.sharma@vcompartner.in",
      "photo": "https://placehold.co/200/png",
      "is_online": false,
      "rating": 4.7,
      "completed_jobs": 98,
      "active_job_id": null,
      "services": ["Plumbing Solutions", "Water Purifier (RO)"]
    }
  ]
}
```

### 5.2 Add New Technician
Uploads technician details, KYC Aadhaar images, and assigned category IDs.

- **Method**: `POST`
- **Endpoint**: `/vendor/technicians`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `name`: string (Required)
  - `phone`: string (10 digits, Required)
  - `email`: string (optional)
  - `aadhaar_number`: string (12 digits, Required)
  - `service_ids`: string (JSON string, e.g. `"[31,45,52]"`, Required)
- **Files**:
  - `profile_photo`: binary image (Required)
  - `aadhar_front`: binary image (Required)
  - `aadhar_back`: binary image (Required)
- **Response `201 Created`**:
```json
{
  "success": true,
  "message": "Technician created successfully",
  "data": {
    "id": 16,
    "name": "Subrata Paul",
    "phone": "9876543210",
    "status": "active"
  }
}
```


### 5.4 Remove / Delete Technician
- **Method**: `DELETE`
- **Endpoint**: `/vendor/technicians/{id}`
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Technician removed successfully"
}
```

---

## 6. Services & Catalog Management

### 6.1 Get Vendor Offered Services
- **Method**: `GET`
- **Endpoint**: `/vendor/services`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": 45,
      "name": "AC Deep Cleaning & Gas Refill",
      "module_name": "Special Service",
      "is_active": true,
      "base_price": 1299.00
    },
    {
      "id": 52,
      "name": "Electrical Works",
      "module_name": "Special Service",
      "is_active": true,
      "base_price": 499.00
    }
  ]
}
```

---

## 8. Notifications & Help Support

### 8.1 Get Notifications List
- **Method**: `GET`
- **Endpoint**: `/vendor/notifications`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "New Booking Request",
      "body": "AC Deep Cleaning requested in Salt Lake Sec 2 (#VC-8891)",
      "created_at": "5m ago",
      "is_read": false
    }
  ]
}
```

### 8.2 Send Support Chat Message
- **Method**: `POST`
- **Endpoint**: `/vendor/support/messages`
- **Request Body**:
```json
{
  "message": "Payment for booking #VC-8840 has not reflected in wallet."
}
```
