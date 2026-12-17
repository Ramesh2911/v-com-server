# 🎓 V-Com — Admissions & Educational Institutes Module API Documentation

> **Module:** Bookings & Admissions → Admissions Portal (`/feature/admission`)  
> **Tagline:** *Your Dream College Awaits! Explore Verified Institutes & Apply Online.*  
> **Base URL:** `https://v-com-server.onrender.com/api/v1`  
> **Content-Type:** `application/json`  
> **Auth:** অ্যাডমিশন স্ট্রিম ক্যাটাগরি (`Medical`, `Engineering`, `Management` ইত্যাদি), লোকেশন, কলেজ লিস্ট ও ডিটেইলস দেখা `Public` (টোকেন অপশনাল)। স্টুডেন্ট অ্যাপ্লিকেশন/ইনকোয়ারি সাবমিট করতে `Authorization: Bearer <token>` অপশনাল/রিকমেন্ডেড।

---

## 📋 সূচিপত্র (Table of Contents)

1. [API Endpoints Overview](#-api-endpoints-overview)
2. [Admin Panel Master Data (`/admin/admissions/categories`)](#️-admin-panel-master-data-apis)
   - [0️⃣ GET `/admin/admissions/categories` — অ্যাডমিন প্যানেল থেকে Admission ক্যাটাগরি/স্ট্রিম (`Engineering`, `Medical`, `Management`)](#0️⃣-get-adminadmissionscategories--অ্যাডমিন-প্যানেল-থেকে-admission-ক্যাটাগরি)
3. [Customer App APIs (`/admissions`)](#-customer-app-apis)
   - [1️⃣ GET `/admissions/locations` — উপলব্ধ শহর ও লোকেশন তালিকা](#1️⃣-get-admissionslocations--উপলব্ধ-শহর-ও-লোকেশন-তালিকা)
   - [2️⃣ GET `/admissions/institutes` — অনুমোদিত কলেজ ও ইনস্টিটিউটের তালিকা (ফিল্টার ও সার্চসহ)](#2️⃣-get-admissionsinstitutes--অনুমোদিত-কলেজ-ও-ইনস্টিটিউটের-তালিকা)
   - [3️⃣ GET `/admissions/institutes/:id` — কলেজের পূর্ণ ডিটেইলস (Overview, Courses & Fees, Seat Quota, Dates)](#3️⃣-get-admissionsinstitutesid--কলেজের-পূর্ণ-ডিটেইলস)
   - [4️⃣ POST `/admissions/applications` — স্টুডেন্ট অ্যাডমিশন অ্যাপ্লিকেশন ও কাউন্সেলিং সাবমিশন](#4️⃣-post-admissionsapplications--স্টুডেন্ট-অ্যাডমিশন-অ্যাপ্লিকেশন-সাবমিশন)

---

## 🔗 API Endpoints Overview

| Side | Method | Endpoint | কাজ (Description) | Auth |
|:---:|:---|:---|:---|:---:|
| Admin / Public | `GET` | `/admin/admissions/categories` | অ্যাডমিন প্যানেল থেকে ম্যানেজ করা স্ট্রিম ক্যাটাগরি (`Engineering`, `Medical`, `Management` ইত্যাদি) | ❌ Optional |
| Customer | `GET` | `/admissions/locations` | যেসব শহরে ভেরিফাইড কলেজ/ইনস্টিটিউট আছে তার লিস্ট | ❌ Optional |
| Customer | `GET` | `/admissions/institutes` | অনুমোদিত (`APPROVED`) কলেজ ও ইনস্টিটিউট লিস্ট (`stream`, `location`, `search`, `status`, `page`, `limit`) | ❌ Optional |
| Customer | `GET` | `/admissions/institutes/:id` | নির্দিষ্ট কলেজের বিস্তারিত তথ্য (Overview, Courses & Fees, Seat Quota, Important Dates) | ❌ Optional |
| Customer | `POST` | `/admissions/applications` | `AdmissionApplyScreen` থেকে স্টুডেন্টের ভর্তি আবেদন / ফ্রি কাউন্সেলিং ইনকোয়ারি সাবমিট | ❌ Optional / Recommended |

---

# 🛠️ Admin Panel Master Data APIs

## 0️⃣ GET `/admin/admissions/categories` — অ্যাডমিন প্যানেল থেকে Admission ক্যাটাগরি

> **উদ্দেশ্য:** Admission পেজের টপ ফিল্টার পিলস (`Engineering`, `Medical`, `Management`, `Science`, `Law`, ইত্যাদি) অ্যাপে হার্ডকোডেড না রেখে সরাসরি **অ্যাডমিন প্যানেল** থেকে লোড হবে। অ্যাডমিন প্যানেল থেকে নতুন স্ট্রিম/ক্যাটাগরি যোগ, পরিবর্তন বা হাইড করলে **Customer App** (ফিল্টার পিল) এবং **Vendor App** (কলেজ যোগ করার সময় Stream Category সিলেকশন) উভয় জায়গাতেই অটোমেটিক আপডেট হবে।

### **Request:**
```http
GET /api/v1/admin/admissions/categories
Authorization: Bearer <token> (Optional)
```

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Admission categories retrieved from admin panel",
  "data": [
    {
      "id": "cat-eng",
      "name": "Engineering",
      "slug": "engineering",
     
      "sort_order": 1,
      "is_active": true,
      "institutes_count": 14
    },
    {
      "id": "cat-med",
      "name": "Medical",
      "slug": "medical",
      
      "sort_order": 2,
      "is_active": true,
      "institutes_count": 8
    },
    {
      "id": "cat-mgmt",
      "name": "Management",
      "slug": "management",
    
      "sort_order": 3,
      "is_active": true,
      "institutes_count": 11
    },
    {
      "id": "cat-sci",
      "name": "Science & Arts",
      "slug": "science-arts",
     
      "sort_order": 4,
      "is_active": true,
      "institutes_count": 6
    }
  ]
}
```

### **Admin Panel CRUD Endpoints (Backend Reference):**
- `POST /api/v1/admin/admissions/categories` — নতুন ক্যাটাগরি যোগ করা (`{ "name": "Medical", "sort_order": 2, "is_active": true }`)
- `PATCH /api/v1/admin/admissions/categories/:id` — ক্যাটাগরি নাম, অর্ডার বা `is_active` আপডেট করা
- `DELETE /api/v1/admin/admissions/categories/:id` — ক্যাটাগরি ডিলিট করা

> **Note:** Customer App-এ ক্যাটাগরি পিলের শুরুতে `"All"` প্রিফিক্স থাকবে (`["All", "Engineering", "Medical", "Management", ...]`)।

---

# 📱 Customer App APIs

## 1️⃣ GET `/admissions/locations` — উপলব্ধ শহর ও লোকেশন তালিকা

অ্যাডমিশন পোর্টালে লোকেশন অনুযায়ী কলেজ ফিল্টার করার জন্য শহর/রাজ্যের তালিকা।

### **Request:**
```http
GET /api/v1/admissions/locations?query=del
```

### **Query Parameters:**

| Parameter | Type | Required | Description |
|:---|:---:|:---:|:---|
| `query` | `string` | ❌ | শহরের নাম সার্চ (যেমন `"man"` → `["Mangalore, Karnataka", "Manipal, Udupi, Karnataka"]`)। ফাঁকা থাকলে সব লোকেশন আসবে। |

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Admission locations retrieved successfully",
  "data": [
    "New Delhi, Delhi",
    "Mangalore, Karnataka",
    "Bangalore, Karnataka",
    "Manipal, Udupi, Karnataka",
    "Salt Lake, Kolkata"
  ]
}
```

---

## 2️⃣ GET `/institutes` — অনুমোদিত কলেজ ও ইনস্টিটিউটের তালিকা

অ্যাডমিন প্যানেল কর্তৃক অনুমোদিত (`APPROVED`) কলেজগুলোর তালিকা সার্চ, স্ট্রিম ক্যাটাগরি ও লোকেশন ফিল্টারসহ রিটার্ন করে।

### **Request:**
```http
GET /api/v1/institutes?stream=Medical&location=New%20Delhi&search=AIIMS&page=1&limit=20
Authorization: Bearer <token> (Optional)
```

### **Query Parameters:**

| Parameter | Type | Required | Default | Description / Example |
|:---|:---:|:---:|:---:|:---|
| `stream` / `category_id` | `string` | ❌ | `All` | Admin Panel-এর ক্যাটাগরি নাম বা স্লাগ (`Engineering`, `Medical`, `Management` ইত্যাদি) |
| `location` | `string` | ❌ | `All` | শহর বা এরিয়া (যেমন: `Mangalore, Karnataka`, `New Delhi, Delhi`) |
| `search` | `string` | ❌ | - | কলেজের নাম, শর্ট নাম, ক্যাটাগরি (`IIT`, `AIIMS`, `IIM`) বা কোর্সের নাম (`MBBS`, `B.Tech`, `MBA`) |
| `admission_status` | `string` | ❌ | - | `Open`, `Upcoming`, বা `Closed` |
| `page` | `number` | ❌ | `1` | পেজিনেশন পেজ নম্বর |
| `limit` | `number` | ❌ | `20` | প্রতি পেজে আইটেম সংখ্যা |

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Institutes retrieved successfully",
  "data": {
    "items": [
      {
        "id": "col-aiims",
        "name": "All India Institute of Medical Sciences (AIIMS)",
        "short_name": "AIIMS Delhi",
        "location": "New Delhi, Delhi",
        "address": "Ansari Nagar East, New Delhi - 110029",
        "category": "AIIMS",
        "stream_category": "Medical",
        "type": "Government",
        "nirf_rank": 1,
        "nirf_category": "Medical",
        "nirf_overall": "#6",
        "official_website": "www.aiims.edu",
        "academic_year": "2025-26",
        "admission_status": "Open",
        "apply_start_date": "01 Jun 2025",
        "apply_end_date": "05 Jul 2025",
        "counselling_period": "Jul - Sep 2025",
        "image_url": "https://images.unsplash.com/photo-1519452635265-7b1fbfd1e4e0?w=800&auto=format&fit=crop&q=80",
        "key_highlights": [
          "India's #1 Ranked Medical College & Apex Research Hospital",
          "Virtually free world-class medical education with subsidized hostels",
          "Highest clinical case diversity and modern surgical robotics training"
        ],
        "courses": [
          {
            "name": "MBBS - Bachelor of Medicine & Surgery",
            "degree": "MBBS",
            "duration": "5.5 Years (Incl. 1 yr Internship)",
            "streams": "Medicine, Surgery, Pediatrics, Diagnostics",
            "eligibility": "10+2 with PCB, 50% + NEET UG",
            "entrance_exam": "NEET UG",
            "counselling_body": "MCC (Medical Counselling Committee)",
            "tuition_fee": 1628,
            "other_charges": 500,
            "total_fee_per_year": 2128,
            "currency": "₹",
            "specializations": [
              "General Medicine",
              "General Surgery",
              "Pediatrics",
              "Orthopedics"
            ],
            "seat_quota": {
              "General": "50 seats",
              "OBC": "33 seats",
              "SC": "19 seats",
              "ST": "9 seats",
              "EWS": "11 seats"
            },
            "admission_mode": "NEET UG All India Quota",
            "last_year_closing_rank": "NEET All India Rank 1 - 57",
            "key_points": [
              "State-of-the-art trauma centers and clinical exposure",
              "Direct PG reservation benefits and international recognition"
            ]
          }
        ]
      }
    ],
    "pagination": {
      "current_page": 1,
      "total_pages": 1,
      "total_items": 5,
      "per_page": 20
    }
  }
}
```

---

## 3️⃣ GET `/institutes/:id` — কলেজের পূর্ণ ডিটেইলস

`CollegeDetailsScreen`-এর ৪টি ট্যাব (**Overview**, **Courses & Fees**, **Seat Quota**, **Important Dates**) লোড করার জন্য সম্পূর্ণ তথ্য।

### **Request:**
```http
GET /api/v1/institutes/col-iitd
Authorization: Bearer <token> (Optional)
```

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Institute details retrieved successfully",
  "data": {
    "id": "col-iitd",
    "name": "Indian Institute of Technology Delhi",
    "short_name": "IIT Delhi",
    "location": "New Delhi, Delhi",
    "address": "Hauz Khas, New Delhi, Delhi - 110016",
    "category": "IIT",
    "stream_category": "Engineering",
    "type": "Government",
    "nirf_rank": 1,
    "nirf_category": "Engineering",
    "nirf_overall": "#2",
    "official_website": "www.iitd.ac.in",
    "academic_year": "2025-26",
    "admission_status": "Open",
    "apply_start_date": "23 Jun 2025",
    "apply_end_date": "12 Jul 2025",
    "counselling_period": "Jul - Aug 2025",
    "image_url": "https://images.unsplash.com/photo-1562774053-701939374585?w=800&auto=format&fit=crop&q=80",
    "key_highlights": [
      "Top-ranked IIT with exceptional placements & average CTC ₹25+ LPA",
      "World-class faculty, modern research facilities and incubation ecosystem",
      "Full fee waivers & merit-cum-means scholarships for deserving students"
    ],
    "courses": [
      {
        "name": "B.Tech - Bachelor of Technology",
        "degree": "B.Tech",
        "duration": "4 Years",
        "streams": "Computer Science, Mechanical, Electrical, Civil, Chemical, etc.",
        "eligibility": "10+2 with PCM, minimum 75% (or as per category)",
        "entrance_exam": "JEE Advanced",
        "counselling_body": "JoSAA Counselling",
        "tuition_fee": 250000,
        "other_charges": 25000,
        "total_fee_per_year": 275000,
        "currency": "₹",
        "specializations": [
          "Computer Science & Engineering",
          "Mechanical Engineering",
          "Electrical Engineering",
          "Civil Engineering"
        ],
        "seat_quota": {
          "General": "45%",
          "OBC-NCL": "27%",
          "SC": "15%",
          "ST": "7.5%",
          "EWS": "10%"
        },
        "admission_mode": "JEE Advanced",
        "last_year_closing_rank": "~ 195 (CSE)",
        "key_points": [
          "Top-ranked IIT with excellent placements",
          "World-class faculty and research"
        ]
      }
    ]
  }
}
```

---

## 4️⃣ POST `/admissions/applications` — স্টুডেন্ট অ্যাডমিশন অ্যাপ্লিকেশন সাবমিশন

`AdmissionApplyScreen` থেকে স্টুডেন্টের ব্যক্তিগত ও একাডেমিক তথ্য সহ ইনকোয়ারি/অ্যাডমিশন আবেদন সাবমিট করার জন্য।

### **Request:**
```http
POST /api/v1/admissions/applications
Content-Type: application/json
Authorization: Bearer <token> (Optional / Recommended)
```
```json
{
  "institutes_id":8,
  "student_name": "Suhail Ahmed",
  "phone": "+91 98765 43210",
  "email": "suhail@example.com",
  "qualifying_exam": "JEE Advanced AIR 420",
  "marks_percentage": "94.5%",
  "notes": "Interested in Computer Science / Hostel facility inquiry",
  "applied_at": "2026-12-01T16:00:00.000Z"
}
```

### **Body Fields:**

| Field | Type | Required | Description |
|:---|:---:|:---:|:---|
| `student_name` | `string` | ✅ | স্টুডেন্টের পূর্ণ নাম (`Student Full Name *`) |
| `phone` | `string` | ✅ | ন্যূনতম ১০ ডিজিট মোবাইল নম্বর (`Contact Mobile Number *`) |
| `email` | `string` | ✅ | স্টুডেন্টের ইমেইল (`Email Address *`) |
| `qualifying_exam` | `string` | ❌ | এন্ট্রান্স পরীক্ষার নাম/স্কোর/র‍্যাংক (`Entrance Exam Score / Rank`, যেমন `JEE Advanced`) |
| `marks_percentage` | `string` | ✅ | ১০+২ বা গ্র্যাজুয়েশন নম্বর/CGPA (`10+2 / Graduation Percentage / CGPA *`) |
| `notes` | `string` | ❌ | অতিরিক্ত প্রশ্ন বা পছন্দের ব্রাঞ্চ (`Special Queries / Preferred Branch`) |
| `applied_at` | `string` | ❌ | আবেদন সাবমিটের সময় (ISO-8601 Timestamp, না পাঠালে সার্ভার অটো সেট করবে) |

### **Success Response `201 Created`:**
```json
{
  "success": true,
  "message": "Admission application submitted successfully",
  "data": {
    "id": 1042,
    "application_code": "VCOM-ADM-1042",
    "student_name": "Suhail Ahmed",
    "college_name": "Indian Institute of Technology Delhi",
    "course_name": "B.Tech - Bachelor of Technology",
    "status": "SUBMITTED",
    "counsellor_eta": "Within 24 business hours",
    "applied_at": "2026-12-01T16:00:00.000Z"
  }
}
```
