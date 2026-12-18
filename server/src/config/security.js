function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32 || /change-this|your[_-].*secret/i.test(secret)) {
    throw new Error('CONFIGURATION_ERROR: JWT_SECRET must be a non-placeholder value of at least 32 characters.');
  }
  return secret;
}

function getJwtMaxAgeMs() {
  const value = process.env.JWT_EXPIRES_IN || '7d';
  const match = /^(\d+)(s|m|h|d)$/.exec(value);
  if (!match) throw new Error('CONFIGURATION_ERROR: JWT_EXPIRES_IN must use s, m, h, or d units.');
  const multipliers = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
  return Number(match[1]) * multipliers[match[2]];
}

module.exports = { getJwtSecret, getJwtMaxAgeMs };
