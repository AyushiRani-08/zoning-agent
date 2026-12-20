const crypto = require('crypto');
const mongoose = require('mongoose');
const WebhookEndpoint = require('../../models/WebhookEndpoint');
const { withTimeoutAndRetry } = require('../../utils/resilience');
const { logger } = require('../../utils/logger');

function signWebhookPayload(payload, secret) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

async function dispatchWebhookEvent(ownerId, eventName, data, { fetchImpl = fetch } = {}) {
  if (!ownerId || mongoose.connection.readyState !== 1) return { delivered: 0, failed: 0 };

  const endpoints = await WebhookEndpoint.find({
    ownerId,
    active: true,
    events: eventName,
  }).lean();

  let delivered = 0;
  let failed = 0;

  for (const ep of endpoints) {
    const payload = {
      event: eventName,
      timestamp: new Date().toISOString(),
      data,
    };
    const body = JSON.stringify(payload);
    const signature = signWebhookPayload(body, ep.secret);

    try {
      await withTimeoutAndRetry(
        async (signal) => {
          const res = await fetchImpl(ep.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Zoning-Event': eventName,
              'X-Zoning-Signature': signature,
            },
            body,
            signal,
          });
          if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
        },
        { timeoutMs: 3000, retries: 1, label: 'webhook_dispatch' }
      );
      delivered += 1;
    } catch (err) {
      failed += 1;
      logger.warn('webhook_delivery_failed', { url: ep.url, eventName, error: err.message });
    }
  }

  return { delivered, failed };
}

module.exports = { signWebhookPayload, dispatchWebhookEvent };
