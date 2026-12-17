# 🏷️ V-Com — Offers & Deals Module API Documentation

> **Module:** Offers & Vendor Deals (`/feature/event_corporate` → Offers Tab)  
> **Tagline:** *Exclusive Deals. Great Savings. Discover, Redeem & Shop Directly.*  
> **Base URL:** `https://v-com-server.onrender.com/api/v1`  
> **Content-Type:** `application/json` (Customer APIs) | `multipart/form-data` (Vendor Offer Submission)  
> **Auth:** অফার ক্যাটাগরি, শহর ও অফার তালিকা দেখা `Public` (টোকেন অপশনাল)। কুপন ক্লেইম/ট্র্যাকিং-এ টোকেন দিলে ইউজার-ভিত্তিক ট্র্যাকিং সেভ হবে, আর ভেন্ডর অফার তৈরি/ডিলিট করতে `Authorization: Bearer <token>` বাধ্যতামূলক।

---

## 📋 সূচিপত্র (Table of Contents)

1. [API Endpoints Overview](#-api-endpoints-overview)
2. [Customer App APIs (`/offers`)](#-customer-app-apis)
   - [1️⃣ GET `/offers/categories` — ৬টি অফার ক্যাটাগরি তালিকা](#1️⃣-get-offerscategories--৬টি-অফার-ক্যাটাগরি-তালিকা)
   - [2️⃣ GET `/offers/cities` — অফারের জন্য উপলব্ধ শহর ও লোকেশন](#2️⃣-get-offerscities--অফারের-জন্য-উপলব্ধ-শহর-ও-লোকেশন)
   - [3️⃣ GET `/offers` — লোকেশন, ক্যাটাগরি ও সার্চ অনুযায়ী অ্যাক্টিভ অফার তালিকা](#3️⃣-get-offers--লোকেশন-ক্যাটাগরি-ও-সার্চ-অনুযায়ী-অ্যাক্টিভ-অফার-তালিকা)
   - [4️⃣ GET `/offers/:id` — নির্দিষ্ট অফারের সম্পূর্ণ বিস্তারিত তথ্য ও শর্তাবলী](#4️⃣-get-offersid--নির্দিষ্ট-অফারের-সম্পূর্ণ-বিস্তারিত-তথ্য-ও-শর্তাবলী)
   - [5️⃣ GET `/offers/:id/items` — ভেন্ডর স্টোরের অফারকৃত পণ্যের তালিকা (Department Filter)](#5️⃣-get-offersiditems--ভেন্ডর-স্টোরের-অফারকৃত-পণ্যের-তালিকা)
   - [6️⃣ POST `/offers/:id/claim` — কুপন কপি ও ভেন্ডর রিডিরেক্ট ট্র্যাকিং](#6️⃣-post-offersidclaim--কুপন-কপি-ও-ভেন্ডর-রিডিরেক্ট-ট্র্যাকিং)
3. [Vendor App & Admin Workflow APIs (`/vendor/offers`)](#-vendor-app--admin-workflow-apis)
   - [7️⃣ GET `/vendor/offers` — ভেন্ডরের তৈরি অফার ও স্ট্যাটাস তালিকা](#7️⃣-get-vendoroffers--ভেন্ডরের-তৈরি-অফার-ও-স্ট্যাটাস-তালিকা)
   - [8️⃣ POST `/vendor/offers` — নতুন অফার সাবমিট (Admin Approval-এর জন্য)](#8️⃣-post-vendoroffers--নতুন-অফার-সাবমিট-admin-approval-এর-জন্য)
   - [9️⃣ DELETE `/vendor/offers/:id` — অফার মুছে ফেলা](#9️⃣-delete-vendoroffersid--অফার-মুছে-ফেলা)
4. [Auto-Expiry & Approval Lifecycle Rules](#-auto-expiry--approval-lifecycle-rules)
5. [Error Codes & Responses](#-error-codes--responses)

---

## 🔗 API Endpoints Overview

| Side | Method | Endpoint | কাজ (Description) | Auth |
|:---:|:---|:---|:---|:---:|
| Customer | `GET` | `/offers/categories` | ৬টি অফার ক্যাটাগরি (Shopping, Industrial & Hardware, Restaurants, Beauty, Wellness, Travel) | ❌ Optional |
| Customer | `GET` | `/offers/cities` | যেসব শহরে অ্যাক্টিভ অফার আছে তার লিস্ট (বা query সার্চ) | ❌ Optional |
| Customer | `GET` | `/offers` | অনুমোদিত ও মেয়াদ থাকা অফার লিস্ট (`city`, `category_id`, `search`, `page`, `limit`) | ❌ Optional |
| Customer | `GET` | `/offers/:id` | নির্দিষ্ট অফারের পূর্ণ ডিটেইলস, কুপন কোড, Terms & Conditions ও স্টোর তথ্য | ❌ Optional |
| Customer | `GET` | `/offers/:id/items` | ভেন্ডর স্টোর পেজের প্রোডাক্ট ও ডিপার্টমেন্ট ফিল্টার (`All`, `Women`, `Men`, `Kids`, `Home`) | ❌ Optional |
| Customer | `POST` | `/offers/:id/claim` | `COUPON` কপি বা `Shop Now` / ভেন্ডর সাইটে রিডিরেক্ট ট্র্যাক করা | ❌ Optional |
| Vendor | `GET` | `/vendor/offers` | লগইন করা ভেন্ডরের সব অফার (`APPROVED`, `PENDING_ADMIN`, `REJECTED`, `EXPIRED`) | 🔒 Required |
| Vendor | `POST` | `/vendor/offers` | ভেন্ডর অ্যাপ থেকে নতুন অফার ও প্রোডাক্ট আইটেম Admin অনুমোদনের জন্য পাঠানো | 🔒 Required |
| Vendor | `DELETE` | `/vendor/offers/:id` | ভেন্ডরের নিজের নির্দিষ্ট অফার ডিলিট করা | 🔒 Required |

---

# 📱 Customer App APIs

## 1️⃣ GET `/offers/categories` — ৬টি অফার ক্যাটাগরি তালিকা

Offers ট্যাবের শীর্ষে প্রদর্শিত ৬টি প্রধান ক্যাটাগরি (কোনো Cafe ক্যাটাগরি ছাড়া) এবং প্রতিটি ক্যাটাগরিতে অ্যাক্টিভ অফার সংখ্যা রিটার্ন করে।

### **Request:**
```http
GET /api/v1/offers/categories
Authorization: Bearer <token> (Optional)
```

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Offer categories retrieved successfully",
  "data": [
    {
      "id": "shopping",
      "name": "Shopping",
      "subtitle": "Fashion & Lifestyle",
      "image": "imageurl",
      "color": "#E11D48",
      "bg_color": "#FCE7F3",
      "active_offers_count": 12
    },
    {
      "id": "industrial",
      "name": "Industrial & Hardware",
      "subtitle": "Tools & Machinery",
      "image": "imageurl",
      "color": "#D97706",
      "bg_color": "#FEF3C7",
      "active_offers_count": 5
    },
    {
      "id": "restaurants",
      "name": "Restaurants",
      "subtitle": "Dining & Food",
      "image": "imageurl",
      "color": "#16A34A",
      "bg_color": "#DCFCE7",
      "active_offers_count": 8
    },
    {
      "id": "beauty",
      "name": "Beauty",
      "subtitle": "Salons & Parlours",
      "image": "imageurl",
      "color": "#9333EA",
      "bg_color": "#F3E8FF",
      "active_offers_count": 6
    },
    {
      "id": "wellness",
      "name": "Wellness",
      "subtitle": "Spa & Ayurveda",
      "image": "imageurl",
      "color": "#0D9488",
      "bg_color": "#CCFBF1",
      "active_offers_count": 4
    },
    {
      "id": "travel",
      "name": "Travel",
      "subtitle": "Trips & Stays",
      "image": "imageurl",
      "color": "#0284C7",
      "bg_color": "#E0F2FE",
      "active_offers_count": 7
    }
  ]
}
```

---

## 2️⃣ GET `/offers/cities` — অফারের জন্য উপলব্ধ শহর ও লোকেশন

লোকেশন-ভিত্তিক অফার ফিল্টার পিকারে দেখানোর জন্য শহরের তালিকা প্রদান করে।

### **Request:**
```http
GET /api/v1/offers/cities?query=man
```

### **Query Parameters:**

| Parameter | Type | Required | Description |
|:---|:---:|:---:|:---|
| `query` | `string` | ❌ | শহরের নাম দিয়ে সার্চ (যেমন `"man"` → `["Mangalore"]`)। ফাঁকা থাকলে সব শহর আসবে। |

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Offer cities retrieved successfully",
  "data": [
    "Mangalore",
    "Bangalore",
    "Udupi",
    "Kolkata"
  ]
}
```

---

## 3️⃣ GET `/offers` — লোকেশন, ক্যাটাগরি ও সার্চ অনুযায়ী অ্যাক্টিভ অফার তালিকা

কেবলমাত্র অ্যাডমিন কর্তৃক **অনুমোদিত (`APPROVED`)** এবং **মেয়াদ শেষ না হওয়া (`valid_till >= CURRENT_DATE`)** অফারগুলোর তালিকা রিটার্ন করে।

### **Request:**
```http
GET /api/v1/offers?city=Mangalore&category_id=shopping&search=style&page=1&limit=20
Authorization: Bearer <token> (Optional)
```

### **Query Parameters:**

| Parameter | Type | Required | Default | Description / Example |
|:---|:---:|:---:|:---:|:---|
| `city` | `string` | ❌ | `All Cities` | শহর ফিল্টার (যেমন: `Mangalore`, `Kolkata`) |
| `category_id` | `string` | ❌ | `all` | ক্যাটাগরি আইডি (`shopping`, `industrial`, `restaurants`, `beauty`, `wellness`, `travel`, বা `all`) |
| `search` | `string` | ❌ | - | স্টোর নাম, অফার টাইটেল বা কুপন কোড দিয়ে সার্চ |
| `page` | `number` | ❌ | `1` | পেজিনেশন পেজ নম্বর |
| `limit` | `number` | ❌ | `20` | প্রতি পেজে আইটেম সংখ্যা |

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Offers retrieved successfully",
  "data": {
    "items": [
      {
        "id": "off-101",
        "store_name": "StyleHub",
        "store_category": "Fashion & Lifestyle",
        "category_id": "shopping",
        "discount_title": "FLAT 40% OFF",
        "discount_subtitle": "on Selected Products",
        "city": "Mangalore",
        "valid_till": "31 Dec 2026",
        "valid_till_iso": "2026-12-31T23:59:59.000Z",
        "coupon_code": "VCOM40",
        "terms": [
          "Applicable on selected apparel & footwear only.",
          "Cannot be combined with any other promotional vouchers.",
          "Show coupon at billing counter or apply at online checkout."
        ],
        "image_url": "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&auto=format&fit=crop&q=80",
        "gradient_start": "#DC2626",
        "gradient_end": "#EA580C",
        "is_verified": true,
        "vendor_url": "https://vcom.vendor.store/stylehub",
        "address": "City Centre Mall, Ground Floor, Mangalore",
        "phone": "+91 824 244 8899",
        "status": "APPROVED",
        "items": [
          {
            "id": "item-1",
            "name": "Exclusive Collection Jacket",
            "item_category": "Women",
            "offer_price": "₹1,499",
            "original_price": "₹2,499",
            "image_url": "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=400&auto=format&fit=crop&q=80"
          },
          {
            "id": "item-2",
            "name": "Classic Casual Watch",
            "item_category": "Men",
            "offer_price": "₹899",
            "original_price": "₹1,499",
            "image_url": "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400&auto=format&fit=crop&q=80"
          }
        ]
      }
    ],
    "pagination": {
      "current_page": 1,
      "total_pages": 1,
      "total_items": 6,
      "per_page": 20
    }
  }
}
```

---

## 4️⃣ GET `/offers/:id` — নির্দিষ্ট অফারের সম্পূর্ণ বিস্তারিত তথ্য ও শর্তাবলী

Offer Details পেজে (Step 3) সমস্ত তথ্য, কুপন কোড, শর্তাবলী এবং ভেন্ডরের ঠিকানা ও আইটেম প্রদর্শনের জন্য।

### **Request:**
```http
GET /api/v1/offers/off-101
Authorization: Bearer <token> (Optional)
```

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Offer details retrieved successfully",
  "data": {
    "id": "off-101",
    "store_name": "StyleHub",
    "store_category": "Fashion & Lifestyle",
    "category_id": "shopping",
    "discount_title": "FLAT 40% OFF",
    "discount_subtitle": "on Selected Products",
    "city": "Mangalore",
    "valid_till": "31 Dec 2026",
    "valid_till_iso": "2026-12-31T23:59:59.000Z",
    "coupon_code": "VCOM40",
    "description": "Applicable on selected apparel & footwear only.",
    "terms": [
      "Applicable on selected apparel & footwear only.",
      "Cannot be combined with any other promotional vouchers.",
      "Show coupon at billing counter or apply at online checkout.",
      "Valid across all participating StyleHub outlets in Mangalore."
    ],
    "image_url": "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&auto=format&fit=crop&q=80",
    "gradient_start": "#DC2626",
    "gradient_end": "#EA580C",
    "is_verified": true,
    "vendor_url": "https://vcom.vendor.store/stylehub",
    "address": "City Centre Mall, Ground Floor, Mangalore",
    "phone": "+91 824 244 8899",
    "status": "APPROVED",
    
  }
}
```

---

## 5️⃣ GET `/offers/:id/items` — ভেন্ডর স্টোরের অফারকৃত পণ্যের তালিকা

Vendor Store স্ক্রিনে (Step 4) ডিপার্টমেন্ট (`All`, `Women`, `Men`, `Kids`) অনুযায়ী পণ্য ফিল্টার করার জন্য।

### **Request:**
```http
GET /api/v1/offers/off-101/items?department=Women
```

### **Query Parameters:**

| Parameter | Type | Required | Default | Description |
|:---|:---:|:---:|:---:|:---|
| `department` | `string` | ❌ | `All` | অ্যাডমিন প্যানেলের `/admin/offers/departments` থেকে আসা ডিপার্টমেন্ট নাম (যেমন: `All`, `Women`, `Men`, `Kids`, `Home` ইত্যাদি) |

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Vendor offer items retrieved successfully",
  "departments": [
    "All",
    "Women",
    "Men",
    "Kids",
    "Home"
  ],
  "data": [
    {
      "id": "item-1",
      "name": "Exclusive Collection Jacket",
      "item_category": "Women",
      "offer_price": "₹1,499",
      "original_price": "₹2,499",
      "image_url": "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=400&auto=format&fit=crop&q=80"
    }
  ]
}
```

---

## 6️⃣ POST `/offers/:id/claim` — কুপন কপি ও ভেন্ডর রিডিরেক্ট ট্র্যাকিং

কাস্টমার যখন **Copy Coupon**, **Shop Now** অথবা **Shop directly on vendor's site** বাটনে ক্লিক করে, তখন অ্যানালিটিক্স ও কুপন অ্যাক্টিভেশন রেকর্ড করার জন্য।

### **Request:**
```http
POST /api/v1/offers/off-101/claim
Content-Type: application/json
Authorization: Bearer <token> (Optional)
```
```json
{
  "action": "vendor_redirect",
  "coupon_code": "VCOM40"
}
```

### **Body Fields:**

| Field | Type | Required | Allowed Values |
|:---|:---:|:---:|:---|
| `action` | `string` | ✅ | `"coupon_copy"`, `"shop_now"`, `"vendor_redirect"` |
| `coupon_code` | `string` | ❌ | সংশ্লিষ্ট কুপন কোড (যেমন `"VCOM40"`) |

### **Success Response `200 OK`:**
```json
{
  "success": true,
  "message": "Offer coupon activated successfully",
  "data": {
    "offer_id": "off-101",
    "coupon_code": "VCOM40",
    "vendor_url": "https://vcom.vendor.store/stylehub",
    "activated_at": "2026-12-01T15:30:00.000Z"
  }
}
```
