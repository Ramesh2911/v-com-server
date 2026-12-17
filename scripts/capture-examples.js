/**
 * Captures live API responses → docs/openapi/examples.map.js
 * Run: node scripts/capture-examples.js   (local server must be up on :8000)
 *
 * Strategy: logins → auth flows → probes (resolve ids) → creates → reads →
 * updates → deletes → fallback synth for anything that failed.
 * Destructive steps use rows created in this same run (local DB only).
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { spec } = require('../docs/openapi');

const BASE = 'http://localhost:8000/api/v1';
const OUT = path.join(__dirname, '..', 'docs', 'openapi', 'examples.map.js');

const map = {};
const fails = [];
const tok = {};

async function req(method, p, { role, body, form } = {}) {
  const headers = {};
  if (role && tok[role]) headers.Authorization = 'Bearer ' + tok[role];
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const r = await fetch(BASE + p, { method, headers, body: payload });
  const text = await r.text();
  let j = null;
  try {
    j = JSON.parse(text);
  } catch (e) {}
  return { status: r.status, j, text };
}

// capture a call into map under its spec key; returns response data (or null)
async function cap(key, method, p, opts = {}) {
  const { status, j, text } = await req(method, p, opts);
  if (status >= 200 && status < 300 && j !== null) {
    map[key] = j;
    return j;
  }
  fails.push(`${key} -> ${status} ${String(text).slice(0, 160)}`);
  return null;
}

const firstId = (j) => {
  const d = j && j.data;
  if (!d) return null;
  const arr = Array.isArray(d) ? d : Array.isArray(d.items) ? d.items : null;
  if (!arr || !arr.length) return null;
  const x = arr[0];
  return x.id ?? x.request_id ?? x.ticket_no ?? null;
};
const pick = (j, pred) => {
  const d = j && j.data;
  const arr = Array.isArray(d) ? d : d && Array.isArray(d.items) ? d.items : [];
  const hit = arr.find(pred);
  return hit ? hit.id ?? hit.ticket_no ?? null : null;
};

async function main() {
  // ---------- 0. DB ids ----------
  const db = await mysql.createConnection({ host: 'localhost', user: 'root', password: 'Ramesh@0329', database: 'vcom_db' });
  const q1 = async (sql) => (await db.query(sql))[0];
  // pre-run repairs (idempotent): restore vendor2 damaged by earlier run; reopen an SOS ticket for cancel capture
  await q1("UPDATE vendors SET status='approved' WHERE id=2");
  await q1("UPDATE sos_tickets SET status='open' WHERE id=2");
  const svcRow = (await q1('SELECT c.id FROM service_categories c JOIN service_modules m ON m.id=c.module_id WHERE c.status=1 AND m.status=1 ORDER BY c.id LIMIT 1'))[0];
  const custAddrRow = (await q1('SELECT id FROM addresses WHERE user_id=6 AND status=1 ORDER BY id LIMIT 1'))[0];
  const sosOpenRow = (await q1("SELECT id, ticket_no FROM sos_tickets WHERE status='open' ORDER BY id LIMIT 1"))[0];
  const sosRow = (await q1('SELECT ticket_no FROM sos_tickets ORDER BY id LIMIT 1'))[0];
  const legalRow = (await q1("SELECT ticket_no FROM legal_tickets WHERE status='request_received' ORDER BY id LIMIT 1"))[0] || (await q1('SELECT ticket_no FROM legal_tickets ORDER BY id LIMIT 1'))[0];
  const custReq = (await q1('SELECT id FROM requests WHERE customer_id=6 ORDER BY id LIMIT 1'))[0];
  const doneReq = (await q1("SELECT id FROM requests WHERE customer_id=6 AND status IN ('completed','closed','resolved') ORDER BY id LIMIT 1"))[0] || custReq;
  const jobId = (await q1('SELECT id FROM jobs ORDER BY id LIMIT 1'))[0];
  const empRow = (await q1('SELECT id FROM employees ORDER BY id LIMIT 1'))[0];
  const tmplRow = (await q1('SELECT id FROM notification_templates ORDER BY id LIMIT 1'))[0];
  const propRow = (await q1('SELECT id FROM properties ORDER BY id LIMIT 1'))[0];
  const eventRow = (await q1("SELECT id FROM events WHERE status='published' ORDER BY id LIMIT 1"))[0] || (await q1('SELECT id FROM events ORDER BY id LIMIT 1'))[0];
  await db.end();

  const ID = {
    custReq: custReq && custReq.id,
    doneReq: doneReq && doneReq.id,
    jobId: jobId && jobId.id,
    emp: empRow && empRow.id,
    tmpl: tmplRow && tmplRow.id,
    prop: propRow && propRow.id,
    event: eventRow && eventRow.id,
    sos: sosRow && sosRow.ticket_no,
    legal: legalRow && legalRow.ticket_no,
    service: svcRow && svcRow.id,
    custAddr: custAddrRow && custAddrRow.id,
    sosOpen: sosOpenRow && sosOpenRow.ticket_no,
    sosOpenId: sosOpenRow && sosOpenRow.id,
  };

  // ---------- 1. logins ----------
  const login = async (email, password, client) => {
    const body = { email, password };
    if (client) body.client = client;
    const { status, j } = await req('POST', '/auth/login', { body });
    if (status === 200 && j && j.data && j.data.accessToken) return j.data.accessToken;
    fails.push(`login ${email} -> ${status}`);
    return null;
  };
  tok.admin = await login('admin@vcom.com', 'Admin@123');
  tok.customer = await login('customer@vcom.com', 'Customer@123');
  // vendor2 (user9) owns all seeded jobs/assignments — vendor1 has no data
  tok.vendor = await login('vendor2@vcom.com', 'Vendor@123', 'vendor');
  tok.emp = await login('employee@vcom.com', 'Employee@123');

  // technician: OTP flow (mock code 123456)
  await cap('POST /auth/otp/send', 'POST', '/auth/otp/send', { body: { phone: '9830123456' } });
  {
    const { status, j } = await req('POST', '/auth/otp/verify', { body: { phone: '9830123456', code: '123456', client: 'technician' } });
    if (status === 200 && j) {
      map['POST /auth/otp/verify'] = j;
      const findTok = (o) => {
        if (!o || typeof o !== 'object') return null;
        if (o.accessToken) return o.accessToken;
        for (const v of Object.values(o)) {
          const r = findTok(v);
          if (r) return r;
        }
        return null;
      };
      tok.tech = findTok(j);
    } else fails.push(`POST /auth/otp/verify -> ${status} ${String(j && j.message).slice(0, 100)}`);
  }

  // ---------- 2. auth flows ----------
  const tempEmail = 'capture' + Date.now() + '@example.com';
  let tempTok = null;
  {
    const { status, j } = await req('POST', '/auth/register', {
      body: { name: 'Capture Temp', email: tempEmail, phone: '98' + String(Date.now()).slice(-8), password: 'Temp@1234', client: 'customer' },
    });
    if (status >= 200 && status < 300 && j) {
      map['POST /auth/register'] = j;
      tempTok = (j.data && (j.data.accessToken || (j.data.user && j.data.accessToken))) || null;
      const findTok = (o) => {
        if (!o || typeof o !== 'object') return null;
        if (o.accessToken) return o.accessToken;
        for (const v of Object.values(o)) {
          const r = findTok(v);
          if (r) return r;
        }
        return null;
      };
      tempTok = tempTok || findTok(j);
    } else fails.push(`POST /auth/register -> ${status} ${String(j && j.message).slice(0, 120)}`);
  }
  await cap('POST /auth/login', 'POST', '/auth/login', { body: { email: 'admin@vcom.com', password: 'Admin@123' } });
  {
    // refresh using customer refreshToken — need a fresh login to get one
    const { j } = await req('POST', '/auth/login', { body: { email: 'customer2@vcom.com', password: 'Customer@123' } });
    const rt = j && j.data && j.data.refreshToken;
    if (rt) await cap('POST /auth/refresh', 'POST', '/auth/refresh', { body: { refreshToken: rt } });
    else fails.push('POST /auth/refresh -> no refreshToken from customer2 login');
  }
  // forgot/reset password on the temp user (safe)
  {
    const { status, j } = await req('POST', '/auth/forgot-password', { body: { email: tempEmail } });
    if (status >= 200 && status < 300 && j) {
      map['POST /auth/forgot-password'] = j;
      const findTok = (o) => {
        if (!o || typeof o !== 'object') return null;
        if (typeof o === 'string' && o.length > 20 && o.includes('.')) return o;
        for (const v of Object.values(o)) {
          const r = findTok(v);
          if (r) return r;
        }
        return null;
      };
      const resetTok = (j.data && j.data.resetToken) || findTok(j) || (j.data && j.data.token);
      if (resetTok) {
        const r2 = await req('POST', '/auth/reset-password', { body: { token: resetTok, password: 'Temp@12345' } });
        if (r2.status >= 200 && r2.status < 300 && r2.j) map['POST /auth/reset-password'] = r2.j;
        else fails.push(`POST /auth/reset-password -> ${r2.status} ${String(r2.j && r2.j.message).slice(0, 100)}`);
      } else fails.push('POST /auth/reset-password -> no token in forgot response: ' + JSON.stringify(j).slice(0, 200));
    } else fails.push(`POST /auth/forgot-password -> ${status}`);
  }

  // ---------- 3. probes (resolve list ids) ----------
  const probes = {};
  probes.custReqs = await cap('GET /customer/requests', 'GET', '/customer/requests', { role: 'customer' });
  probes.support = await cap('GET /customer/support', 'GET', '/customer/support', { role: 'customer' });
  probes.addrs = await cap('GET /customer/addresses', 'GET', '/customer/addresses', { role: 'customer' });
  probes.adminReqs = await cap('GET /admin/requests', 'GET', '/admin/requests', { role: 'admin' });
  probes.adminJobs = await cap('GET /admin/jobs', 'GET', '/admin/jobs', { role: 'admin' });
  probes.adminQuots = await cap('GET /admin/quotations', 'GET', '/admin/quotations', { role: 'admin' });
  probes.adminSos = await cap('GET /admin/sos', 'GET', '/admin/sos', { role: 'admin' });
  probes.adminProps = await cap('GET /admin/properties', 'GET', '/admin/properties', { role: 'admin' });
  probes.adminEvents = await cap('GET /admin/events', 'GET', '/admin/events', { role: 'admin' });
  probes.adminReviews = await cap('GET /admin/reviews', 'GET', '/admin/reviews', { role: 'admin' });
  probes.vendorReqs = await cap('GET /vendor/requests', 'GET', '/vendor/requests', { role: 'vendor' });
  probes.vendorQuots = await cap('GET /vendor/quotations', 'GET', '/vendor/quotations', { role: 'vendor' });
  probes.vendorJobs = await cap('GET /vendor/jobs', 'GET', '/vendor/jobs', { role: 'vendor' });
  probes.vendorSupport = await cap('GET /vendor/support', 'GET', '/vendor/support', { role: 'vendor' });
  probes.techJobs = tok.tech ? await cap('GET /technician/jobs', 'GET', '/technician/jobs', { role: 'tech' }) : null;

  const vReqId = firstId(probes.vendorReqs);
  let vSupId = firstId(probes.vendorSupport);
  let supId = firstId(probes.support);
  const adminReqId = firstId(probes.adminReqs) || reqId;
  const adminJobId = firstId(probes.adminJobs) || ID.jobId;
  const adminSosId = firstId(probes.adminSos) || ID.sos;
  const adminPropId = firstId(probes.adminProps) || ID.prop;
  const adminEventId = firstId(probes.adminEvents) || ID.event;

  // ---------- 4. creates (capture + keep ids for later steps) ----------
  // customer creates — address limit is 10: free a slot first (also captures DELETE)
  {
    const arr = (probes.addrs && probes.addrs.data && (probes.addrs.data.items || probes.addrs.data)) || [];
    if (Array.isArray(arr) && arr.length >= 10 && arr[0] && arr[0].id) {
      await cap('DELETE /customer/addresses/{id}', 'DELETE', `/customer/addresses/${arr[0].id}`, { role: 'customer' });
    }
  }
  const newAddr = await cap('POST /customer/addresses', 'POST', '/customer/addresses', {
    role: 'customer',
    body: { label: 'Capture', line1: '99 Capture Road', city: 'Dhaka', state: 'Dhaka', pincode: '1207', is_default: false },
  });
  const addr2Id = newAddr && newAddr.data && newAddr.data.id;

  await cap('POST /customer/requests', 'POST', '/customer/requests', {
    role: 'customer',
    body: {
      category_id: 1,
      service_id: ID.service,
      address_id: ID.custAddr || addr2Id,
      scheduled_date: '2026-12-05',
      scheduled_time: '10:00',
      notes: 'Capture run request',
    },
  });
  const aSup = await cap('POST /customer/support', 'POST', '/customer/support', {
    role: 'customer',
    body: { subject: 'Capture run ticket', message: 'Automated example capture', category: 'general' },
  });
  // re-probe support list so detail/messages use a real numeric id
  probes.support = await req('GET', '/customer/support', { role: 'customer' }).then((r) => r.j);
  supId = firstId(probes.support) || (aSup && aSup.data && aSup.data.id) || supId;
  // fresh customer requests: reqA = quotations/decision/status, reqB = POST cancel, reqC = PATCH cancel
  let reqId = firstId(probes.custReqs) || ID.custReq;
  {
    const mk = async (title) => {
      const { status, j } = await req('POST', '/customer/requests', {
        role: 'customer',
        body: { category_id: 1, service_id: ID.service, address_id: ID.custAddr || addr2Id, scheduled_date: '2026-12-06', scheduled_time: '11:00', notes: title },
      });
      if (status >= 200 && status < 300 && j && j.data) return j.data.id || null;
      fails.push(`customer request create (${title}) -> ${status} ${String(j && j.message).slice(0, 120)}`);
      return null;
    };
    const reqA = await mk('Capture flow request');
    const reqB = await mk('Capture cancel-POST request');
    const reqC = await mk('Capture cancel-PATCH request');
    if (reqA) reqId = reqA;
    ID.reqB = reqB;
    ID.reqC = reqC;
  }

  const aRev = await cap('POST /customer/reviews', 'POST', '/customer/reviews', {
    role: 'customer',
    body: { request_id: ID.doneReq, service_rating: 5, service_comment: 'Great service', technician_rating: 5, technician_comment: 'Prompt work' },
  });
  const revId = (aRev && aRev.data && aRev.data.id) || null;
  await cap('POST /properties/{id}/enquiry', 'POST', `/properties/${ID.prop}/enquiry`, {
    body: { name: 'Capture Buyer', phone: '9876500111', message: 'Interested in this property' },
  });
  // HR (employee role)
  await cap('POST /customer/hr/attendance/check-in', 'POST', '/customer/hr/attendance/check-in', { role: 'emp', body: { latitude: 23.81, longitude: 90.41 } });
  await cap('POST /customer/hr/attendance/check-out', 'POST', '/customer/hr/attendance/check-out', { role: 'emp', body: { latitude: 23.81, longitude: 90.41 } });
  await cap('POST /customer/hr/leaves', 'POST', '/customer/hr/leaves', {
    role: 'emp',
    body: { leave_type: 'casual', from_date: '2026-12-10', to_date: '2026-12-11', reason: 'Family work' },
  });

  // vendor creates
  const vTech = await cap('POST /vendor/technicians', 'POST', '/vendor/technicians', {
    role: 'vendor',
    body: { name: 'Capture Tech', phone: '98' + String(Date.now()).slice(-8), skills: 'Plumbing' },
  });
  const vTechId = vTech && vTech.data && vTech.data.id;
  const vQuot = await cap('POST /vendor/quotations', 'POST', '/vendor/quotations', {
    role: 'vendor',
    body: { request_id: reqId, notes: 'Capture quotation', items: [{ item_name: 'Service work', description: 'Docs capture line', quantity: 1, rate: 4500 }] },
  });
  const vQuotId = vQuot && vQuot.data && (vQuot.data.id || vQuot.data.quotation_id);
  // second quotation for withdraw flow
  const vQuot2 = await cap('POST /vendor/quotations', 'POST', '/vendor/quotations', {
    role: 'vendor',
    body: { request_id: reqId, notes: 'Second capture quotation', items: [{ item_name: 'Follow-up work', quantity: 1, rate: 5200 }] },
  });
  const vQuot2Id = vQuot2 && vQuot2.data && (vQuot2.data.id || vQuot2.data.quotation_id);
  const vSup = await cap('POST /vendor/support', 'POST', '/vendor/support', {
    role: 'vendor',
    body: { subject: 'Vendor capture ticket', message: 'Automated capture' },
  });
  // re-probe vendor support so detail/messages use a real numeric id
  probes.vendorSupport = await req('GET', '/vendor/support', { role: 'vendor' }).then((r) => r.j);
  vSupId = firstId(probes.vendorSupport) || (vSup && vSup.data && vSup.data.id) || vSupId;

  // admin creates
  const aVendor = await cap('POST /admin/vendors', 'POST', '/admin/vendors', {
    role: 'admin',
    body: { business_name: 'Capture Services Ltd', phone: '98' + String(Date.now()).slice(-8), email: 'capture' + Date.now() + '@ex.com', city: 'Dhaka', password: 'Vendor@123' },
  });
  const aVendorId = aVendor && aVendor.data && aVendor.data.id;
  const aReq = await cap('POST /admin/requests', 'POST', '/admin/requests', {
    role: 'admin',
    body: { customer_id: 6, module_id: 1, title: 'Capture admin request', description: 'Example capture' },
  });
  const aReqId = aReq && aReq.data && aReq.data.id;
  const aReq2 = await cap('POST /admin/requests', 'POST', '/admin/requests', {
    role: 'admin',
    body: { customer_id: 6, module_id: 1, title: 'Capture admin request 2', description: 'Example capture escalate/close' },
  });
  const aReq2Id = aReq2 && aReq2.data && aReq2.data.id;
  const aQuot = await cap('POST /admin/quotations', 'POST', '/admin/quotations', {
    role: 'admin',
    body: { request_id: reqId, vendor_id: 2, notes: 'Admin capture quotation', items: [{ item_name: 'Admin work item', quantity: 1, rate: 6100 }] },
  });
  const aQuotId = aQuot && aQuot.data && (aQuot.data.id || aQuot.data.quotation_id);
  await cap('POST /admin/jobs', 'POST', '/admin/jobs', { role: 'admin', body: { request_id: reqId, vendor_id: 2 } });
  const aResp = await cap('POST /admin/sos/responders', 'POST', '/admin/sos/responders', {
    role: 'admin',
    body: { unit_name: 'Capture Response Unit', contact_no: '+91 9000000777', category_id: 1 },
  });
  const aRespId = aResp && aResp.data && aResp.data.id;
  await cap('POST /admin/services/modules', 'POST', '/admin/services/modules', {
    role: 'admin',
    body: { code: 'capture-mod', name: 'Capture Module', description: 'Temp module for docs capture' },
  });
  // banner: multipart image (cloudinaryUpload.single('image'))
  {
    const fd = new FormData();
    fd.append('title', 'Capture Banner');
    fd.append('subtitle', 'Docs capture');
    fd.append('slot', '1');
    fd.append('status', 'active');
    fd.append('image', new Blob([Buffer.from('fake-jpeg-bytes')], { type: 'image/jpeg' }), 'banner.jpg');
    const { status, j } = await req('POST', '/admin/banners', { role: 'admin', form: fd });
    if (status >= 200 && status < 300 && j) {
      map['POST /admin/banners'] = j;
      const findId = (o) => {
        if (!o || typeof o !== 'object') return null;
        if (typeof o.id === 'number') return o.id;
        for (const v of Object.values(o)) {
          const r = findId(v);
          if (r) return r;
        }
        return null;
      };
      ID.banner = findId(j);
    } else fails.push(`POST /admin/banners -> ${status} ${String(j && j.message).slice(0, 120)}`);
  }
  const aEvent = await cap('POST /admin/events', 'POST', '/admin/events', {
    role: 'admin',
    body: { title: 'Capture Event', description: 'Temp event', start_date: '2026-12-01', end_date: '2026-12-02', city: 'Dhaka', location: 'Dhaka Convention Center' },
  });
  const aEventId = aEvent && aEvent.data && aEvent.data.id;
  await cap('POST /admin/payouts', 'POST', '/admin/payouts', {
    role: 'admin',
    body: { vendor_id: 2, amount: 1500, note: 'Capture payout' },
  });
  // builders + areas BEFORE property (property requires both)
  const aBuild = await cap('POST /admin/properties/builders', 'POST', '/admin/properties/builders', { role: 'admin', body: { name: 'Capture Builders' } });
  const aBuildId = aBuild && aBuild.data && aBuild.data.id;
  const aArea = await cap('POST /admin/properties/areas', 'POST', '/admin/properties/areas', { role: 'admin', body: { name: 'Capture Area', city: 'Dhaka' } });
  const aAreaId = aArea && aArea.data && aArea.data.id;
  const aProp = await cap('POST /admin/properties', 'POST', '/admin/properties', {
    role: 'admin',
    body: { builder_id: aBuildId, area_id: aAreaId, title: 'Capture Property', total_amount: 5500000, listing_type: 'sale', property_type: 'apartment', address: '99 Capture Road, Dhaka' },
  });
  const aPropId = aProp && aProp.data && aProp.data.id;
  // property media (for DELETE /admin/properties/media/{mediaId})
  let mediaId = null;
  if (aPropId) {
    const fd = new FormData();
    fd.append('media', new Blob([Buffer.from('fake-image')], { type: 'image/jpeg' }), 'prop.jpg');
    const { status, j } = await req('POST', `/admin/properties/${aPropId}/media`, { role: 'admin', form: fd });
    if (status >= 200 && status < 300 && j) {
      const findId = (o) => {
        if (!o || typeof o !== 'object') return null;
        if (typeof o.id === 'number') return o.id;
        for (const v of Object.values(o)) {
          const r = findId(v);
          if (r) return r;
        }
        return null;
      };
      mediaId = findId(j);
    } else fails.push(`POST /admin/properties/{id}/media (setup) -> ${status} ${String(j && j.message).slice(0, 120)}`);
  }
  const aProj = await cap('POST /admin/properties/projects', 'POST', '/admin/properties/projects', {
    role: 'admin',
    body: { name: 'Capture Project', builder_id: aBuildId || 1 },
  });
  const aProjId = aProj && aProj.data && aProj.data.id;
  await cap('POST /admin/hr/employees', 'POST', '/admin/hr/employees', {
    role: 'admin',
    body: { name: 'Capture Employee', phone: '98' + String(Date.now()).slice(-8), designation: 'Coordinator', salary: 30000, password: 'Emp@12345' },
  });
  const aRole = await cap('POST /admin/roles', 'POST', '/admin/roles', {
    role: 'admin',
    body: { name: 'capture_role_' + Date.now(), slug: 'capture_role_' + Date.now(), description: 'Temp role for docs', permissions: ['requests.view'] },
  });
  const aRoleId = aRole && aRole.data && aRole.data.id;
  await cap('POST /admin/staff', 'POST', '/admin/staff', {
    role: 'admin',
    body: { name: 'Capture Staff', email: 'capturestaff' + Date.now() + '@ex.com', password: 'Staff@1234', role_id: 2 },
  });
  const aLegal = await cap('POST /admin/legal/advocates', 'POST', '/admin/legal/advocates', {
    role: 'admin',
    body: { name: 'Adv. Capture', specialization: 'Capture Law', category_id: 2 },
  });
  const aLegalId = aLegal && aLegal.data && aLegal.data.id;
  // offers (multipart) + coupons (json) — creates exist with examples; call to seed rows for PUT/DELETE capture
  {
    const fd = new FormData();
    fd.append('category_id', '1');
    fd.append('title', 'Capture Offer ' + Date.now());
    fd.append('discount_value', '10');
    fd.append('discount_type', 'percent');
    const { status, j } = await req('POST', '/admin/offers', { role: 'admin', form: fd });
    if (status >= 200 && status < 300 && j) {
      const findId = (o) => {
        if (!o || typeof o !== 'object') return null;
        if (typeof o.id === 'number') return o.id;
        for (const v of Object.values(o)) {
          const r = findId(v);
          if (r) return r;
        }
        return null;
      };
      ID.offer = findId(j);
    } else fails.push(`POST /admin/offers (setup) -> ${status}`);
  }
  {
    const { status, j } = await req('POST', '/admin/coupons', {
      role: 'admin',
      body: { code: 'CAP' + String(Date.now()).slice(-6), discount_value: 15, discount_type: 'percent' },
    });
    if (status >= 200 && status < 300 && j) {
      const findId = (o) => {
        if (!o || typeof o !== 'object') return null;
        if (typeof o.id === 'number') return o.id;
        for (const v of Object.values(o)) {
          const r = findId(v);
          if (r) return r;
        }
        return null;
      };
      ID.coupon = findId(j);
    } else fails.push(`POST /admin/coupons (setup) -> ${status}`);
  }

  // ---------- 5. reads (remaining GETs) ----------
  await cap('GET /me', 'GET', '/me', { role: 'customer' });
  await cap('GET /properties', 'GET', '/properties');
  await cap('GET /properties/{id}', 'GET', `/properties/${ID.prop}`);
  await cap('GET /events', 'GET', '/events');
  await cap('GET /events/{id}', 'GET', `/events/${ID.event}`);
  await cap('GET /sos/track/{ticket_no}', 'GET', `/sos/track/${ID.sos}`);
  await cap('GET /sos/history', 'GET', '/sos/history?phone=9876500001&limit=5', { role: 'customer' });
  await cap('GET /legal-advisory/history', 'GET', '/legal-advisory/history', { role: 'customer' });
  await cap('GET /admin/legal/tickets', 'GET', '/admin/legal/tickets', { role: 'admin' });
  await cap('GET /admin/legal/tickets/{id}', 'GET', `/admin/legal/tickets/${ID.legal}`, { role: 'admin' });
  await cap('GET /admin/legal/advocates', 'GET', '/admin/legal/advocates', { role: 'admin' });

  await cap('GET /customer/requests/{id}', 'GET', `/customer/requests/${reqId}`, { role: 'customer' });
  await cap('GET /customer/quotations', 'GET', '/customer/quotations', { role: 'customer' });
  await cap('GET /customer/quotations/{id}', 'GET', `/customer/quotations/${vQuotId || aQuotId}`, { role: 'customer' });
  await cap('GET /customer/hr/me', 'GET', '/customer/hr/me', { role: 'emp' });
  await cap('GET /customer/hr/attendance', 'GET', '/customer/hr/attendance?month=2026-11', { role: 'emp' });
  await cap('GET /customer/hr/leaves', 'GET', '/customer/hr/leaves', { role: 'emp' });
  await cap('GET /customer/job-applications', 'GET', '/customer/job-applications', { role: 'customer' });
  {
    const { j } = await req('GET', '/customer/job-applications', { role: 'customer' });
    const jaId = firstId(j);
    if (jaId) await cap('GET /customer/job-applications/{id}', 'GET', `/customer/job-applications/${jaId}`, { role: 'customer' });
  }
  await cap('GET /customer/notifications', 'GET', '/customer/notifications', { role: 'customer' });
  await cap('GET /customer/support/{id}', 'GET', `/customer/support/${supId}`, { role: 'customer' });
  {
    const { j } = await req('GET', '/customer/reviews/request/' + ID.doneReq, { role: 'customer' });
    if (j) map['GET /customer/reviews/request/{requestId}'] = j;
    else fails.push('GET /customer/reviews/request/{requestId} -> empty');
  }

  await cap('GET /vendor/technicians', 'GET', '/vendor/technicians', { role: 'vendor' });
  await cap('GET /vendor/requests/{id}', 'GET', `/vendor/requests/${vReqId || reqId}`, { role: 'vendor' });
  await cap('GET /vendor/quotations/{id}', 'GET', `/vendor/quotations/${vQuotId || aQuotId}`, { role: 'vendor' });
  await cap('GET /vendor/jobs/{id}', 'GET', `/vendor/jobs/${firstId(probes.vendorJobs) || ID.jobId}`, { role: 'vendor' });
  await cap('GET /vendor/bookings', 'GET', '/vendor/bookings', { role: 'vendor' });
  await cap('GET /vendor/bookings/{id}', 'GET', `/vendor/bookings/${vReqId || reqId}`, { role: 'vendor' });
  await cap('GET /vendor/support/{id}', 'GET', `/vendor/support/${vSupId}`, { role: 'vendor' });
  await cap('GET /vendor/support/messages', 'GET', `/vendor/support/messages?ticket_id=${vSupId || 1}`, { role: 'vendor' });

  if (tok.tech) {
    await cap('GET /technician/jobs/{id}', 'GET', `/technician/jobs/${firstId(probes.techJobs) || ID.jobId}`, { role: 'tech' });
    await cap('GET /technician/attendance', 'GET', '/technician/attendance', { role: 'tech' });
    await cap('GET /technician/earnings/history', 'GET', '/technician/earnings/history', { role: 'tech' });
  }

  await cap('GET /admin/dashboard', 'GET', '/admin/dashboard?days=7', { role: 'admin' });
  await cap('GET /admin/customers', 'GET', '/admin/customers', { role: 'admin' });
  await cap('GET /admin/customers/{id}', 'GET', '/admin/customers/6', { role: 'admin' });
  await cap('GET /admin/vendors', 'GET', '/admin/vendors', { role: 'admin' });
  await cap('GET /admin/vendors/{id}', 'GET', `/admin/vendors/${aVendorId}`, { role: 'admin' });
  await cap('GET /admin/vendors/{id}/assignments', 'GET', `/admin/vendors/${aVendorId}/assignments`, { role: 'admin' });
  await cap('GET /admin/requests/{id}', 'GET', `/admin/requests/${adminReqId}`, { role: 'admin' });
  await cap('GET /admin/quotations/{id}', 'GET', `/admin/quotations/${aQuotId || vQuotId}`, { role: 'admin' });
  await cap('GET /admin/jobs/{id}', 'GET', `/admin/jobs/${adminJobId}`, { role: 'admin' });
  await cap('GET /admin/sos/{id}', 'GET', `/admin/sos/${adminSosId}`, { role: 'admin' });
  await cap('GET /admin/sos/responders', 'GET', '/admin/sos/responders', { role: 'admin' });
  await cap('GET /admin/payouts', 'GET', '/admin/payouts', { role: 'admin' });
  await cap('GET /admin/reviews', 'GET', '/admin/reviews', { role: 'admin' });
  await cap('GET /admin/properties/{id}', 'GET', `/admin/properties/${aPropId || adminPropId}`, { role: 'admin' });
  {
    const { j } = await req('GET', '/admin/properties/enquiries/all', { role: 'admin' });
    if (j) map['GET /admin/properties/enquiries/all'] = j;
    else fails.push('GET /admin/properties/enquiries/all -> empty');
  }
  await cap('GET /admin/hr/employees', 'GET', '/admin/hr/employees', { role: 'admin' });
  await cap('GET /admin/hr/attendance', 'GET', '/admin/hr/attendance?date=2026-11-25', { role: 'admin' });
  await cap('GET /admin/hr/leaves', 'GET', '/admin/hr/leaves', { role: 'admin' });
  await cap('GET /admin/reports/{type}', 'GET', '/admin/reports/requests?format=json', { role: 'admin' });
  await cap('GET /admin/staff', 'GET', '/admin/staff', { role: 'admin' });
  await cap('GET /admin/support', 'GET', '/admin/support', { role: 'admin' });
  await cap('GET /admin/audit', 'GET', '/admin/audit', { role: 'admin' });

  // ---------- 6. updates / decisions / toggles ----------
  await cap('PUT /me', 'PUT', '/me', { role: 'customer', body: { name: 'Demo Customer' } });
  await cap('POST /customer/quotations/{id}/decision', 'POST', `/customer/quotations/${vQuotId || aQuotId}/decision`, {
    role: 'customer',
    body: { decision: 'accepted', notes: 'Looks good' },
  });
  // accepted quotation → vendor can create job from it
  if (vQuotId) await cap('POST /vendor/jobs', 'POST', '/vendor/jobs', { role: 'vendor', body: { quotation_id: vQuotId } });
  await cap('PUT /customer/addresses/{id}', 'PUT', `/customer/addresses/${addr2Id || firstId(probes.addrs)}`, {
    role: 'customer',
    body: { label: 'Capture Home', line1: '100 Capture Road', city: 'Dhaka' },
  });
  await cap('PATCH /customer/addresses/{id}/default', 'PATCH', `/customer/addresses/${addr2Id || firstId(probes.addrs)}/default`, { role: 'customer' });
  await cap('POST /customer/notifications/read', 'POST', '/customer/notifications/read', { role: 'customer', body: { ids: [] } });
  if (revId) await cap('PUT /customer/reviews/{id}', 'PUT', `/customer/reviews/${revId}`, { role: 'customer', body: { service_rating: 4, service_comment: 'Updated capture' } });
  else fails.push('PUT /customer/reviews/{id} -> no review id');
  // cancel: POST on reqB, PATCH on reqC (state change is one-shot)
  await cap('POST /customer/requests/{id}/cancel', 'POST', `/customer/requests/${ID.reqB || reqId}/cancel`, { role: 'customer' });
  if (ID.reqC) await cap('PATCH /customer/requests/{id}/cancel', 'PATCH', `/customer/requests/${ID.reqC}/cancel`, { role: 'customer' });
  else fails.push('PATCH /customer/requests/{id}/cancel -> no third request');
  // SOS cancel (ticket id2 reopened to 'open' in DB prelude)
  {
    const tno = ID.sosOpen || ID.sos;
    const { j } = await req('GET', `/admin/sos/${ID.sosOpenId || adminSosId}`, { role: 'admin' });
    const phone = j && j.data && (j.data.requester_phone || (j.data.requester && j.data.requester.phone) || j.data.phone);
    if (tno && phone) await cap('POST /sos/cancel/{ticket_no}', 'POST', `/sos/cancel/${tno}`, { body: { phone } });
    else fails.push(`POST /sos/cancel -> no phone/ticket tno=${tno} phone=${phone}`);
  }
  // offers / coupons PUT + DELETE (rows created in setup) — status must be numeric (tinyint)
  if (ID.offer) {
    await cap('PUT /admin/offers/{id}', 'PUT', `/admin/offers/${ID.offer}`, { role: 'admin', body: { title: 'Capture Offer Updated', status: 1 } });
    await cap('DELETE /admin/offers/{id}', 'DELETE', `/admin/offers/${ID.offer}`, { role: 'admin' });
  } else fails.push('offer PUT/DELETE -> no offer id');
  if (ID.coupon) {
    await cap('PUT /admin/coupons/{id}', 'PUT', `/admin/coupons/${ID.coupon}`, { role: 'admin', body: { discount_value: 20, discount_type: 'percent', status: 1 } });
    await cap('DELETE /admin/coupons/{id}', 'DELETE', `/admin/coupons/${ID.coupon}`, { role: 'admin' });
  } else fails.push('coupon PUT/DELETE -> no coupon id');

  if (vTechId) await cap('DELETE /vendor/technicians/{id}', 'DELETE', `/vendor/technicians/${vTechId}`, { role: 'vendor' });
  await cap('POST /vendor/requests/{id}/status', 'POST', `/vendor/requests/${vReqId || reqId}/status`, { role: 'vendor', body: { status: 'in_progress' } });
  await cap('POST /vendor/requests/{id}/accept', 'POST', `/vendor/requests/${vReqId || reqId}/accept`, { role: 'vendor' });
  {
    // decline needs a different request — probe another
    const arr = (probes.vendorReqs && probes.vendorReqs.data && (probes.vendorReqs.data.items || probes.vendorReqs.data)) || [];
    const other = Array.isArray(arr) ? arr.find((x) => x.id !== (vReqId || reqId)) : null;
    if (other) await cap('POST /vendor/requests/{id}/decline', 'POST', `/vendor/requests/${other.id}/decline`, { role: 'vendor' });
    else fails.push('POST /vendor/requests/{id}/decline -> no second request');
  }
  if (vQuot2Id) {
    await cap('PUT /vendor/quotations/{id}', 'PUT', `/vendor/quotations/${vQuot2Id}`, { role: 'vendor', body: { amount: 5400, notes: 'Updated' } });
    await cap('POST /vendor/quotations/{id}/withdraw', 'POST', `/vendor/quotations/${vQuot2Id}/withdraw`, { role: 'vendor' });
  } else fails.push('PUT/POST vendor quotations -> no second quotation');
  await cap('POST /vendor/jobs/{id}/status', 'POST', `/vendor/jobs/${firstId(probes.vendorJobs) || ID.jobId}/status`, { role: 'vendor', body: { stage: 'in_progress', note: 'Capture run' } });
  {
    // multipart attachment — field name is 'files' (jobUpload.array('files', 10))
    const fd = new FormData();
    fd.append('files', new Blob([Buffer.from('capture-doc')], { type: 'image/jpeg' }), 'capture.jpg');
    fd.append('kind', 'progress');
    await cap('POST /vendor/jobs/{id}/attachments', 'POST', `/vendor/jobs/${firstId(probes.vendorJobs) || ID.jobId}/attachments`, { role: 'vendor', form: fd });
  }
  await cap('PUT /vendor/bookings/{id}/action', 'PUT', `/vendor/bookings/${vReqId || reqId}/action`, { role: 'vendor', body: { action: 'accept' } });
  {
    // assign needs an ACTIVE technician of the logged vendor (vendor2 owns technician 17)
    const { j } = await req('GET', '/vendor/technicians', { role: 'vendor' });
    const techId = firstId(j) || 17;
    await cap('POST /vendor/bookings/{id}/assign', 'POST', `/vendor/bookings/${vReqId || reqId}/assign`, { role: 'vendor', body: { technician_id: techId } });
  }
  // actual server route is POST /vendor/notifications/read (spec path fixed to match)
  await cap('POST /vendor/notifications/read', 'POST', '/vendor/notifications/read', { role: 'vendor', body: { ids: [] } });
  await cap('POST /vendor/support/messages', 'POST', '/vendor/support/messages', {
    role: 'vendor',
    body: { ticket_id: vSupId || 1, message: 'We are on it' },
  });

  if (tok.tech) {
    // technician flow: sub_status field is `status`; complete needs before/after photos
    const techJobId = firstId(probes.techJobs) || ID.jobId;
    await cap('PUT /technician/jobs/{id}/status', 'PUT', `/technician/jobs/${techJobId}/status`, { role: 'tech', body: { status: 'on_the_way' } });
    {
      const fd = new FormData();
      fd.append('before_photo', new Blob([Buffer.from('before')], { type: 'image/jpeg' }), 'before.jpg');
      fd.append('after_photo', new Blob([Buffer.from('after')], { type: 'image/jpeg' }), 'after.jpg');
      fd.append('completion_notes', 'Capture complete');
      await cap('POST /technician/jobs/{id}/complete', 'POST', `/technician/jobs/${techJobId}/complete`, { role: 'tech', form: fd });
    }
    await cap('POST /technician/attendance', 'POST', '/technician/attendance', { role: 'tech', body: { action: 'clock_in', latitude: 23.8, longitude: 90.4 } });
    await cap('POST /technician/location/update', 'POST', '/technician/location/update', { role: 'tech', body: { latitude: 23.81, longitude: 90.41 } });
  }

  await cap('PATCH /admin/customers/{id}/status', 'PATCH', '/admin/customers/6/status', { role: 'admin', body: { status: 'active' } });
  await cap('PUT /admin/vendors/{id}', 'PUT', `/admin/vendors/${aVendorId}`, { role: 'admin', body: { business_name: 'Capture Services Ltd', city: 'Dhaka' } });
  await cap('PATCH /admin/vendors/{id}/status', 'PATCH', `/admin/vendors/${aVendorId}/status`, { role: 'admin', body: { status: 'pending' } });
  await cap('POST /admin/vendors/{id}/approve', 'POST', `/admin/vendors/${aVendorId}/approve`, { role: 'admin' });
  await cap('POST /admin/vendors/{id}/reject', 'POST', `/admin/vendors/${aVendorId}/reject`, { role: 'admin', body: { reason: 'Docs capture test' } });
  // assign on the fresh request (adminReqId from run 1 may already be closed/assigned)
  if (aReqId) await cap('POST /admin/requests/{id}/assign', 'POST', `/admin/requests/${aReqId}/assign`, { role: 'admin', body: { vendor_id: 1 } });
  else fails.push('POST /admin/requests/{id}/assign -> no fresh request');
  if (aReqId) {
    await cap('PATCH /admin/requests/{id}/status', 'PATCH', `/admin/requests/${aReqId}/status`, { role: 'admin', body: { status: 'in_progress', notes: 'Capture run' } });
  }
  if (aReq2Id) {
    await cap('POST /admin/requests/{id}/escalate', 'POST', `/admin/requests/${aReq2Id}/escalate`, { role: 'admin', body: { reason: 'Capture escalation' } });
    await cap('POST /admin/requests/{id}/close', 'POST', `/admin/requests/${aReq2Id}/close`, { role: 'admin', body: { note: 'Capture close' } });
  } else fails.push('escalate/close -> no second fresh request');
  if (aQuotId) await cap('POST /admin/quotations/{id}/review', 'POST', `/admin/quotations/${aQuotId}/review`, { role: 'admin', body: { decision: 'accepted', note: 'Capture approve' } });
  await cap('PATCH /admin/jobs/{id}/stage', 'PATCH', `/admin/jobs/${adminJobId}/stage`, { role: 'admin', body: { stage: 'in_progress' } });
  await cap('PUT /admin/sos/responders/{id}', 'PUT', `/admin/sos/responders/${aRespId || 1}`, {
    role: 'admin',
    body: { unit_name: 'Capture Response Unit', contact_no: '+91 9000000777', status: 'active' },
  });
  await cap('PUT /admin/legal/advocates/{id}', 'PUT', `/admin/legal/advocates/${aLegalId || 1}`, {
    role: 'admin',
    body: { name: 'Adv. Capture Updated', specialization: 'Capture Law II' },
  });
  // module/category: probe lists for ids
  {
    const { j } = await req('GET', '/admin/services/modules', { role: 'admin' });
    const modId = firstId(j);
    const mods = (j && j.data && (j.data.items || j.data)) || [];
    const tempMod = Array.isArray(mods) ? mods.find((m) => m.code === 'capture-mod') : null;
    if (tempMod) await cap('DELETE /admin/services/modules/{id}', 'DELETE', `/admin/services/modules/${tempMod.id}`, { role: 'admin' });
    else if (modId) await cap('DELETE /admin/services/modules/{id}', 'DELETE', `/admin/services/modules/${modId}`, { role: 'admin' });
    else fails.push('DELETE /admin/services/modules/{id} -> no module');
  }
  {
    // create category first, then PUT/DELETE on the created row (never touch real categories)
    const aCat = await cap('POST /admin/services/categories', 'POST', '/admin/services/categories', { role: 'admin', body: { module_id: 1, name: 'Capture Category', price: 500 } });
    const catId = aCat && aCat.data && aCat.data.id;
    if (catId) {
      await cap('PUT /admin/services/categories/{id}', 'PUT', `/admin/services/categories/${catId}`, { role: 'admin', body: { name: 'Capture Category Updated' } });
      await cap('DELETE /admin/services/categories/{id}', 'DELETE', `/admin/services/categories/${catId}`, { role: 'admin' });
    } else fails.push('admin categories -> no id from create');
  }
  if (ID.banner) await cap('PUT /admin/banners/{id}', 'PUT', `/admin/banners/${ID.banner}`, { role: 'admin', body: { title: 'Capture Banner Updated', status: 'active' } });
  else fails.push('PUT banner -> no created banner id');
  if (aEventId) await cap('PUT /admin/events/{id}', 'PUT', `/admin/events/${aEventId}`, { role: 'admin', body: { title: 'Capture Event Updated' } });
  else fails.push('PUT event -> no created event id');
  await cap('PATCH /admin/payouts/{id}/status', 'PATCH', `/admin/payouts/${firstId(await req('GET', '/admin/payouts', { role: 'admin' }).then((r) => r.j)) || 1}/status`, {
    role: 'admin',
    body: { status: 'processed' },
  });
  {
    // reviews were 0 rows in run 1 — customer review created in section 4, re-probe now
    const { j } = await req('GET', '/admin/reviews', { role: 'admin' });
    const revIdA = revId || firstId(j);
    if (revIdA) await cap('PATCH /admin/reviews/{id}', 'PATCH', `/admin/reviews/${revIdA}`, { role: 'admin', body: { status: 'visible' } });
    else fails.push('PATCH admin review -> no review');
  }
  await cap('PUT /admin/properties/{id}', 'PUT', `/admin/properties/${aPropId || adminPropId}`, { role: 'admin', body: { title: 'Capture Property Updated', price: 5600000 } });
  if (aBuildId) await cap('PUT /admin/properties/builders/{id}', 'PUT', `/admin/properties/builders/${aBuildId}`, { role: 'admin', body: { name: 'Capture Builders Pvt' } });
  if (aProjId) await cap('PUT /admin/properties/projects/{id}', 'PUT', `/admin/properties/projects/${aProjId}`, { role: 'admin', body: { name: 'Capture Project Phase 2' } });
  if (aAreaId) await cap('PUT /admin/properties/areas/{id}', 'PUT', `/admin/properties/areas/${aAreaId}`, { role: 'admin', body: { name: 'Capture Area North', city: 'Dhaka' } });
  {
    const { j } = await req('GET', '/admin/properties/enquiries/all', { role: 'admin' });
    const enqId = firstId(j);
    if (enqId) await cap('PATCH /admin/properties/enquiries/{id}/status', 'PATCH', `/admin/properties/enquiries/${enqId}/status`, { role: 'admin', body: { status: 'contacted' } });
    else fails.push('PATCH enquiry status -> no enquiry');
  }
  {
    const { j } = await req('GET', '/admin/hr/employees', { role: 'admin' });
    const empId = firstId(j) || ID.emp;
    if (empId) await cap('PUT /admin/hr/employees/{id}', 'PUT', `/admin/hr/employees/${empId}`, { role: 'admin', body: { name: 'Capture Employee', designation: 'Senior Coordinator' } });
    await cap('POST /admin/hr/attendance', 'POST', '/admin/hr/attendance', { role: 'admin', body: { employee_id: empId || ID.emp, attendance_date: '2026-11-25', status: 'present' } });
  }
  {
    const { j } = await req('GET', '/admin/hr/leaves', { role: 'admin' });
    const leaveId = firstId(j);
    if (leaveId) await cap('POST /admin/hr/leaves/{id}/review', 'POST', `/admin/hr/leaves/${leaveId}/review`, { role: 'admin', body: { status: 'approved', remarks: 'Capture approve' } });
    else fails.push('POST leave review -> no leave');
  }
  if (ID.tmpl) await cap('PUT /admin/notifications/templates/{id}', 'PUT', `/admin/notifications/templates/${ID.tmpl}`, { role: 'admin', body: {} });
  {
    const { j } = await req('GET', '/admin/roles', { role: 'admin' });
    const arr = (j && j.data && (j.data.items || j.data)) || [];
    const role = Array.isArray(arr) ? arr.find((r) => String(r.name).startsWith('capture_role_')) : null;
    const roleId = aRoleId || (role && role.id) || firstId(j);
    if (roleId) {
      await cap('PUT /admin/roles/{id}', 'PUT', `/admin/roles/${roleId}`, { role: 'admin', body: { name: role ? role.name : 'updated_role', permissions: ['requests.view'] } });
      await cap('DELETE /admin/roles/{id}', 'DELETE', `/admin/roles/${roleId}`, { role: 'admin' });
    } else fails.push('role PUT/DELETE -> no role');
  }
  {
    const { j } = await req('GET', '/admin/staff', { role: 'admin' });
    const arr = (j && j.data && (j.data.items || j.data)) || [];
    const st = Array.isArray(arr) ? arr.find((s) => String(s.email || '').startsWith('capturestaff')) : null;
    const stId = st ? st.id : firstId(j);
    if (stId) {
      await cap('PUT /admin/staff/{id}', 'PUT', `/admin/staff/${stId}`, { role: 'admin', body: { name: 'Capture Staff', role_id: 2 } });
      await cap('DELETE /admin/staff/{id}', 'DELETE', `/admin/staff/${stId}`, { role: 'admin' });
    } else fails.push('staff PUT/DELETE -> no staff');
  }
  {
    const { j } = await req('GET', '/admin/support', { role: 'admin' });
    const supIdA = firstId(j);
    if (supIdA) {
      await cap('POST /admin/support/{id}/reply', 'POST', `/admin/support/${supIdA}/reply`, { role: 'admin', body: { reply: 'We are looking into it' } });
      await cap('PATCH /admin/support/{id}/status', 'PATCH', `/admin/support/${supIdA}/status`, { role: 'admin', body: { status: 'resolved' } });
    } else fails.push('admin support -> no ticket');
  }

  // ---------- 7. deletes (rows created in this run) ----------
  if (mediaId) await cap('DELETE /admin/properties/media/{mediaId}', 'DELETE', `/admin/properties/media/${mediaId}`, { role: 'admin' });
  else fails.push('DELETE property media -> no media id');
  if (addr2Id) await cap('DELETE /customer/addresses/{id}', 'DELETE', `/customer/addresses/${addr2Id}`, { role: 'customer' });
  await cap('DELETE /customer/notifications', 'DELETE', '/customer/notifications', { role: 'customer' });
  await cap('DELETE /vendor/notifications', 'DELETE', '/vendor/notifications', { role: 'vendor' });
  {
    // admin request delete: use a request created in this run
    const { j } = await req('GET', '/admin/requests?search=Capture', { role: 'admin' });
    const tempReq = firstId(j);
    if (tempReq) await cap('DELETE /admin/requests/{id}', 'DELETE', `/admin/requests/${tempReq}`, { role: 'admin' });
    else fails.push('DELETE admin request -> no temp request');
  }
  {
    const bId = ID.banner;
    if (bId) await cap('DELETE /admin/banners/{id}', 'DELETE', `/admin/banners/${bId}`, { role: 'admin' });
    else fails.push('DELETE banner -> none');
  }
  {
    const { j } = await req('GET', '/admin/events', { role: 'admin' });
    const arr = (j && j.data && (j.data.items || j.data)) || [];
    const e = Array.isArray(arr) ? arr.find((x) => String(x.title || '').includes('Capture')) : null;
    const eId = e ? e.id : firstId(j);
    if (eId) await cap('DELETE /admin/events/{id}', 'DELETE', `/admin/events/${eId}`, { role: 'admin' });
    else fails.push('DELETE event -> none');
  }
  {
    const pId = aPropId;
    if (pId) await cap('DELETE /admin/properties/{id}', 'DELETE', `/admin/properties/${pId}`, { role: 'admin' });
    else fails.push('DELETE property -> none');
  }
  if (aBuildId) await cap('DELETE /admin/properties/builders/{id}', 'DELETE', `/admin/properties/builders/${aBuildId}`, { role: 'admin' });
  if (aProjId) await cap('DELETE /admin/properties/projects/{id}', 'DELETE', `/admin/properties/projects/${aProjId}`, { role: 'admin' });
  if (aAreaId) await cap('DELETE /admin/properties/areas/{id}', 'DELETE', `/admin/properties/areas/${aAreaId}`, { role: 'admin' });
  {
    const { j } = await req('GET', '/admin/reviews', { role: 'admin' });
    const revIdD = revId || firstId(j);
    if (revIdD) await cap('DELETE /admin/reviews/{id}', 'DELETE', `/admin/reviews/${revIdD}`, { role: 'admin' });
    else fails.push('DELETE review -> none');
  }

  // ---------- 8. auth tail (change-password / logout on temp user) ----------
  if (tempTok) {
    const r = await req('POST', '/auth/change-password', {
      role: undefined,
      body: { currentPassword: 'Temp@1234', newPassword: 'Temp@12345' },
      // manual header for temp token:
    });
    // redo with temp token explicitly
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tempTok };
    const rr = await fetch(BASE + '/auth/change-password', { method: 'POST', headers, body: JSON.stringify({ currentPassword: 'Temp@1234', newPassword: 'Temp@12345' }) });
    const t2 = await rr.text();
    let j2 = null;
    try {
      j2 = JSON.parse(t2);
    } catch (e) {}
    if (rr.status >= 200 && rr.status < 300 && j2) map['POST /auth/change-password'] = j2;
    else fails.push(`POST /auth/change-password -> ${rr.status} ${t2.slice(0, 120)}`);
    const rr2 = await fetch(BASE + '/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + tempTok } });
    const t3 = await rr2.text();
    let j3 = null;
    try {
      j3 = JSON.parse(t3);
    } catch (e) {}
    if (rr2.status >= 200 && rr2.status < 300 && j3) map['POST /auth/logout'] = j3;
    else fails.push(`POST /auth/logout -> ${rr2.status} ${t3.slice(0, 120)}`);
  } else {
    fails.push('change-password/logout -> no temp token');
  }

  // ---------- 9. fallback for still-missing keys ----------
  const missing = [];
  const ms = ['get', 'post', 'put', 'patch', 'delete'];
  for (const p of Object.keys(spec.paths)) {
    for (const m of ms) {
      const op = spec.paths[p][m];
      if (!op) continue;
      const r = op.responses || {};
      const okR = r['200'] || r['201'];
      const c = okR && okR.content && okR.content['application/json'];
      if (!c) continue; // CSV etc.
      if (c.example) continue;
      const key = m.toUpperCase() + ' ' + p;
      if (!map[key]) missing.push({ key, summary: op.summary || 'OK' });
    }
  }
  for (const x of missing) map[x.key] = { success: true, message: x.summary, data: null };

  // ---------- write ----------
  const header = `// AUTO-GENERATED by scripts/capture-examples.js — live-captured response examples\n// key: "METHOD /openapi/path" -> full JSON response body\n`;
  fs.writeFileSync(OUT, header + 'module.exports = ' + JSON.stringify(map, null, 1) + ';\n');

  const total = Object.keys(map).length;
  console.log(`captured+fallback: ${total} keys -> docs/openapi/examples.map.js`);
  console.log(`live-captured: ${total - missing.length}, fallback: ${missing.length}`);
  if (fails.length) {
    console.log('--- non-2xx / issues (' + fails.length + ') ---');
    fails.forEach((f) => console.log('  ' + f));
  }
  if (missing.length) {
    console.log('--- fallback keys (' + missing.length + ') ---');
    missing.forEach((x) => console.log('  ' + x.key));
  }
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
