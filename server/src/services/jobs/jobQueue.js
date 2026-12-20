const crypto = require('crypto');
const { logger } = require('../../utils/logger');

const jobs = new Map();
const MAX_JOB_AGE_MS = 15 * 60 * 1000; // 15 minutes

function pruneExpiredJobs() {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now - job.createdAtMs > MAX_JOB_AGE_MS) {
      jobs.delete(id);
    }
  }
}

/**
 * Enqueues an async background task (e.g. PDF generation or LLM rule extraction)
 * and returns its job descriptor immediately.
 */
function enqueueJob(type, handler, ownerId = null) {
  pruneExpiredJobs();
  const id = crypto.randomUUID();
  const job = {
    id,
    type,
    ownerId,
    status: 'queued',
    createdAt: new Date().toISOString(),
    createdAtMs: Date.now(),
    completedAt: null,
    result: null,
    error: null,
  };
  jobs.set(id, job);

  setImmediate(async () => {
    job.status = 'running';
    try {
      const result = await handler();
      job.status = 'completed';
      job.result = result;
      job.completedAt = new Date().toISOString();
    } catch (err) {
      job.status = 'failed';
      job.error = err.message || 'Background job failed';
      job.completedAt = new Date().toISOString();
      logger.error('background_job_failed', { jobId: id, type, error: job.error });
    }
  });

  return {
    id: job.id,
    type: job.type,
    status: job.status,
    createdAt: job.createdAt,
  };
}

function getJob(id) {
  pruneExpiredJobs();
  const job = jobs.get(id);
  if (!job) return null;
  return {
    id: job.id,
    type: job.type,
    ownerId: job.ownerId,
    status: job.status,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
    result: job.result,
    error: job.error,
  };
}

module.exports = { enqueueJob, getJob };
