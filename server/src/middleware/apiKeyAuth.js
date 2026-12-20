const ApiKey = require('../models/ApiKey');
const { AppError } = require('../utils/errors');

/**
 * Authenticates Public API requests via `x-api-key` header and enforces monthly quotas.
 */
async function authenticateApiKey(req, res, next) {
  const rawKey = req.headers['x-api-key'];
  if (!rawKey || typeof rawKey !== 'string') {
    return next(new AppError('API_KEY_REQUIRED', 'Missing x-api-key header', 401));
  }

  try {
    const keyHash = ApiKey.hashKey(rawKey.trim());
    const keyDoc = await ApiKey.findOne({ keyHash, active: true });
    if (!keyDoc) {
      return next(new AppError('INVALID_API_KEY', 'API key is invalid or revoked', 401));
    }

    const now = new Date();
    if (keyDoc.resetAt && now >= keyDoc.resetAt) {
      keyDoc.usedThisMonth = 0;
      keyDoc.resetAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    }

    if (keyDoc.usedThisMonth >= keyDoc.monthlyQuota) {
      return next(new AppError('QUOTA_EXCEEDED', `Monthly API quota (${keyDoc.monthlyQuota}) exceeded`, 429));
    }

    keyDoc.usedThisMonth += 1;
    await keyDoc.save();

    res.setHeader('X-RateLimit-Limit', String(keyDoc.monthlyQuota));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, keyDoc.monthlyQuota - keyDoc.usedThisMonth)));

    req.apiClient = {
      keyId: keyDoc._id.toString(),
      ownerId: keyDoc.ownerId.toString(),
      plan: keyDoc.plan,
    };
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { authenticateApiKey };
