const { Router } = require('express');
const { getCoverageRegistry } = require('../services/zoning/coverageRegistry');

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const coverage = await getCoverageRegistry();
    res.json({ coverage });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
