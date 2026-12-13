const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/sos - Warden, Security, Admin see all; Student sees own; Parent sees linked student's alerts
router.get('/', authorize('admin', 'warden', 'security', 'student', 'parent'), async (req, res, next) => {
  try {
    const { status } = req.query;
    let sql = `
      SELECT s.*, u.full_name AS triggered_by_name, sp.roll_number, r.room_number,
             au.full_name AS acknowledged_by_name, ru.full_name AS resolved_by_name
      FROM sos_alerts s
      JOIN users u ON s.triggered_by = u.id
      LEFT JOIN student_profiles sp ON s.student_id = sp.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      LEFT JOIN users au ON s.acknowledged_by = au.id
      LEFT JOIN users ru ON s.resolved_by = ru.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND s.triggered_by = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'parent') {
      if (!req.user.linked_student_ids?.length) {
        return res.json({ success: true, data: [] });
      }
      sql += ` AND s.student_id IN (${req.user.linked_student_ids.map(() => '?').join(',')})`;
      params.push(...req.user.linked_student_ids);
    }

    if (status && status !== 'all') {
      sql += ' AND s.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY FIELD(s.status, "active", "acknowledged", "resolved"), s.created_at DESC LIMIT 50';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/sos - Student triggers Emergency SOS Alert
router.post('/', authorize('student'), async (req, res, next) => {
  try {
    const { location, message, severity } = req.body;
    const loc = (location || 'Hostel Campus').trim();
    const msg = (message || 'Emergency assistance requested immediately!').trim();
    const sev = severity === 'high' ? 'high' : 'critical';

    const [result] = await pool.query(
      'INSERT INTO sos_alerts (triggered_by, student_id, location, message, severity, status) VALUES (?, ?, ?, ?, ?, "active")',
      [req.user.id, req.user.student_id || null, loc, msg, sev]
    );

    const payload = {
      id: result.insertId,
      triggered_by_name: req.user.full_name,
      roll_number: req.user.roll_number,
      student_id: req.user.student_id,
      location: loc,
      message: msg,
      severity: sev,
      status: 'active',
      created_at: new Date().toISOString()
    };

    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:security').to('role:admin').to(`student:${req.user.student_id}`).emit('sos:new', payload);
    }

    res.status(201).json({
      success: true,
      message: 'Emergency SOS alert sent immediately to Warden and Security Staff!',
      data: payload
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/sos/:id/status - Warden / Security / Admin acknowledges or resolves SOS alert
router.patch('/:id/status', authorize('warden', 'security', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, resolution_notes } = req.body;
    if (!['acknowledged', 'resolved'].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be 'acknowledged' or 'resolved'." });
    }

    const [[alert]] = await pool.query('SELECT * FROM sos_alerts WHERE id = ?', [id]);
    if (!alert) {
      return res.status(404).json({ success: false, message: 'SOS alert not found.' });
    }

    if (status === 'acknowledged') {
      await pool.query(
        "UPDATE sos_alerts SET status = 'acknowledged', acknowledged_by = ?, acknowledged_at = NOW() WHERE id = ?",
        [req.user.id, id]
      );
    } else {
      await pool.query(
        "UPDATE sos_alerts SET status = 'resolved', resolved_by = ?, resolved_at = NOW(), resolution_notes = ? WHERE id = ?",
        [req.user.id, resolution_notes || 'Emergency handled.', id]
      );
    }

    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:security').to('role:admin').to(`student:${alert.student_id}`).emit('sos:update', {
        id: Number(id),
        status,
        updated_by: req.user.full_name
      });
    }

    res.json({ success: true, message: `SOS alert marked ${status}.` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
