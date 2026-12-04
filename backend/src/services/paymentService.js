const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function isLiveRazorpayConfigured() {
  const keyId = env.integrations.razorpayKeyId || '';
  const keySecret = env.integrations.razorpayKeySecret || '';
  if (!keyId || !keySecret) return false;
  if (keySecret === 'demo_secret' || keyId === 'rzp_test_coachingos_demo') return false;
  return true;
}

async function createRazorpayOrder({ amountInr, receipt, notes = {} }) {
  const amountPaise = Math.round(Number(amountInr) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    throw new AppError('Invalid payment order amount', 400, 'INVALID_AMOUNT');
  }

  if (isLiveRazorpayConfigured()) {
    const auth = Buffer.from(
      `${env.integrations.razorpayKeyId}:${env.integrations.razorpayKeySecret}`
    ).toString('base64');

    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: String(receipt).slice(0, 40),
        notes,
      }),
    });

    if (!resp.ok) {
      throw new AppError('Unable to initialize payment gateway order', 502, 'PAYMENT_GATEWAY_ERROR');
    }

    const order = await resp.json();
    return {
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency || 'INR',
      keyId: env.integrations.razorpayKeyId,
      mode: 'live',
    };
  }

  if (!env.integrations.allowPaymentDemo) {
    throw new AppError(
      'Payment gateway credentials are not configured for production transactions.',
      503,
      'PAYMENT_GATEWAY_NOT_CONFIGURED'
    );
  }

  return {
    orderId: `order_mock_${crypto.randomBytes(8).toString('hex')}`,
    amountPaise,
    currency: 'INR',
    keyId: env.integrations.razorpayKeyId,
    mode: 'mock_sandbox',
  };
}

function verifyRazorpayPaymentSignature({ orderId, paymentId, signature }) {
  if (!orderId || !paymentId || !signature) return false;
  if (typeof signature !== 'string' || !/^[0-9a-f]+$/i.test(signature.trim())) return false;

  const secret = env.integrations.razorpayKeySecret;
  if (!secret) return false;
  if (env.isProduction && secret === 'demo_secret') {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const provided = Buffer.from(signature.trim(), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

function verifyRazorpayWebhookSignature({ rawBody, signature }) {
  const webhookSecret = env.integrations.razorpayWebhookSecret;
  if (!webhookSecret || !rawBody || !signature || typeof signature !== 'string') return false;
  if (!/^[0-9a-f]+$/i.test(signature.trim())) return false;

  const expectedHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const provided = Buffer.from(signature.trim(), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

module.exports = {
  isLiveRazorpayConfigured,
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
};
