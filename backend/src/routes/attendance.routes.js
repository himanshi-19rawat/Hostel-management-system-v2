const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/attendance
router.get('/', authorize('admin', 'warden', 'student', 'parent'), async (req, res, next) => {
  try {
    const { date, student_id, status } = req.query;
    let sql = `
      SELECT sa.*, sp.roll_number, u.full_name AS student_name, r.room_number
      FROM student_attendance sa
      JOIN student_profiles sp ON sa.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND sa.student_id = ?';
      params.push(req.user.student_id);
    } else if (req.user.role === 'parent') {
      if (!req.user.linked_student_ids?.length) {
        return res.json({ success: true, data: [] });
      }
      sql += ` AND sa.student_id IN (${req.user.linked_student_ids.map(() => '?').join(',')})`;
      params.push(...req.user.linked_student_ids);
    } else if (student_id) {
      sql += ' AND sa.student_id = ?';
      params.push(student_id);
    }

    if (date) {
      sql += ' AND sa.attendance_date = ?';
      params.push(date);
    }
    if (status && status !== 'all') {
      sql += ' AND sa.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY sa.attendance_date DESC, sp.roll_number ASC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance - Mark single attendance (prevents duplicate student + date)
router.post('/', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const { student_id, attendance_date, status, remarks } = req.body;
    if (!student_id || !attendance_date || !status) {
      return res.status(400).json({ success: false, message: 'student_id, attendance_date, and status are required.' });
    }

    const [existing] = await pool.query(
      'SELECT id FROM student_attendance WHERE student_id = ? AND attendance_date = ?',
      [student_id, attendance_date]
    );
    if (existing.length) {
      return res.status(409).json({
        success: false,
        message: 'Attendance already marked for this student on the selected date. Use update instead.'
      });
    }

    const [result] = await pool.query(
      'INSERT INTO student_attendance (student_id, attendance_date, status, remarks, marked_by) VALUES (?, ?, ?, ?, ?)',
      [student_id, attendance_date, status, remarks || null, req.user.id]
    );

    res.status(201).json({ success: true, message: 'Attendance marked successfully.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/attendance/:id - Update existing attendance record
router.put('/:id', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const { status, remarks } = req.body;
    await pool.query(
      'UPDATE student_attendance SET status = ?, remarks = ?, marked_by = ? WHERE id = ?',
      [status, remarks || null, req.user.id, req.params.id]
    );
    res.json({ success: true, message: 'Attendance updated successfully.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
