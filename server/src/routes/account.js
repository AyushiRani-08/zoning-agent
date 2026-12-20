const crypto = require('crypto');
const { Router } = require('express');
const { z } = require('zod');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ApiKey = require('../models/ApiKey');
const WebhookEndpoint = require('../models/WebhookEndpoint');
const { AppError } = require('../utils/errors');
const {
  PLANS,
  createCheckoutSession,
  applyPlanUpgrade,
  verifyBillingWebhookSignature,
} = require('../services/product/billingService');

const router = Router();

const createKeySchema = z.object({
  name: z.string().min(1).max(60).trim(),
  plan: z.enum(['free', 'pilot', 'pro', 'enterprise']).optional().default('free'),
});

const createWebhookSchema = z.object({
  url: z.string().url(),
  events: z.array(z.string().min(1)).optional().default(['feasibility.completed', 'report.pdf_ready']),
});

const checkoutSchema = z.object({
  planId: z.enum(['free', 'pilot', 'pro', 'enterprise']),
});

// Public billing webhook (verified via HMAC signature)
router.post('/billing/webhook', async (req, res, next) => {
  try {
    const sig = req.headers['x-billing-signature'];
    if (!verifyBillingWebhookSignature(req.body, sig)) {
      return next(new AppError('INVALID_SIGNATURE', 'Invalid billing webhook signature', 401));
    }
    const { userId, planId } = req.body;
    const updated = await applyPlanUpgrade({ userId, planId });
    res.json({ received: true, ...updated });
  } catch (err) {
    next(err);
  }
});

router.use(authenticate);

// ── API Keys ─────────────────────────────────────────────────────────────────

router.get('/api-keys', async (req, res, next) => {
  try {
    const keys = await ApiKey.find({ ownerId: req.user.id })
      .select('-keyHash')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ keys });
  } catch (err) {
    next(err);
  }
});

router.post('/api-keys', validate(createKeySchema), async (req, res, next) => {
  try {
    const rawKey = `za_live_${crypto.randomBytes(20).toString('hex')}`;
    const plan = PLANS[req.body.plan] || PLANS.free;
    const doc = await ApiKey.create({
      ownerId: req.user.id,
      name: req.body.name,
      keyPrefix: rawKey.slice(0, 14),
      keyHash: ApiKey.hashKey(rawKey),
      plan: plan.id,
      monthlyQuota: plan.monthlyQuota,
    });
    res.status(201).json({
      id: doc._id,
      name: doc.name,
      keyPrefix: doc.keyPrefix,
      apiKey: rawKey, // Returned once upon creation
      plan: doc.plan,
      monthlyQuota: doc.monthlyQuota,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/api-keys/:id', async (req, res, next) => {
  try {
    const deleted = await ApiKey.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user.id },
      { active: false },
      { returnDocument: 'after' }
    );
    if (!deleted) return next(new AppError('NOT_FOUND', 'API key not found', 404));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ── Webhooks ─────────────────────────────────────────────────────────────────

router.get('/webhooks', async (req, res, next) => {
  try {
    const webhooks = await WebhookEndpoint.find({ ownerId: req.user.id })
      .select('-secret')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ webhooks });
  } catch (err) {
    next(err);
  }
});

router.post('/webhooks', validate(createWebhookSchema), async (req, res, next) => {
  try {
    const secret = `whsec_${crypto.randomBytes(16).toString('hex')}`;
    const ep = await WebhookEndpoint.create({
      ownerId: req.user.id,
      url: req.body.url,
      events: req.body.events,
      secret,
    });
    res.status(201).json({
      id: ep._id,
      url: ep.url,
      events: ep.events,
      secret, // Returned once upon creation
    });
  } catch (err) {
    next(err);
  }
});

// ── Billing Plans & Checkout ─────────────────────────────────────────────────

router.get('/billing/plans', (req, res) => {
  res.json({ plans: Object.values(PLANS) });
});

router.post('/billing/checkout', validate(checkoutSchema), (req, res, next) => {
  try {
    const session = createCheckoutSession({ userId: req.user.id, planId: req.body.planId });
    res.json(session);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
