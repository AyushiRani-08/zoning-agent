const crypto = require('crypto');

function getSigningSecret() {
  return process.env.PDF_SIGNING_SECRET || process.env.JWT_SECRET || 'dev-pdf-signing-secret';
}

/**
 * Computes a SHA-256 content digest and HMAC-SHA256 signature for a PDF buffer
 * so downstream recipients can verify the report has not been tampered with.
 */
function signPdfBuffer(pdfBuffer, metadata = {}) {
  const sha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
  const issuedAt = metadata.issuedAt || new Date().toISOString();
  const payload = `${sha256}.${issuedAt}`;
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');

  return {
    algorithm: 'HMAC-SHA256',
    sha256,
    issuedAt,
    signature,
  };
}

function verifyPdfSignature({ pdfBuffer, sha256, issuedAt, signature }) {
  const actualHash = pdfBuffer
    ? crypto.createHash('sha256').update(pdfBuffer).digest('hex')
    : sha256;
  if (!actualHash || !issuedAt || !signature) return false;
  if (sha256 && actualHash !== sha256) return false;

  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${actualHash}.${issuedAt}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

module.exports = { signPdfBuffer, verifyPdfSignature };
