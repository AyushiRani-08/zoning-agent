const crypto = require('crypto');
const ApiKey = require('../../models/ApiKey');

const PLANS = {
  free: { id: 'free', name: 'Free', monthlyQuota: 25, priceInr: 0 },
  pilot: { id: 'pilot', name: 'Pilot', monthlyQuota: 250, priceInr: 4999 },
  pro: { id: 'pro', name: 'Pro', monthlyQuota: 2000, priceInr: 19999 },
  enterprise: { id: 'enterprise', name: 'Enterprise', monthlyQuota: 25000, priceInr: 79999 },
};

function getPlan(planId) {
  return PLANS[planId] || null;
}

function createCheckoutSession({ userId, planId }) {
  const plan = getPlan(planId);
  if (!plan) {
    throw new Error('INVALID_PLAN: Unknown billing plan');
  }
  const sessionId = `chk_${crypto.randomBytes(12).toString('hex')}`;
  return {
    sessionId,
    provider: process.env.BILLING_PROVIDER || 'stripe_adapter',
    plan,
    userId,
    checkoutUrl: `${process.env.CLIENT_ORIGIN || 'http://localhost:3000'}/billing/checkout?session=${sessionId}&plan=${plan.id}`,
    status: 'pending',
  };
}

async function applyPlanUpgrade({ userId, planId }) {
  const plan = getPlan(planId);
  if (!plan) throw new Error('INVALID_PLAN: Unknown billing plan');

  const res = await ApiKey.updateMany(
    { ownerId: userId, active: true },
    { plan: plan.id, monthlyQuota: plan.monthlyQuota }
  );
  return { plan, updatedKeys: res.modifiedCount || 0 };
}

function verifyBillingWebhookSignature(rawPayload, signatureHeader) {
  const secret = process.env.BILLING_WEBHOOK_SECRET || process.env.JWT_SECRET || 'dev-billing-secret';
  const expected = crypto
    .createHmac('sha256', secret)
    .update(typeof rawPayload === 'string' ? rawPayload : JSON.stringify(rawPayload))
    .digest('hex');
  if (!signatureHeader) return false;
  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

module.exports = {
  PLANS,
  getPlan,
  createCheckoutSession,
  applyPlanUpgrade,
  verifyBillingWebhookSignature,
};
