const crypto = require('crypto');
const env = require('../../config');

/* Cashfree PG (sandbox by default) — Orders API v2.
   Docs: https://docs.cashfree.com/reference/order-api */
const BASES = {
  sandbox: 'https://sandbox.cashfree.com/pg',
  production: 'https://api.cashfree.com/pg',
};

const baseUrl = () => BASES[env.cashfree.env] || BASES.sandbox;

const headers = () => ({
  'x-client-id': env.cashfree.appId,
  'x-client-secret': env.cashfree.secretKey,
  'x-api-version': '2023-08-01',
  'Content-Type': 'application/json',
  Accept: 'application/json',
});

const cashfreeEnabled = () => !!(env.cashfree.appId && env.cashfree.secretKey);

const createOrder = async ({ amount, userId, phone, email, note, notifyUrl }) => {
  if (!cashfreeEnabled()) {
    const err = new Error('Payment gateway not configured (CASHFREE_APP_ID / CASHFREE_SECRET_KEY missing)');
    err.statusCode = 500;
    throw err;
  }
  const res = await fetch(`${baseUrl()}/orders`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      order_amount: amount,
      order_currency: 'INR',
      customer_details: {
        customer_id: String(userId),
        customer_phone: String(phone || '').replace(/\D/g, '').slice(0, 10) || '9999999999',
        customer_email: email || `user${userId}@vcom.in`,
      },
      order_meta: {
        notify_url: notifyUrl || undefined,
      },
      order_note: note || 'V-COM Consult a Doctor',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.order_id) {
    const message = data.message || data.submessages || JSON.stringify(data);
    const err = new Error(`Cashfree order creation failed: ${message}`);
    err.statusCode = 502;
    throw err;
  }
  return { orderId: data.order_id, paymentSessionId: data.payment_session_id || null };
};

const getOrder = async (orderId) => {
  if (!cashfreeEnabled()) {
    const err = new Error('Payment gateway not configured');
    err.statusCode = 500;
    throw err;
  }
  const res = await fetch(`${baseUrl()}/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: headers(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.message || JSON.stringify(data);
    const err = new Error(`Cashfree order status failed: ${message}`);
    err.statusCode = 502;
    throw err;
  }
  return data; // { order_status, payments: [...] }
};

/* Webhook signature: base64 RSA-SHA256 over raw body, verified with the
   webhook public key from the Cashfree dashboard (optional env). */
const verifyWebhookSignature = (rawBody, signature) => {
  const pub = env.cashfree.webhookPublicKey;
  if (!pub || !signature) return false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(rawBody);
    verifier.end();
    return verifier.verify(pub, signature, 'base64');
  } catch {
    return false;
  }
};

module.exports = { cashfreeEnabled, createOrder, getOrder, verifyWebhookSignature, baseUrl };
