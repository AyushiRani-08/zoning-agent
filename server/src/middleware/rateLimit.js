const { rateLimit } = require('express-rate-limit');

function createRateLimiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message,
        },
      });
    },
  });
}

const apiRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  message: 'Too many requests. Please try again later.',
});

const authRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  message: 'Too many authentication attempts. Please wait before trying again.',
});

const extractionRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many rule extraction requests. Please wait before trying again.',
});

module.exports = { apiRateLimit, authRateLimit, extractionRateLimit };
