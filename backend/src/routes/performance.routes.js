const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/performance - Admin (all), Student (own), Parent (linked student read-only)
router.get('/', authorize('admin', 'warden', 'student', 'parent'), async (req, res, next) => {
  try {
    let whereClause = 'WHERE u.is_active = 1';
    const params = [];

    if (req.user.role === 'student') {
      whereClause += ' AND sp.id = ?';
      params.push(req.user.student_id);
    } else if (req.user.role === 'parent') {
      if (!req.user.linked_student_ids?.length) {
        return res.json({ success: true, data: [], summary: null });
      }
      whereClause += ` AND sp.id IN (${req.user.linked_student_ids.map(() => '?').join(',')})`;
      params.push(...req.user.linked_student_ids);
    }

    const [rows] = await pool.query(`
      SELECT
        sp.id AS student_id,
        sp.roll_number,
        sp.department,
        sp.year_of_study,
        sp.presence_status,
        u.full_name,
        r.room_number,
        (SELECT COUNT(*) FROM student_attendance sa WHERE sa.student_id = sp.id) AS total_att,
        (SELECT SUM(CASE WHEN sa.status IN ('present', 'late') THEN 1 ELSE 0 END) FROM student_attendance sa WHERE sa.student_id = sp.id) AS present_att,
        (SELECT COALESCE(SUM(fr.amount_due), 0) FROM fee_records fr WHERE fr.student_id = sp.id) AS fee_due,
        (SELECT COALESCE(SUM(fr.amount_paid), 0) FROM fee_records fr WHERE fr.student_id = sp.id) AS fee_paid,
        (SELECT COUNT(*) FROM complaints c WHERE c.student_id = sp.id) AS total_complaints,
        (SELECT COUNT(*) FROM gate_logs gl WHERE gl.student_id = sp.id) AS gate_events,
        (SELECT COUNT(*) FROM student_requests sr WHERE sr.student_id = sp.id AND sr.status = 'approved') AS approved_leaves,
        (SELECT COUNT(*) FROM visitors v WHERE v.student_id = sp.id) AS visitor_count
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      ${whereClause}
      ORDER BY sp.roll_number ASC
    `, params);

    const students = rows.map((r) => {
      const attPct = r.total_att > 0 ? Math.round((Number(r.present_att || 0) / r.total_att) * 100) : 100;
      const feePct = Number(r.fee_due) > 0 ? Math.round((Number(r.fee_paid) / Number(r.fee_due)) * 100) : 100;
      const qualityScore = Math.min(100, Math.round(attPct * 0.6 + feePct * 0.4));
      return {
        student_id: r.student_id,
        roll_number: r.roll_number,
        full_name: r.full_name,
        department: r.department,
        year_of_study: r.year_of_study,
        room_number: r.room_number,
        presence_status: r.presence_status,
        attendance_pct: attPct,
        fee_compliance_pct: feePct,
        fee_due: Number(r.fee_due),
        fee_paid: Number(r.fee_paid),
        total_complaints: r.total_complaints,
        gate_events: r.gate_events,
        approved_leaves: r.approved_leaves,
        visitor_count: r.visitor_count,
        quality_score: qualityScore
      };
    });

    const avgAttendance = students.length
      ? Math.round(students.reduce((a, b) => a + b.attendance_pct, 0) / students.length)
      : 0;
    const avgFeeCompliance = students.length
      ? Math.round(students.reduce((a, b) => a + b.fee_compliance_pct, 0) / students.length)
      : 0;
    const avgScore = students.length
      ? Math.round(students.reduce((a, b) => a + b.quality_score, 0) / students.length)
      : 0;

    res.json({
      success: true,
      summary: {
        total_students: students.length,
        avg_attendance: avgAttendance,
        avg_fee_compliance: avgFeeCompliance,
        avg_quality_score: avgScore,
        total_gate_events: students.reduce((a, b) => a + b.gate_events, 0),
        total_visitors: students.reduce((a, b) => a + b.visitor_count, 0)
      },
      data: students
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
