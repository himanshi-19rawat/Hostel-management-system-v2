const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/complaints
router.get('/', authorize('admin', 'warden', 'student'), async (req, res, next) => {
  try {
    const { status, category, priority } = req.query;
    let sql = `
      SELECT c.*, sp.roll_number, u.full_name AS student_name, r.room_number,
             au.full_name AS assigned_name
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
      sql += ' AND c.student_id = ?';
      params.push(req.user.student_id);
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

// POST /api/complaints - Student submits a complaint
router.post('/', authorize('student'), async (req, res, next) => {
  try {
    const { category, title, description, priority } = req.body;
    if (!title || !description) {
      return res.status(400).json({ success: false, message: 'Title and description are required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO complaints (student_id, category, title, description, priority, status) VALUES (?, ?, ?, ?, ?, "open")',
      [req.user.student_id, category || 'Other', title.trim(), description.trim(), priority || 'medium']
    );
    res.status(201).json({ success: true, message: 'Complaint submitted successfully.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/complaints/:id/status - Warden/Admin updates status and resolution notes
router.patch('/:id/status', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, resolution_notes } = req.body;
    const valid = ['open', 'in_progress', 'resolved', 'closed'];
    if (!valid.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint status.' });
    }

    const isResolved = ['resolved', 'closed'].includes(status);
    await pool.query(
      `UPDATE complaints SET
        status = ?,
        resolution_notes = COALESCE(?, resolution_notes),
        assigned_to = ?,
        resolved_at = CASE WHEN ? = 1 AND resolved_at IS NULL THEN NOW() ELSE resolved_at END
      WHERE id = ?`,
      [status, resolution_notes || null, req.user.id, isResolved ? 1 : 0, id]
    );
    res.json({ success: true, message: 'Complaint status updated.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
