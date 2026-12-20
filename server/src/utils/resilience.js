const { logger } = require('./logger');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes an async operation with a hard timeout and bounded retries.
 *
 * @param {Function} fn - Receives AbortSignal (optional) and returns a Promise
 * @param {Object} options
 * @param {number} [options.timeoutMs=4000]
 * @param {number} [options.retries=1]
 * @param {number} [options.retryDelayMs=250]
 * @param {string} [options.label='external_call']
 */
async function withTimeoutAndRetry(fn, options = {}) {
  const {
    timeoutMs = 4000,
    retries = 1,
    retryDelayMs = 250,
    label = 'external_call',
  } = options;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    let timer;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`TIMEOUT: ${label} exceeded ${timeoutMs}ms`));
        }, timeoutMs);
      });

      const result = await Promise.race([
        Promise.resolve(fn(controller.signal)),
        timeoutPromise,
      ]);
      clearTimeout(timer);
      return result;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        logger.warn('external_call_retry', {
          label,
          attempt: attempt + 1,
          error: err.message,
        });
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
  }

  throw lastError;
}

module.exports = { withTimeoutAndRetry };
