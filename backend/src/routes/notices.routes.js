const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/notices
router.get('/', async (req, res, next) => {
  try {
    const { category } = req.query;
    let sql = `
      SELECT n.*, u.full_name AS posted_by_name, u.role AS posted_by_role
      FROM notices n
      LEFT JOIN users u ON n.posted_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += " AND n.target_audience IN ('all', 'students')";
    } else if (req.user.role === 'parent') {
      sql += " AND n.target_audience IN ('all', 'parents')";
    } else if (['security', 'accountant', 'mess_manager', 'maintenance_staff', 'vendor'].includes(req.user.role)) {
      sql += " AND n.target_audience IN ('all', 'staff')";
    }

    if (category && category !== 'all') {
      sql += ' AND n.category = ?';
      params.push(category);
    }

    sql += ' ORDER BY n.is_pinned DESC, n.created_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/notices
router.post('/', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const { title, content, category, target_audience, event_date, is_pinned } = req.body;
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'Title and content are required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO notices (title, content, category, target_audience, event_date, is_pinned, posted_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [title.trim(), content.trim(), category || 'General', target_audience || 'all', event_date || null, is_pinned ? 1 : 0, req.user.id]
    );
    const io = req.app.get('io');
    if (io) {
      io.emit('notice:new', {
        id: result.insertId,
        title: title.trim(),
        category: category || 'General',
        target_audience: target_audience || 'all',
        posted_by_name: req.user.full_name
      });
    }
    res.status(201).json({ success: true, message: 'Notice published successfully.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/notices/:id
router.delete('/:id', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM notices WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Notice deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
