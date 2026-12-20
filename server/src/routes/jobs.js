const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const { getJob } = require('../services/jobs/jobQueue');
const { AppError } = require('../utils/errors');

const router = Router();

router.use(authenticate);

router.get('/:id', (req, res, next) => {
  const job = getJob(req.params.id);
  if (!job) {
    return next(new AppError('NOT_FOUND', 'Background job not found', 404));
  }
  if (job.ownerId && job.ownerId !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('FORBIDDEN', 'You do not have access to this job', 403));
  }

  // Omit raw binary buffer in JSON status response
  const safeResult =
    job.result && Buffer.isBuffer(job.result.pdfBuffer)
      ? { filename: job.result.filename, sizeBytes: job.result.pdfBuffer.length, downloadUrl: `/api/jobs/${job.id}/download` }
      : job.result;

  res.json({
    id: job.id,
    type: job.type,
    status: job.status,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
    result: safeResult,
    error: job.error,
  });
});

router.get('/:id/download', (req, res, next) => {
  const job = getJob(req.params.id);
  if (!job) {
    return next(new AppError('NOT_FOUND', 'Background job not found', 404));
  }
  if (job.ownerId && job.ownerId !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('FORBIDDEN', 'You do not have access to this job', 403));
  }
  if (job.status !== 'completed' || !job.result?.pdfBuffer) {
    return next(new AppError('JOB_NOT_READY', 'PDF artifact is not ready yet', 409));
  }

  const filename = job.result.filename || 'feasibility-report.pdf';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.send(job.result.pdfBuffer);
});

module.exports = router;
