const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/requests
router.get('/', authorize('admin', 'warden', 'student', 'parent', 'security'), async (req, res, next) => {
  try {
    const { status } = req.query;
    let sql = `
      SELECT sr.*, sp.roll_number, u.full_name AS student_name,
             r.room_number, ru.full_name AS reviewer_name
      FROM student_requests sr
      JOIN student_profiles sp ON sr.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      LEFT JOIN users ru ON sr.reviewed_by = ru.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND sr.student_id = ?';
      params.push(req.user.student_id);
    } else if (req.user.role === 'parent') {
      if (!req.user.linked_student_ids?.length) {
        return res.json({ success: true, data: [] });
      }
      sql += ` AND sr.student_id IN (${req.user.linked_student_ids.map(() => '?').join(',')}) AND sr.status = 'approved'`;
      params.push(...req.user.linked_student_ids);
    } else if (req.user.role === 'security') {
      sql += " AND sr.status = 'approved'";
    }

    if (status && status !== 'all' && req.user.role !== 'parent' && req.user.role !== 'security') {
      sql += ' AND sr.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY sr.created_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/requests - Student submits leave/outpass request
router.post('/', authorize('student'), async (req, res, next) => {
  try {
    const { request_type, reason, destination, from_datetime, to_datetime } = req.body;
    if (!reason || !destination || !from_datetime || !to_datetime) {
      return res.status(400).json({ success: false, message: 'Reason, destination, and date/time range are required.' });
    }
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const fromDate = new Date(from_datetime);
    const toDate = new Date(to_datetime);
    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid date/time format.' });
    }
    if (fromDate < todayStart || toDate < todayStart) {
      return res.status(400).json({ success: false, message: 'Leave/outpass dates cannot be in the past.' });
    }
    if (toDate <= fromDate) {
      return res.status(400).json({ success: false, message: 'Return date/time must be after departure date/time.' });
    }

    const [result] = await pool.query(
      `INSERT INTO student_requests (student_id, request_type, reason, destination, from_datetime, to_datetime, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [req.user.student_id, request_type || 'Outpass', reason.trim(), destination.trim(), from_datetime, to_datetime]
    );

    res.status(201).json({ success: true, message: 'Leave/outpass request submitted.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/requests/:id/review - Warden approves or rejects leave request
router.patch('/:id/review', authorize('warden', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { status, review_notes } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be 'approved' or 'rejected'." });
    }

    await conn.beginTransaction();
    const [[reqRow]] = await conn.query('SELECT * FROM student_requests WHERE id = ?', [id]);
    if (!reqRow) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }

    const outpassCode = status === 'approved'
      ? (reqRow.outpass_code || `OP-${new Date().getFullYear()}-${String(id).padStart(4, '0')}`)
      : reqRow.outpass_code;

    await conn.query(
      'UPDATE student_requests SET status = ?, outpass_code = ?, reviewed_by = ?, review_notes = ?, reviewed_at = NOW() WHERE id = ?',
      [status, outpassCode, req.user.id, review_notes || null, id]
    );

    // If Home Leave or Medical Leave is approved, optionally update presence if active now
    if (status === 'approved' && ['Home Leave', 'Medical Leave'].includes(reqRow.request_type)) {
      const now = new Date();
      if (new Date(reqRow.from_datetime) <= now && new Date(reqRow.to_datetime) >= now) {
        await conn.query("UPDATE student_profiles SET presence_status = 'on_leave' WHERE id = ?", [reqRow.student_id]);
      }
    }

    await conn.commit();
    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:security').to(`student:${reqRow.student_id}`).emit('request:update', {
        id: Number(id),
        status,
        outpass_code: outpassCode
      });
    }
    res.json({ success: true, message: `Request ${status} successfully.`, data: { outpass_code: outpassCode } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// PATCH /api/requests/:id/verify - Security Staff verifies approved outpass & logs departure/return
router.patch('/:id/verify', authorize('security', 'warden', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { security_status } = req.body; // 'verified' | 'returned'
    if (!['verified', 'returned'].includes(security_status)) {
      return res.status(400).json({ success: false, message: "security_status must be 'verified' or 'returned'." });
    }

    await conn.beginTransaction();
    const [[reqRow]] = await conn.query('SELECT * FROM student_requests WHERE id = ?', [id]);
    if (!reqRow || reqRow.status !== 'approved') {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Only approved outpass/leave requests can be verified by security.' });
    }

    await conn.query(
      'UPDATE student_requests SET security_status = ?, verified_by = ?, verified_at = NOW() WHERE id = ?',
      [security_status, req.user.id, id]
    );

    const actionType = security_status === 'verified' ? 'exit' : 'entry';
    const nextPresence = security_status === 'verified' ? 'outside' : 'inside';
    await conn.query(
      'INSERT INTO gate_logs (student_id, action_type, checkpoint_name, purpose, outpass_id, recorded_by, log_time, notes) VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)',
      [reqRow.student_id, actionType, 'Main Gate (Outpass)', `${reqRow.request_type} (${reqRow.outpass_code || '#' + id})`, id, req.user.id, `Security ${security_status}`]
    );
    await conn.query('UPDATE student_profiles SET presence_status = ? WHERE id = ?', [nextPresence, reqRow.student_id]);

    await conn.commit();
    res.json({ success: true, message: `Outpass marked ${security_status}. Student marked ${nextPresence}.` });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
