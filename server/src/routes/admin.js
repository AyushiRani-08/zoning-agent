const { Router } = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  getStats,
  listRules,
  createRule,
  updateRule,
  approveRule,
  deleteRule,
  extractRule,
  listZones,
  createZone,
  approveZone,
  deleteZone,
  listAllReports,
  listUsers,
  updateUserRole,
  listRegulatoryChanges,
  runRegulatoryCheck,
} = require('../controllers/adminController');

const router = Router();

// Every admin route requires a valid JWT and role === 'admin'
router.use(authenticate, requireRole('admin'));

// Overview stats
router.get('/stats', getStats);

// Rules & LLM extraction approval workflow
router.get('/rules', listRules);
router.post('/rules', createRule);
router.post('/rules/extract', extractRule);
router.patch('/rules/:id', updateRule);
router.post('/rules/:id/approve', approveRule);
router.delete('/rules/:id', deleteRule);

// Zones (GIS polygons)
router.get('/zones', listZones);
router.post('/zones', createZone);
router.post('/zones/:id/approve', approveZone);
router.delete('/zones/:id', deleteZone);

// Reports across all users
router.get('/reports', listAllReports);

// Users & roles
router.get('/users', listUsers);
router.patch('/users/:id/role', updateUserRole);

// Regulatory change monitor
router.get('/regulatory-changes', listRegulatoryChanges);
router.post('/regulatory-changes/check', runRegulatoryCheck);

module.exports = router;
