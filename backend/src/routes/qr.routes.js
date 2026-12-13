const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// POST /api/qr/scan - Verify student QR code and record attendance (warden/admin) OR gate entry/exit (security/warden/admin)
router.post('/scan', authorize('warden', 'security', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { qr_token, mode, action_type, checkpoint_name, attendance_date, attendance_status, purpose } = req.body;
    if (!qr_token || !String(qr_token).trim()) {
      return res.status(400).json({ success: false, message: 'QR token is required.' });
    }
    const cleanToken = String(qr_token).trim();

    await conn.beginTransaction();
    const [[student]] = await conn.query(`
      SELECT sp.id, sp.roll_number, sp.department, sp.presence_status, sp.qr_token,
             u.full_name, u.is_active, r.room_number, r.block_name
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      WHERE sp.qr_token = ? OR sp.roll_number = ?
      LIMIT 1
    `, [cleanToken, cleanToken]);

    if (!student || !student.is_active) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Invalid QR code or inactive student account.' });
    }

    const scanMode = mode || (req.user.role === 'security' ? 'gate' : 'attendance');

    if (scanMode === 'attendance') {
      if (!['warden', 'admin'].includes(req.user.role)) {
        await conn.rollback();
        return res.status(403).json({ success: false, message: 'Only Warden or Admin can mark QR attendance.' });
      }
      const dateStr = attendance_date || new Date().toISOString().split('T')[0];
      const finalStatus = ['present', 'absent', 'late', 'on_leave'].includes(attendance_status) ? attendance_status : 'present';

      await conn.query(
        `INSERT INTO student_attendance (student_id, attendance_date, status, remarks, marked_by)
         VALUES (?, ?, ?, 'Marked via QR Scan', ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), remarks = 'Updated via QR Scan', marked_by = VALUES(marked_by)`,
        [student.id, dateStr, finalStatus, req.user.id]
      );

      await conn.commit();
      return res.json({
        success: true,
        mode: 'attendance',
        message: `${student.full_name} (${student.roll_number}) marked ${finalStatus.toUpperCase()} for ${dateStr}.`,
        student: { id: student.id, full_name: student.full_name, roll_number: student.roll_number, room_number: student.room_number, status: finalStatus }
      });
    }

    // Gate mode (entry / exit)
    const gateAction = ['entry', 'exit'].includes(action_type)
      ? action_type
      : (student.presence_status === 'inside' ? 'exit' : 'entry');
    const cp = checkpoint_name || 'Main Gate (QR Scanner)';

    await conn.query(
      'INSERT INTO gate_logs (student_id, action_type, checkpoint_name, purpose, recorded_by, log_time, notes) VALUES (?, ?, ?, ?, ?, NOW(), ?)',
      [student.id, gateAction, cp, purpose || `QR ${gateAction}`, req.user.id, `Verified QR: ${student.qr_token}`]
    );
    const nextPresence = gateAction === 'entry' ? 'inside' : 'outside';
    await conn.query('UPDATE student_profiles SET presence_status = ? WHERE id = ?', [nextPresence, student.id]);

    await conn.commit();

    const io = req.app.get('io');
    if (io) {
      io.to('role:warden').to('role:security').to('role:admin').to(`student:${student.id}`).emit('gate:update', {
        student_id: student.id,
        full_name: student.full_name,
        roll_number: student.roll_number,
        action_type: gateAction,
        presence_status: nextPresence,
        checkpoint_name: cp
      });
    }

    res.json({
      success: true,
      mode: 'gate',
      message: `QR Gate ${gateAction.toUpperCase()} recorded for ${student.full_name} (${student.roll_number}). Presence: ${nextPresence}.`,
      student: {
        id: student.id,
        full_name: student.full_name,
        roll_number: student.roll_number,
        room_number: student.room_number,
        action_type: gateAction,
        presence_status: nextPresence
      }
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
