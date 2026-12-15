const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/sos - Disabled across all dashboards by policy (sos_alerts table preserved non-destructively)
router.get('/', (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Emergency SOS feature is disabled across all dashboards.'
  });
});

// POST /api/sos - Disabled across all dashboards by policy
router.post('/', (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Emergency SOS feature is disabled across all dashboards.'
  });
});

// PATCH /api/sos/:id/status - Disabled across all dashboards by policy
router.patch('/:id/status', (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Emergency SOS feature is disabled across all dashboards.'
  });
});

module.exports = router;
