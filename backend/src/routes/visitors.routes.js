const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/visitors - Admin, Warden, Security (all), Parent (linked student only, read-only), Student (own)
router.get('/', authorize('super_admin', 'admin', 'warden', 'security', 'parent', 'student'), async (req, res, next) => {
  try {
    const { status, search } = req.query;
    let sql = `
      SELECT v.*, sp.roll_number, su.full_name AS student_name, r.room_number,
             ru.full_name AS recorded_by_name
      FROM visitors v
      JOIN student_profiles sp ON v.student_id = sp.id
      JOIN users su ON sp.user_id = su.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      LEFT JOIN users ru ON v.recorded_by = ru.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND v.student_id = ?';
      params.push(req.user.student_id);
    } else if (req.user.role === 'parent') {
      if (!req.user.linked_student_ids?.length) {
        return res.json({ success: true, data: [] });
      }
      sql += ` AND v.student_id IN (${req.user.linked_student_ids.map(() => '?').join(',')})`;
      params.push(...req.user.linked_student_ids);
    }

    if (status && status !== 'all') {
      sql += ' AND v.status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (v.visitor_name LIKE ? OR v.visitor_phone LIKE ? OR su.full_name LIKE ? OR sp.roll_number LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }

    sql += ' ORDER BY FIELD(v.status, "checked_in", "checked_out"), v.check_in_time DESC LIMIT 100';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/visitors/check-in - Security / Warden / Admin logs visitor check-in
router.post('/check-in', authorize('super_admin', 'security', 'warden', 'admin'), async (req, res, next) => {
  try {
    const { student_id, visitor_name, visitor_phone, relationship, purpose, id_proof_type, id_proof_number, notes } = req.body;
    if (!student_id || !visitor_name || !visitor_phone || !purpose) {
      return res.status(400).json({ success: false, message: 'Student, visitor name, phone, and purpose are required.' });
    }
    if (!/^\d{10}$/.test(String(visitor_phone).trim())) {
      return res.status(400).json({ success: false, message: 'Visitor phone must be exactly 10 digits.' });
    }

    const [[student]] = await pool.query('SELECT sp.id, u.full_name, sp.roll_number FROM student_profiles sp JOIN users u ON sp.user_id = u.id WHERE sp.id = ?', [student_id]);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const [result] = await pool.query(
      `INSERT INTO visitors (student_id, visitor_name, visitor_phone, relationship, purpose, id_proof_type, id_proof_number, status, check_in_time, recorded_by, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'checked_in', NOW(), ?, ?)`,
      [student_id, visitor_name.trim(), String(visitor_phone).trim(), relationship || 'Relative', purpose.trim(), id_proof_type || 'Aadhaar', id_proof_number || null, req.user.id, notes || null]
    );

    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:security').to('role:admin').to(`student:${student_id}`).emit('visitor:update', {
        type: 'check_in',
        visitor_id: result.insertId,
        visitor_name: visitor_name.trim(),
        student_name: student.full_name,
        roll_number: student.roll_number
      });
    }

    res.status(201).json({ success: true, message: `Visitor ${visitor_name.trim()} checked in.`, data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/visitors/:id/check-out - Security / Warden / Admin logs visitor check-out timestamp
router.patch('/:id/check-out', authorize('security', 'warden', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const [[vis]] = await pool.query('SELECT * FROM visitors WHERE id = ?', [id]);
    if (!vis) {
      return res.status(404).json({ success: false, message: 'Visitor record not found.' });
    }
    if (vis.status === 'checked_out') {
      return res.status(400).json({ success: false, message: 'Visitor has already checked out.' });
    }

    await pool.query(
      "UPDATE visitors SET status = 'checked_out', check_out_time = NOW() WHERE id = ?",
      [id]
    );

    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:security').to('role:admin').to(`student:${vis.student_id}`).emit('visitor:update', {
        type: 'check_out',
        visitor_id: vis.id,
        visitor_name: vis.visitor_name
      });
    }

    res.json({ success: true, message: `Visitor ${vis.visitor_name} checked out.` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
