const crypto = require('crypto');
const mongoose = require('mongoose');
const RegulatoryAlert = require('../../models/RegulatoryAlert');
const { listStatePacks } = require('./statePackLoader');
const { withTimeoutAndRetry } = require('../../utils/resilience');
const { logger } = require('../../utils/logger');

function getMonitoredSources() {
  const packs = listStatePacks();
  const sources = [];
  for (const pack of packs) {
    for (const doc of pack.meta.documents || []) {
      sources.push({
        state: pack.meta.state,
        authority: pack.meta.authority,
        documentTitle: doc.title,
        sourceUrl: doc.url,
        reference: doc.reference,
      });
    }
  }
  return sources;
}

/**
 * Checks monitored gazette/bylaw URLs for content updates.
 * Accepts an optional `fetchImpl` and `previousHashes` map for deterministic testing.
 */
async function checkRegulatorySources({ fetchImpl = fetch, previousHashes = {} } = {}) {
  const sources = getMonitoredSources();
  const isDbConnected = mongoose.connection.readyState === 1;
  const results = [];

  for (const src of sources) {
    try {
      const responseData = await withTimeoutAndRetry(
        async (signal) => {
          const res = await fetchImpl(src.sourceUrl, { signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          return {
            hash: crypto.createHash('sha256').update(text).digest('hex'),
            etag: res.headers?.get?.('etag') || null,
            lastModified: res.headers?.get?.('last-modified') || null,
          };
        },
        { timeoutMs: 4000, retries: 1, label: 'regulatory_monitor' }
      );

      let prevHash = previousHashes[src.sourceUrl] || null;
      if (!prevHash && isDbConnected) {
        const lastAlert = await RegulatoryAlert.findOne({ sourceUrl: src.sourceUrl })
          .sort({ checkedAt: -1 })
          .lean();
        prevHash = lastAlert?.contentHash || null;
      }

      const changeDetected = Boolean(prevHash && prevHash !== responseData.hash);

      if (isDbConnected) {
        await RegulatoryAlert.create({
          state: src.state,
          authority: src.authority,
          documentTitle: src.documentTitle,
          sourceUrl: src.sourceUrl,
          contentHash: responseData.hash,
          etag: responseData.etag,
          lastModified: responseData.lastModified,
          changeDetected,
          status: changeDetected ? 'pending_review' : 'acknowledged',
          checkedAt: new Date(),
        });
      }

      results.push({
        ...src,
        status: 'checked',
        contentHash: responseData.hash,
        changeDetected,
      });
    } catch (err) {
      logger.warn('regulatory_source_unreachable', { sourceUrl: src.sourceUrl, error: err.message });
      results.push({
        ...src,
        status: 'unreachable',
        changeDetected: false,
        error: err.message,
      });
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    totalSources: sources.length,
    changesDetected: results.filter((r) => r.changeDetected).length,
    results,
  };
}

module.exports = {
  getMonitoredSources,
  checkRegulatorySources,
};
