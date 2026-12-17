


---

## 9. Emergency SOS Management

### 9.1 Get Vendor SOS Categories & Requests
Returns existing SOS categories alongside vendor-submitted Admin requests (`APPROVED`, `PENDING_ADMIN`, `REJECTED`).

- **Method**: `GET`
- **Endpoint**: `/vendor/sos-categories`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Medical Emergency",
      "description": "Immediate ambulance dispatch & trauma assistance",
      "helpline": "108",
      "theme_color": "#DC2626",
      "image_url": "https://v-com-server.onrender.com/uploads/sos/medical.jpg",
      "is_active": true,
      "responder_unit": "Rapid Medical Ambulance",
      "response_eta": "8-12 mins",
      "request_status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 9.2 Toggle Emergency Active / Inactive Status
- **Method**: `PATCH`
- **Endpoint**: `/vendor/sos-categories/{id}/status`
- **Headers**: `Content-Type: application/json`, `Authorization: Bearer <accessToken>`
- **Request Body**:
```json
{
  "is_active": false
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "SOS status updated",
  "data": { "id": 1, "is_active": false }
}
```

### 9.3 Submit New SOS Emergency Request to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/sos-categories`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data` (or `application/json` if no image)
- **Request Body (Key-Value Form-Data / JSON)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `image` | File (image) | Optional | `sos_fire.jpg` (multipart file from Camera/Gallery) |
| `title` | String | Yes | `"Fire Rescue Team"` |
| `description` | String | Yes | `"24/7 fire brigade and smoke rescue"` |
| `helpline` | String | Yes | `"101"` |
| `response_eta` | String | Optional | `"10-15 mins"` |
| `responder_unit` | String | Optional | `"Quick Fire Unit"` |
| `theme_color` | String (`#RRGGBB`) | Yes | `"#EA580C"` |
| `request_status` | String | Optional | `"PENDING_ADMIN"` |

- **Response `201 Created`**:
```json
{
  "success": true,
  "message": "Emergency SOS request submitted to Admin",
  "data": {
    "id": 24,
    "title": "Fire Rescue Team",
    "description": "24/7 fire brigade and smoke rescue",
    "helpline": "101",
    "theme_color": "#EA580C",
    "image_url": "https://v-com-server.onrender.com/uploads/sos/fire-24.jpg",
    "is_active": false,
    "responder_unit": "Quick Fire Unit",
    "response_eta": "10-15 mins",
    "request_status": "PENDING_ADMIN"
  }
}
```

---

## 10. Events & Offers Management

### 10.1 Get Vendor Events
- **Method**: `GET`
- **Endpoint**: `/vendor/events`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "ev-1",
      "title": "Kolkata Tech & Startup Conclave 2026",
      "category": "Conference",
      "organizer": "Bengal Tech Innovations Forum",
      "start_date": "12 Dec 2026",
      "end_date": "13 Dec 2026",
      "start_time": "09:30 AM",
      "end_time": "06:00 PM",
      "location": "Salt Lake, Kolkata",
      "venue_name": "Biswa Bangla Convention Centre",
      "description": "Eastern India tech & startup summit.",
      "key_highlights": ["50+ Speakers", "Pitch Arena"],
      "amenities": ["Free Wi-Fi", "Parking Available"],
      "has_website": true,
      "website_url": "https://techconclave.in",
      "has_registration_fee": true,
      "registration_price": "499",
      "image_url": "https://v-com-server.onrender.com/uploads/events/ev1.jpg",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 10.2 Request New Event to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/events`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Request Body (Key-Value)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `banner_image` | File (image) | Optional | `event_banner.jpg` |
| `title` | String | Yes | `"Bengal Craft & Textile Expo 2026"` |
| `category` | String | Yes | `"Exhibition"` |
| `organizer` | String | Yes | `"Kolkata Artisan Guild"` |
| `start_date` | String | Yes | `"20 Dec 2026"` |
| `end_date` | String | Yes | `"22 Dec 2026"` |
| `start_time` | String | Yes | `"10:00 AM"` |
| `end_time` | String | Yes | `"08:00 PM"` |
| `location` | String | Yes | `"New Town, Kolkata"` |
| `venue_name` | String | Yes | `"Eco Park Exhibition Ground"` |
| `description` | String | Yes | `"Regional handicraft & handloom exhibition."` |
| `key_highlights` | JSON Array | Optional | `["120+ Artisan Stalls","Live Craft Demo"]` |
| `amenities` | JSON Array | Optional | `["Free Wi-Fi","Parking Available","AC Hall"]` |
| `has_website` | Boolean | Yes | `true` |
| `website_url` | String | Conditional | `"https://bengalcraftexpo.in"` |
| `has_registration_fee` | Boolean | Yes | `true` |
| `registration_price` | String | Conditional | `"499"` |
| `status` | String | Optional | `"PENDING_ADMIN"` |

- **Response `201 Created`**: Returns created event object with `"status": "PENDING_ADMIN"`.

### 10.3 Delete Event
- **Method**: `DELETE`
- **Endpoint**: `/vendor/events/{id}`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**: `{ "success": true, "message": "Event deleted successfully" }`

### 10.4 Get Vendor Offers
- **Method**: `GET`
- **Endpoint**: `/vendor/offers`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "of-1",
      "store_name": "Trendy Threads",
      "category": "Shopping",
      "discount_title": "FLAT 40% OFF",
      "discount_subtitle": "Winter Collection Sale",
      "coupon_code": "WINTER40",
      "valid_till": "31 Dec 2026",
      "location": "Park Street, Kolkata",
      "description": "Flat discount across winter apparel.",
      "items": [
        {
          "name": "Woolen Jacket",
          "item_category": "Women",
          "offer_price": "₹1,199",
          "original_price": "₹1,999",
          "image_url": "https://v-com-server.onrender.com/uploads/offers/item1.jpg"
        }
      ],
      "image_url": "https://v-com-server.onrender.com/uploads/offers/banner.jpg",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 10.5 Request New Offer to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/offers`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Request Body (Key-Value)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `banner_image` | File (image) | Optional | `offer_banner.jpg` |
| `store_name` | String | Yes | `"Trendy Threads"` |
| `category` | String | Yes | `"Shopping"` |
| `discount_title` | String | Yes | `"FLAT 40% OFF"` |
| `discount_subtitle` | String | Yes | `"Winter Collection Sale"` |
| `coupon_code` | String | Yes | `"WINTER40"` |
| `valid_till` | String | Yes | `"31 Dec 2026"` |
| `location` | String | Yes | `"Park Street, Kolkata"` |
| `description` | String | Yes | `"Flat discount across winter apparel."` |
| `items` | JSON Array | Yes | `[{"name":"Woolen Jacket","item_category":"Women","offer_price":"₹1,199","original_price":"₹1,999","Image":"Imageurl"}]` |
| `status` | String | Optional | `"PENDING_ADMIN"` |

- **Response `201 Created`**: Returns created offer object with `"status": "PENDING_ADMIN"`.

### 10.6 Delete Offer
- **Method**: `DELETE`
- **Endpoint**: `/vendor/offers/{id}`
- **Response `200 OK`**: `{ "success": true, "message": "Offer deleted successfully" }`

---

## 11. HR & Job Openings Management

### 11.1 Get Vendor Job Openings
- **Method**: `GET`
- **Endpoint**: `/vendor/hr-jobs`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "hr-101",
      "job_title": "Senior AC & HVAC Technician",
      "department": "Technical & Field",
      "employment_type": "Full-Time",
      "work_mode": "On-Site",
      "vacancies": 3,
      "experience": "1-3 Years",
      "min_salary": "18,000",
      "max_salary": "26,000",
      "location": "Salt Lake Sector 2, Kolkata",
      "qualification": "ITI / Diploma in HVAC",
      "deadline": "31 Dec 2026",
      "contact_phone": "+91 9609226659",
      "skills": ["Split & Window AC", "Gas Charging"],
      "description": "Experienced AC technician required.",
      "image_url": "",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 11.2 Request New Job Opening to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/hr-jobs`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Request Body (Key-Value)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `poster_image` | File (image) | Optional | `job_poster.jpg` |
| `job_title` | String | Yes | `"Senior AC & HVAC Technician"` |
| `department` | String | Yes | `"Technical & Field"` (free text) |
| `employment_type` | String | Yes | `"Full-Time"` |
| `work_mode` | String | Yes | `"On-Site"` |
| `vacancies` | Integer | Yes | `3` |
| `experience` | String | Yes | `"1-3 Years"` |
| `min_salary` | String | Optional | `"18,000"` |
| `max_salary` | String | Optional | `"26,000"` |
| `location` | String | Yes | `"Salt Lake Sector 2, Kolkata"` |
| `qualification` | String | Yes | `"ITI / Diploma in HVAC"` |
| `deadline` | String | Yes | `"31 Dec 2026"` |
| `contact_phone` | String | Yes | `"+91 9609226659"` |
| `skills` | JSON Array | Optional | `["Split & Window AC","Gas Charging"]` |
| `description` | String | Yes | `"Experienced AC technician required."` |
| `status` | String | Optional | `"PENDING_ADMIN"` |

- **Response `201 Created`**: Returns created job with `"status": "PENDING_ADMIN"`.

### 11.3 Delete Job Opening
- **Method**: `DELETE`
- **Endpoint**: `/vendor/hr-jobs/{id}`
- **Response `200 OK`**: `{ "success": true, "message": "Job removed successfully" }`

---

## 12. Bookings & Admissions Management

### 12.1 Get Stay Properties
- **Method**: `GET`
- **Endpoint**: `/vendor/bookings/properties`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "stay-101",
      "property_name": "Grand Heritage Inn",
      "category": "Hotels",
      "location": "Park Street, Kolkata",
      "address": "42 Park Street, Kolkata - 700016",
      "contact_phone": "+91 9876543210",
      "description": "Boutique stay with executive rooms.",
      "amenities": ["Free Wi-Fi", "Parking", "24x7 Front Desk"],
      "rooms": [
        {
          "name": "Deluxe King Room",
          "view": "City View",
          "bed_type": "1 King Bed",
          "room_size": "340 sq.ft",
          "Image":"ImageUrl",
          "max_adults": 2,
          "max_children": 1,
          "available_rooms": 8,
          "description": "Soundproof room with wooden flooring.",
          "bathroom_features": ["En-Suite Rain Shower", "24/7 Hot & Cold Water"],
          "room_inclusions": ["Air Conditioning", "High-Speed Wi-Fi"],
          "plans": [
            { "title": "EP – Room Only", "price": "3,499" },
            { "title": "CP – Room + Breakfast", "price": "3,999" }
          ]
        }
      ],
      "image_url": "https://v-com-server.onrender.com/uploads/stays/stay101.jpg",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 12.2 Request Stay Property to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/bookings/properties`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Request Body (Key-Value)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `cover_image` | File (image) | Optional | `hotel_cover.jpg` |
| `property_name` | String | Yes | `"Grand Heritage Inn"` |
| `category` | String | Yes | `"Hotels"` |
| `location` | String | Yes | `"Park Street, Kolkata"` |
| `address` | String | Yes | `"42 Park Street, Kolkata - 700016"` |
| `contact_phone` | String | Yes | `"+91 9876543210"` |
| `description` | String | Yes | `"Boutique stay with executive rooms."` |
| `amenities` | JSON Array | Optional | `["Free Wi-Fi","Parking","24x7 Front Desk"]` |
| `rooms` | JSON Array | Yes | Array of room objects (see JSON example below) |
| `status` | String | Optional | `"PENDING_ADMIN"` |

- **`rooms` Field JSON Structure**:
```json
[
  {
    "name": "Deluxe King Room",
    "view": "City View",
    "bed_type": "1 King Bed",
    "room_size": "340 sq.ft",
    "Image":"image url",
    "max_adults": 2,
    "max_children": 1,
    "available_rooms": 8,
    "description": "Soundproof room with wooden flooring.",
    "bathroom_features": ["En-Suite Rain Shower", "24/7 Hot & Cold Water"],
    "room_inclusions": ["Air Conditioning", "High-Speed Wi-Fi"],
    "plans": [
      { "title": "EP – Room Only", "price": "3,499" },
      { "title": "CP – Room + Breakfast", "price": "3,999" }
    ]
  }
]
```
- **Response `201 Created`**: Returns created stay property with `"status": "PENDING_ADMIN"`.

### 12.3 Delete Stay Property
- **Method**: `DELETE`
- **Endpoint**: `/vendor/bookings/properties/{id}`
- **Response `200 OK`**: `{ "success": true, "message": "Property deleted successfully" }`

### 12.4 Get Admissions / Institutes
- **Method**: `GET`
- **Endpoint**: `/vendor/admissions`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "adm-101",
      "institute_name": "Bengal Institute of Technology & Management",
      "short_name": "BITM Kolkata",
      "category": "Private University",
      "stream_category": "Engineering & Management",
      "institute_type": "Private / Deemed",
      "nirf_rank": "42",
      "nirf_category": "Engineering",
      "nirf_overall": "58",
      "location": "Salt Lake, Kolkata",
      "address": "Sector V, Salt Lake, Kolkata",
      "academic_year": "2026-27",
      "admission_status": "Open",
      "apply_start_date": "01 Jan 2026",
      "apply_end_date": "30 Jun 2026",
      "counselling_period": "Jul - Aug 2026",
      "has_website": true,
      "website_url": "https://bitm.edu.in",
      "key_highlights": ["NAAC A+ Grade", "100% Placement Support"],
      "courses": [
        {
          "course_name": "B.Tech in CSE",
          "degree": "B.Tech",
          "duration": "4 Years",
          "streams": "CSE, AI & ML",
          "eligibility": "10+2 PCM >= 60%",
          "entrance_exam": "JEE Main / WBJEE",
          "counselling_body": "WBJEEB",
          "admission_mode": "Entrance + Counselling",
          "last_year_closing_rank": "14,500",
          "tuition_fee": "1,25,000",
          "other_charges": "15,000",
          "annual_fee": "1,40,000",
          "specializations": ["AI & ML", "Data Science"],
          "key_points": ["AICTE Approved"],
          "seat_quota": { "General": "50%", "SC/ST/OBC": "27%", "Management": "23%" }
        }
      ],
      "image_url": "https://v-com-server.onrender.com/uploads/admissions/bitm.jpg",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 12.5 Request New Admission / Institute Listing to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/admissions`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Request Body (Key-Value Form-Data)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `campus_image` | File (image) | Optional | `campus_photo.jpg` (from Camera/Gallery) |
| `institute_name` | String | Yes | `"Bengal Institute of Technology & Management"` |
| `short_name` | String | Yes | `"BITM Kolkata"` |
| `category` | String | Yes | `"Private University"` |
| `stream_category` | String | Yes | `"Engineering & Management"` |
| `institute_type` | String | Yes | `"Private / Deemed"` |
| `nirf_rank` | String | Optional | `"42"` |
| `nirf_category` | String | Optional | `"Engineering"` |
| `nirf_overall` | String | Optional | `"58"` |
| `location` | String | Yes | `"Salt Lake, Kolkata"` |
| `address` | String | Yes | `"Sector V, Salt Lake, Kolkata - 700091"` |
| `academic_year` | String | Yes | `"2026-27"` |
| `admission_status` | String | Yes | `"Open"` (`"Open"` \| `"Upcoming"` \| `"Closed"`) |
| `apply_start_date` | String | Yes | `"01 Jan 2026"` |
| `apply_end_date` | String | Yes | `"30 Jun 2026"` |
| `counselling_period` | String | Optional | `"Jul - Aug 2026"` |
| `has_website` | Boolean / String | Yes | `"true"` / `"false"` |
| `website_url` | String | Conditional | `"https://bitm.edu.in"` (required if `has_website=true`) |
| `key_highlights` | JSON Array String | Optional | `["NAAC A+ Grade","100% Placement Support"]` |
| `courses` | JSON Array String | Yes | Array of course objects (see structure below) |
| `status` | String | Optional | `"PENDING_ADMIN"` |

- **`courses` Key Value (JSON Array)**:
```json
[
  {
    "course_name": "B.Tech in Computer Science & Engineering",
    "degree": "B.Tech",
    "duration": "4 Years",
    "streams": "CSE, AI & ML, Data Science",
    "eligibility": "10+2 PCM >= 60%",
    "entrance_exam": "JEE Main / WBJEE",
    "counselling_body": "WBJEEB",
    "admission_mode": "Entrance + Counselling",
    "last_year_closing_rank": "14,500",
    "tuition_fee": "1,25,000",
    "other_charges": "15,000",
    "annual_fee": "1,40,000",
    "specializations": ["AI & ML", "Data Science", "Cyber Security"],
    "key_points": ["AICTE Approved", "NBA Accredited"],
    "seat_quota": {
      "General": "50%",
      "SC/ST/OBC": "27%",
      "Management": "23%"
    }
  }
]
```

- **Full Request Body Example (`application/json` when no `campus_image` file)**:
```json
{
  "institute_name": "Bengal Institute of Technology & Management",
  "short_name": "BITM Kolkata",
  "category": "Private University",
  "stream_category": "Engineering & Management",
  "institute_type": "Private / Deemed",
  "nirf_rank": "42",
  "nirf_category": "Engineering",
  "nirf_overall": "58",
  "location": "Salt Lake, Kolkata",
  "address": "Sector V, Salt Lake, Kolkata - 700091",
  "academic_year": "2026-27",
  "admission_status": "Open",
  "apply_start_date": "01 Jan 2026",
  "apply_end_date": "30 Jun 2026",
  "counselling_period": "Jul - Aug 2026",
  "has_website": true,
  "website_url": "https://bitm.edu.in",
  "key_highlights": ["NAAC A+ Grade", "100% Placement Support"],
  "courses": [
    {
      "course_name": "B.Tech in CSE",
      "degree": "B.Tech",
      "duration": "4 Years",
      "streams": "CSE, AI & ML",
      "eligibility": "10+2 PCM >= 60%",
      "entrance_exam": "JEE Main / WBJEE",
      "counselling_body": "WBJEEB",
      "admission_mode": "Entrance + Counselling",
      "last_year_closing_rank": "14,500",
      "tuition_fee": "1,25,000",
      "other_charges": "15,000",
      "annual_fee": "1,40,000",
      "specializations": ["AI & ML", "Data Science"],
      "key_points": ["AICTE Approved"],
      "seat_quota": { "General": "50%", "SC/ST/OBC": "27%", "Management": "23%" }
    }
  ],
  "status": "PENDING_ADMIN"
}
```

- **Response `201 Created`**:
```json
{
  "success": true,
  "message": "Admission listing request submitted to Admin",
  "data": {
    "id": "adm-205",
    "institute_name": "Bengal Institute of Technology & Management",
    "short_name": "BITM Kolkata",
    "status": "PENDING_ADMIN",
    "rejection_reason": null,
    "admin_remark": null,
    "image_url": "https://v-com-server.onrender.com/uploads/admissions/campus_205.jpg"
  }
}
```

### 12.6 Delete Admission Listing
- **Method**: `DELETE`
- **Endpoint**: `/vendor/admissions/{id}`
- **Response `200 OK`**: `{ "success": true, "message": "Admission deleted successfully" }`

---

## 13. Legal & Advisory Management

### 13.1 Get Legal Services
- **Method**: `GET`
- **Endpoint**: `/vendor/legal-services`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "leg-1",
      "title": "Criminal Law",
      "description": "Criminal cases, bail, FIR quashing and police complaints",
      "advocate_name": "Adv. Rajesh Bhat",
      "experience_years": "15 Years",
      "jurisdiction": "High Court & Sessions Courts",
      "languages": ["English", "Bengali", "Hindi"],
      "consultation_fee": "999",
      "theme_color": "#DC2626",
      "image_url": "https://v-com-server.onrender.com/uploads/legal/criminal.jpg",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 13.2 Request New Legal Service to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/legal-services`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Request Body (Key-Value)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `image` | File (image) | Optional | `advocate_photo.jpg` |
| `title` | String | Yes | `"Property & Real Estate Law"` |
| `description` | String | Yes | `"Title verification, RERA & registry documentation"` |
| `advocate_name` | String | Yes | `"Adv. Suman Sengupta"` |
| `experience_years` | String | Yes | `"12 Years"` |
| `jurisdiction` | String | Yes | `"Calcutta High Court & District Courts"` |
| `languages` | JSON Array | Optional | `["English","Bengali","Hindi"]` |
| `consultation_fee` | String | Yes | `"799"` |
| `theme_color` | String (`#RRGGBB`) | Yes | `"#0F2B48"` |
| `status` | String | Optional | `"PENDING_ADMIN"` |

- **Response `201 Created`**: Returns created legal service with `"status": "PENDING_ADMIN"`.

### 13.3 Delete Legal Service
- **Method**: `DELETE`
- **Endpoint**: `/vendor/legal-services/{id}`
- **Response `200 OK`**: `{ "success": true, "message": "Legal service deleted successfully" }`

---

## 14. Scrap & Waste Category Management

> Note: Scrap pickup slots, weight ranges, and indicative benchmark rates displayed in the Customer App are controlled directly from the Admin Panel. Vendors create and request Scrap Categories only.

### 14.1 Get Scrap Categories
- **Method**: `GET`
- **Endpoint**: `/vendor/scrap-categories`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": [
    {
      "id": "scrap-1",
      "name": "Paper & Newspapers",
      "description": "Old newspapers, books, cartons",
      "theme_color": "#0284C7",
      "image_url": "",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": null
    }
  ]
}
```

### 14.2 Request New Scrap Category to Admin
- **Method**: `POST`
- **Endpoint**: `/vendor/scrap-categories`
- **Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Request Body (Key-Value)**:

| Key | Type | Required | Example Value |
| :--- | :--- | :--- | :--- |
| `image` | File (image) | Optional | `glass_scrap.jpg` |
| `name` | String | Yes | `"Glass Bottles & Jars"` |
| `description` | String | Yes | `"Beverage bottles, glass jars, broken window glass"` |
| `theme_color` | String (`#RRGGBB`) | Yes | `"#16A34A"` |
| `status` | String | Optional | `"PENDING_ADMIN"` |

- **Response `201 Created`**: Returns created scrap category with `"status": "PENDING_ADMIN"`.

### 14.3 Delete Scrap Category
- **Method**: `DELETE`
- **Endpoint**: `/vendor/scrap-categories/{id}`
- **Response `200 OK`**: `{ "success": true, "message": "Scrap category deleted successfully" }`

---

## 15. Unified Post Request Status Tracker API (Approved / Pending / Rejected)

Single endpoint returning Admin review status (`APPROVED`, `PENDING_ADMIN`, `REJECTED`) across all vendor-submitted post/listing requests (**Emergency SOS**, **Events**, **Offers**, **HR Jobs**, **Stay Bookings**, **Admissions**, **Legal Services**, and **Scrap Categories**).

### 15.1 Get All Vendor Post Requests & Approval Statuses
- **Method**: `GET`
- **Endpoint**: `/vendor/post-requests`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Query Parameters (Optional)**:
  - `module`: `ALL` | `SOS` | `EVENT` | `OFFER` | `HR_JOB` | `STAY_BOOKING` | `ADMISSION` | `LEGAL` | `SCRAP`
  - `status`: `ALL` | `PENDING_ADMIN` | `APPROVED` | `REJECTED`
- **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Vendor post requests retrieved",
  "counts": {
    "total": 12,
    "approved": 7,
    "pending": 3,
    "rejected": 2
  },
  "data": [
    {
      "id": "ev-905",
      "request_code": "#REQ-EV-905",
      "module_type": "EVENT",
      "title": "Bengal Craft & Textile Expo 2026",
      "subtitle": "Exhibition • 20 Dec 2026 - 22 Dec 2026",
      "status": "PENDING_ADMIN",
      "rejection_reason": null,
      "admin_remark": "Under Admin team verification",
      "image_url": "https://v-com-server.onrender.com/uploads/events/ev905.jpg",
      "requested_at": "2026-12-01 11:30:00",
      "reviewed_at": null
    },
    {
      "id": "of-312",
      "request_code": "#REQ-OFF-312",
      "module_type": "OFFER",
      "title": "FLAT 70% OFF Clearance",
      "subtitle": "Fashion Outlet • Code: CLEAR70",
      "status": "REJECTED",
      "rejection_reason": "Please upload clear store banner and valid expiry date.",
      "admin_remark": "Resubmit with updated banner image.",
      "image_url": "https://v-com-server.onrender.com/uploads/offers/of312.jpg",
      "requested_at": "2026-11-30 16:45:00",
      "reviewed_at": "2026-12-01 09:15:00"
    },
    {
      "id": "stay-101",
      "request_code": "#REQ-STAY-101",
      "module_type": "STAY_BOOKING",
      "title": "Grand Heritage Inn",
      "subtitle": "Hotels • Park Street, Kolkata",
      "status": "APPROVED",
      "rejection_reason": null,
      "admin_remark": "Live in Customer App",
      "image_url": "https://v-com-server.onrender.com/uploads/stays/stay101.jpg",
      "requested_at": "2026-11-28 10:00:00",
      "reviewed_at": "2026-11-28 14:20:00"
    }
  ]
}
```

### 15.2 Get Single Post Request Status Details
- **Method**: `GET`
- **Endpoint**: `/vendor/post-requests/{id}`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "id": "of-312",
    "request_code": "#REQ-OFF-312",
    "module_type": "OFFER",
    "title": "FLAT 70% OFF Clearance",
    "subtitle": "Fashion Outlet • Code: CLEAR70",
    "status": "REJECTED",
    "rejection_reason": "Please upload clear store banner and valid expiry date.",
    "admin_remark": "Resubmit with updated banner image.",
    "image_url": "https://v-com-server.onrender.com/uploads/offers/of312.jpg",
    "requested_at": "2026-11-30 16:45:00",
    "reviewed_at": "2026-12-01 09:15:00"
  }
}
```
