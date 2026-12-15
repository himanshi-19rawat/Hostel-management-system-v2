const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const VALID_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

// GET /api/complaints (supports ?kind=complaint|maintenance)
router.get('/', authorize('super_admin', 'admin', 'warden', 'student', 'mess_manager', 'maintenance_staff'), async (req, res, next) => {
  try {
    const { status, category, priority, kind } = req.query;
    let sql = `
      SELECT c.*, sp.roll_number, u.full_name AS student_name, r.room_number,
             au.full_name AS assigned_name,
             GREATEST(0, TIMESTAMPDIFF(HOUR, c.created_at, COALESCE(c.resolved_at, NOW()))) AS age_hours
      FROM complaints c
      JOIN student_profiles sp ON c.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      LEFT JOIN users au ON c.assigned_to = au.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      if (!req.user.student_id) {
        return res.json({ success: true, data: [] });
      }
      sql += ' AND c.student_id = ?';
      params.push(req.user.student_id);
    } else if (req.user.role === 'mess_manager') {
      sql += " AND c.category = 'Mess Quality'";
    } else if (req.user.role === 'maintenance_staff') {
      sql += " AND c.request_kind = 'maintenance'";
    }
    if (kind && ['complaint', 'maintenance'].includes(kind)) {
      sql += ' AND c.request_kind = ?';
      params.push(kind);
    }
    if (status && status !== 'all') {
      sql += ' AND c.status = ?';
      params.push(status);
    }
    if (category && category !== 'all') {
      sql += ' AND c.category = ?';
      params.push(category);
    }
    if (priority && priority !== 'all') {
      sql += ' AND c.priority = ?';
      params.push(priority);
    }

    sql += ' ORDER BY FIELD(c.status, "open", "in_progress", "resolved", "closed"), c.created_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints - Student submits a complaint or maintenance request
router.post('/', authorize('student'), async (req, res, next) => {
  try {
    const { category, request_kind, asset_location, title, description, priority } = req.body;
    if (!title || !description) {
      return res.status(400).json({ success: false, message: 'Title and description are required.' });
    }
    const cleanPriority = String(priority || 'medium').toLowerCase();
    if (!VALID_PRIORITIES.includes(cleanPriority)) {
      return res.status(400).json({ success: false, message: 'Priority must be low, medium, high, or urgent.' });
    }
    const kind = request_kind === 'maintenance' ? 'maintenance' : 'complaint';
    const [result] = await pool.query(
      'INSERT INTO complaints (student_id, category, request_kind, asset_location, title, description, priority, status) VALUES (?, ?, ?, ?, ?, ?, ?, "open")',
      [req.user.student_id, category || 'Other', kind, asset_location || null, title.trim(), description.trim(), cleanPriority]
    );
    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:admin').emit('complaint:update', {
        id: result.insertId,
        request_kind: kind,
        status: 'open',
        title: title.trim(),
        message: `New ${kind}: ${title.trim()}`
      });
    }
    res.status(201).json({
      success: true,
      message: kind === 'maintenance' ? 'Maintenance request submitted.' : 'Complaint submitted successfully.',
      data: { id: result.insertId }
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/complaints/:id/status - Authorized staff updates status, resolution notes, and resolution time
router.patch('/:id/status', authorize('super_admin', 'warden', 'admin', 'mess_manager', 'maintenance_staff'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, resolution_notes } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint status.' });
    }

    const [[comp]] = await pool.query(
      'SELECT id, student_id, title, category, request_kind, created_at, resolved_at FROM complaints WHERE id = ?',
      [id]
    );
    if (!comp) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }
    if (req.user.role === 'mess_manager' && comp.category !== 'Mess Quality') {
      return res.status(403).json({ success: false, message: 'Mess Managers can only update Mess Quality complaints.' });
    }
    if (req.user.role === 'maintenance_staff' && comp.request_kind !== 'maintenance') {
      return res.status(403).json({ success: false, message: 'Maintenance Staff can only update maintenance requests.' });
    }

    const isResolved = ['resolved', 'closed'].includes(status);
    await pool.query(
      `UPDATE complaints SET
        status = ?,
        resolution_notes = COALESCE(?, resolution_notes),
        assigned_to = ?,
        resolved_at = CASE WHEN ? = 1 AND resolved_at IS NULL THEN NOW() ELSE resolved_at END,
        resolution_hours = CASE WHEN ? = 1 THEN GREATEST(0, ROUND(TIMESTAMPDIFF(MINUTE, created_at, COALESCE(resolved_at, NOW())) / 60, 2)) ELSE resolution_hours END
      WHERE id = ?`,
      [status, resolution_notes || null, req.user.id, isResolved ? 1 : 0, isResolved ? 1 : 0, id]
    );

    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:admin').to(`student:${comp.student_id}`).emit('complaint:update', {
        id: Number(id),
        status,
        title: comp.title,
        message: `Complaint "${comp.title}" status updated to ${status.replace('_', ' ')}`
      });
    }
    res.json({ success: true, message: 'Complaint status updated.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/rating - Student rates resolution satisfaction (1-5)
router.post('/:id/rating', authorize('student'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const numRating = Number(req.body.rating);
    const comment = req.body.comment || null;
    if (!numRating || numRating < 1 || numRating > 5) {
      return res.status(400).json({ success: false, message: 'Satisfaction rating must be between 1 and 5.' });
    }
    const [[comp]] = await pool.query('SELECT id, student_id, status FROM complaints WHERE id = ?', [id]);
    if (!comp) return res.status(404).json({ success: false, message: 'Complaint not found.' });
    if (comp.student_id !== req.user.student_id) {
      return res.status(403).json({ success: false, message: 'You can only rate your own complaints.' });
    }
    if (!['resolved', 'closed'].includes(comp.status)) {
      return res.status(400).json({ success: false, message: 'Only resolved or closed complaints can be rated.' });
    }

    await pool.query(
      'UPDATE complaints SET satisfaction_rating = ?, satisfaction_comment = ? WHERE id = ?',
      [numRating, comment, id]
    );
    res.json({ success: true, message: 'Thank you for rating the complaint resolution!' });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/complaints/:id/reopen - Student (own) or Warden/Admin reopens a resolved/closed complaint
router.patch('/:id/reopen', authorize('student', 'warden', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const [[comp]] = await pool.query('SELECT * FROM complaints WHERE id = ?', [id]);
    if (!comp) return res.status(404).json({ success: false, message: 'Complaint not found.' });
    if (req.user.role === 'student' && comp.student_id !== req.user.student_id) {
      return res.status(403).json({ success: false, message: 'You can only reopen your own complaints.' });
    }
    if (!['resolved', 'closed'].includes(comp.status)) {
      return res.status(400).json({ success: false, message: 'Only resolved or closed complaints can be reopened.' });
    }

    const noteSuffix = reason ? ` [Reopened: ${String(reason).trim()}]` : ' [Reopened]';
    const nextNotes = `${comp.resolution_notes || ''}${noteSuffix}`.trim();

    await pool.query(
      `UPDATE complaints SET
        status = 'open',
        resolved_at = NULL,
        resolution_hours = NULL,
        reopened_count = reopened_count + 1,
        reopened_at = NOW(),
        reopened_by = ?,
        resolution_notes = ?
      WHERE id = ?`,
      [req.user.id, nextNotes, id]
    );

    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:admin').to(`student:${comp.student_id}`).emit('complaint:update', {
        id: Number(id),
        status: 'open',
        title: comp.title,
        message: `Complaint "${comp.title}" was reopened.`
      });
    }
    res.json({ success: true, message: 'Complaint reopened successfully.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
