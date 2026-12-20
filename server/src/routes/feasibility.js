const { Router } = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { getCookieValue } = require('../middleware/auth');
const {
  runFeasibility,
  exportFeasibilityPdf,
  explainFeasibility,
  askBylawQa,
  listRegions,
  geocode,
  surveyLookup,
} = require('../controllers/feasibilityController');

const position = z.tuple([z.number(), z.number()]);
const ring = z.array(position).min(4).max(500);

const bodySchema = z.object({
  intendedUse: z.string().min(1).max(50),
  plot: z.object({
    type: z.literal('Polygon'),
    coordinates: z.array(ring).length(1), // outer ring only; holes not supported yet
  }),
  frontEdgeIndex: z.number().int().nonnegative().optional(),
  roadWidthM: z.number().positive().max(100).optional(),
  clearHeightM: z.number().positive().max(50).optional(),
  overrideRegion: z.string().min(1).max(80).optional(),
  overrideZoneCode: z.string().min(1).max(40).optional(),
});

const qaSchema = z.object({
  question: z.string().min(3).max(500),
  region: z.string().min(1).max(80).optional(),
});

const router = Router();

// Authentication is optional for analysis, but a valid cookie enables report saving.
const optionalAuth = (req, res, next) => {
  if (getCookieValue(req)) {
    return authenticate(req, res, (err) => {
      if (err) return next(); // token invalid → still allow unauthenticated run
      next();
    });
  }
  next();
};

router.get('/regions', listRegions);
router.get('/geocode', geocode);
router.get('/survey', surveyLookup);
router.post('/', optionalAuth, validate(bodySchema), runFeasibility);
router.post('/pdf', optionalAuth, validate(bodySchema), exportFeasibilityPdf);
router.post('/explain', optionalAuth, validate(bodySchema), explainFeasibility);
router.post('/qa', optionalAuth, validate(qaSchema), askBylawQa);

module.exports = router;
