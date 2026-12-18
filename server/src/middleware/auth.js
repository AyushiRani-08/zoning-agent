const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/errors');
const { getJwtSecret } = require('../config/security');

const COOKIE_NAME = 'zoning_session';

function getCookieValue(req, name = COOKIE_NAME) {
  const cookies = (req.headers.cookie || '').split(';');
  for (const cookie of cookies) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Verifies the JWT from the HttpOnly session cookie.
 * Attaches req.user = { id, role } on success.
 */
async function authenticate(req, res, next) {
  const token = getCookieValue(req);
  if (!token) return next(new AppError('UNAUTHORIZED', 'Authentication required', 401));
  try {
    const origin = req.get('origin');
    if (origin && origin !== (process.env.CLIENT_ORIGIN || 'http://localhost:3000')) {
      return next(new AppError('FORBIDDEN', 'Cross-origin authenticated requests are not allowed', 403));
    }
    const payload = jwt.verify(token, getJwtSecret());
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('TOKEN_EXPIRED', 'Token has expired — please log in again', 401));
    }
    return next(new AppError('UNAUTHORIZED', 'Invalid token', 401));
  }
}

/**
 * Restricts access to users with a specific role.
 * Always use after authenticate().
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError('FORBIDDEN', 'You do not have permission to perform this action', 403));
    }
    next();
  };
}

module.exports = { authenticate, requireRole, getCookieValue, COOKIE_NAME };

