const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/attendance (supports date, month=YYYY-MM, year=YYYY, status)
router.get('/', authorize('admin', 'warden', 'student', 'parent'), async (req, res, next) => {
  try {
    const { date, month, year, student_id, status } = req.query;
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
    } else if (month) {
      sql += " AND DATE_FORMAT(sa.attendance_date, '%Y-%m') = ?";
      params.push(month);
    } else if (year) {
      sql += ' AND YEAR(sa.attendance_date) = ?';
      params.push(Number(year));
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

// GET /api/attendance/bulk-sheet?date=YYYY-MM-DD
router.get('/bulk-sheet', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const [rows] = await pool.query(`
      SELECT
        sp.id AS student_id,
        sp.roll_number,
        u.full_name AS student_name,
        r.room_number,
        sa.id AS attendance_id,
        sa.status AS existing_status,
        sa.remarks AS existing_remarks,
        (
          SELECT sr.request_type
          FROM student_requests sr
          WHERE sr.student_id = sp.id
            AND sr.status = 'approved'
            AND DATE(sr.from_datetime) <= ?
            AND DATE(sr.to_datetime) >= ?
          ORDER BY sr.id DESC
          LIMIT 1
        ) AS approved_leave_type
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      LEFT JOIN student_attendance sa ON sa.student_id = sp.id AND sa.attendance_date = ?
      WHERE u.is_active = 1
      ORDER BY sp.roll_number ASC
    `, [date, date, date]);

    const sheet = rows.map((row) => {
      const hasApprovedLeave = Boolean(row.approved_leave_type);
      return {
        ...row,
        has_approved_leave: hasApprovedLeave,
        status: hasApprovedLeave ? 'on_leave' : (row.existing_status || 'present'),
        remarks: row.existing_remarks || ''
      };
    });

    res.json({ success: true, date, data: sheet });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/bulk - Save all students' attendance in one transaction (no duplicates, preserves existing)
router.post('/bulk', authorize('warden', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { attendance_date, entries } = req.body;
    if (!attendance_date || !Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ success: false, message: 'attendance_date and entries array are required.' });
    }

    const validStatuses = ['present', 'absent', 'late', 'on_leave'];
    await conn.beginTransaction();

    const [leaveRows] = await conn.query(
      `SELECT DISTINCT student_id FROM student_requests
       WHERE status = 'approved' AND DATE(from_datetime) <= ? AND DATE(to_datetime) >= ?`,
      [attendance_date, attendance_date]
    );
    const leaveSet = new Set(leaveRows.map((r) => r.student_id));

    for (const entry of entries) {
      if (!entry.student_id || !validStatuses.includes(entry.status)) continue;
      const finalStatus = leaveSet.has(Number(entry.student_id)) ? 'on_leave' : entry.status;
      await conn.query(
        `INSERT INTO student_attendance (student_id, attendance_date, status, remarks, marked_by)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           status = VALUES(status),
           remarks = VALUES(remarks),
           marked_by = VALUES(marked_by)`,
        [entry.student_id, attendance_date, finalStatus, entry.remarks || null, req.user.id]
      );
    }

    await conn.commit();
    res.json({ success: true, message: `Bulk attendance saved for ${attendance_date}.` });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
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
      'UPDATE student_attendance SET status = ?, remarks = COALESCE(?, remarks), marked_by = ? WHERE id = ?',
      [status, remarks ?? null, req.user.id, req.params.id]
    );
    res.json({ success: true, message: 'Attendance updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/:id/challenge - Student challenges an incorrect 'late' attendance mark
router.post('/:id/challenge', authorize('student'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Please provide a reason for your correction request.' });
    }

    const [[record]] = await pool.query('SELECT * FROM student_attendance WHERE id = ?', [id]);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Attendance record not found.' });
    }
    if (record.student_id !== req.user.student_id) {
      return res.status(403).json({ success: false, message: 'You can only challenge your own attendance.' });
    }
    if (record.status !== 'late') {
      return res.status(400).json({ success: false, message: 'Only Late attendance entries can be challenged.' });
    }
    if (record.challenge_status === 'pending') {
      return res.status(409).json({ success: false, message: 'A correction request is already pending for this record.' });
    }

    await pool.query(
      `UPDATE student_attendance
       SET challenge_status = 'pending', challenge_reason = ?, challenged_at = NOW(), challenge_review_notes = NULL
       WHERE id = ?`,
      [String(reason).trim(), id]
    );

    res.json({ success: true, message: 'Attendance correction request submitted to Warden.' });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/attendance/:id/challenge-review - Warden/Admin approves or rejects a student's late challenge
router.patch('/:id/challenge-review', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { decision, review_notes } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ success: false, message: "Decision must be 'approved' or 'rejected'." });
    }

    const [[record]] = await pool.query('SELECT * FROM student_attendance WHERE id = ?', [id]);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Attendance record not found.' });
    }

    const nextAttendanceStatus = decision === 'approved' ? 'present' : record.status;
    await pool.query(
      `UPDATE student_attendance
       SET status = ?, challenge_status = ?, challenge_reviewed_by = ?, challenge_review_notes = ?
       WHERE id = ?`,
      [nextAttendanceStatus, decision, req.user.id, review_notes || null, id]
    );

    res.json({
      success: true,
      message: decision === 'approved' ? 'Challenge approved and attendance updated to Present.' : 'Challenge rejected.'
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
