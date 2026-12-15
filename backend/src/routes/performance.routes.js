const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// Helper to average only non-null numeric values
function safeAvg(values) {
  const valid = values.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
  if (!valid.length) return null;
  return Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
}

// GET /api/performance - Admin/Warden (all), Student (own), Parent (linked student read-only)
router.get('/', authorize('super_admin', 'admin', 'warden', 'student', 'parent'), async (req, res, next) => {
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
        (SELECT COALESCE(SUM(CASE WHEN sa.status IN ('present', 'late') THEN 1 ELSE 0 END), 0) FROM student_attendance sa WHERE sa.student_id = sp.id) AS present_att,
        (SELECT COUNT(*) FROM fee_records fr WHERE fr.student_id = sp.id) AS fee_count,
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
      const hasAttendance = Number(r.total_att) > 0;
      const hasFee = Number(r.fee_count) > 0 && Number(r.fee_due) > 0;

      const attPct = hasAttendance
        ? Math.round((Number(r.present_att) / Number(r.total_att)) * 100)
        : null;
      const feePct = hasFee
        ? Math.min(100, Math.round((Number(r.fee_paid) / Number(r.fee_due)) * 100))
        : null;

      let qualityScore = null;
      let scoreStatus = 'unavailable'; // 'complete' | 'provisional' | 'unavailable'
      let scoreNote = 'Missing both attendance and fee records';

      if (attPct !== null && feePct !== null) {
        qualityScore = Math.min(100, Math.round(attPct * 0.6 + feePct * 0.4));
        scoreStatus = 'complete';
        scoreNote = 'Formula: (Attendance × 60%) + (Fee Compliance × 40%)';
      } else if (attPct !== null) {
        qualityScore = attPct;
        scoreStatus = 'provisional';
        scoreNote = 'Provisional (attendance only; fee records missing)';
      } else if (feePct !== null) {
        qualityScore = feePct;
        scoreStatus = 'provisional';
        scoreNote = 'Provisional (fees only; attendance records missing)';
      }

      return {
        student_id: r.student_id,
        roll_number: r.roll_number,
        full_name: r.full_name,
        department: r.department,
        year_of_study: r.year_of_study,
        room_number: r.room_number,
        presence_status: r.presence_status,
        attendance_records: Number(r.total_att),
        fee_records: Number(r.fee_count),
        attendance_pct: attPct,
        fee_compliance_pct: feePct,
        fee_due: Number(r.fee_due),
        fee_paid: Number(r.fee_paid),
        total_complaints: r.total_complaints,
        gate_events: r.gate_events,
        approved_leaves: r.approved_leaves,
        visitor_count: r.visitor_count,
        quality_score: qualityScore,
        score_status: scoreStatus,
        score_note: scoreNote
      };
    });

    res.json({
      success: true,
      formula: 'Quality Score = (Attendance % × 60%) + (Fee Compliance % × 40%)',
      summary: {
        total_students: students.length,
        avg_attendance: safeAvg(students.map((s) => s.attendance_pct)),
        avg_fee_compliance: safeAvg(students.map((s) => s.fee_compliance_pct)),
        avg_quality_score: safeAvg(students.map((s) => s.quality_score)),
        provisional_count: students.filter((s) => s.score_status === 'provisional').length,
        unavailable_count: students.filter((s) => s.score_status === 'unavailable').length,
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
