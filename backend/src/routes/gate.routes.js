const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/gate/students - Security staff search & presence monitor (strictly excludes private student info & fees)
router.get('/students', authorize('security', 'warden', 'admin'), async (req, res, next) => {
  try {
    const { search, presence } = req.query;
    let sql = `
      SELECT sp.id, sp.roll_number, sp.department, sp.presence_status,
             u.full_name, r.room_number, r.block_name
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      WHERE u.is_active = 1
    `;
    const params = [];
    if (presence && presence !== 'all') {
      sql += ' AND sp.presence_status = ?';
      params.push(presence);
    }
    if (search) {
      sql += ' AND (u.full_name LIKE ? OR sp.roll_number LIKE ? OR r.room_number LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q);
    }
    sql += ' ORDER BY u.full_name ASC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/gate/logs
router.get('/logs', authorize('super_admin', 'security', 'warden', 'admin', 'parent', 'student'), async (req, res, next) => {
  try {
    const { action_type, search } = req.query;
    let sql = `
      SELECT gl.*, sp.roll_number, u.full_name AS student_name, r.room_number,
             su.full_name AS security_officer
      FROM gate_logs gl
      JOIN student_profiles sp ON gl.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      LEFT JOIN users su ON gl.recorded_by = su.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND gl.student_id = ?';
      params.push(req.user.student_id);
    } else if (req.user.role === 'parent') {
      if (!req.user.linked_student_ids?.length) {
        return res.json({ success: true, data: [] });
      }
      sql += ` AND gl.student_id IN (${req.user.linked_student_ids.map(() => '?').join(',')})`;
      params.push(...req.user.linked_student_ids);
    }

    if (action_type && action_type !== 'all') {
      sql += ' AND gl.action_type = ?';
      params.push(action_type);
    }
    if (search) {
      sql += ' AND (u.full_name LIKE ? OR sp.roll_number LIKE ? OR gl.checkpoint_name LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q);
    }

    sql += ' ORDER BY gl.log_time DESC LIMIT 100';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/gate/logs - Security exclusively records exits; Security/Warden may record entries
router.post('/logs', authorize('security', 'warden', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { student_id, action_type, checkpoint_name, purpose, notes } = req.body;
    if (!student_id || !['entry', 'exit'].includes(action_type)) {
      return res.status(400).json({ success: false, message: 'Valid student_id and action_type (entry/exit) are required.' });
    }
    if (action_type === 'exit' && req.user.role !== 'security') {
      return res.status(403).json({ success: false, message: 'Only Security Staff can record student gate exits.' });
    }

    await conn.beginTransaction();
    const [[student]] = await conn.query('SELECT id, presence_status FROM student_profiles WHERE id = ?', [student_id]);
    if (!student) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const [result] = await conn.query(
      'INSERT INTO gate_logs (student_id, action_type, checkpoint_name, purpose, recorded_by, log_time, notes) VALUES (?, ?, ?, ?, ?, NOW(), ?)',
      [student_id, action_type, checkpoint_name || 'Main Gate', purpose || null, req.user.id, notes || null]
    );

    const newPresence = action_type === 'entry' ? 'inside' : 'outside';
    await conn.query('UPDATE student_profiles SET presence_status = ? WHERE id = ?', [newPresence, student_id]);

    await conn.commit();
    res.status(201).json({
      success: true,
      message: `Gate ${action_type} recorded and student marked ${newPresence}.`,
      data: { id: result.insertId, presence_status: newPresence }
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
