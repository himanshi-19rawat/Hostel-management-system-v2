const express = require('express');
const pool = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// GET /api/dashboard/summary - Role-aware dashboard data from real MySQL queries
router.get('/summary', authenticate, async (req, res, next) => {
  try {
    const { role, id: userId, student_id: studentId, linked_student_ids: linkedIds } = req.user;

    if (role === 'admin') {
      const [[studentsCount]] = await pool.query(
        'SELECT COUNT(*) AS total FROM student_profiles sp JOIN users u ON sp.user_id = u.id WHERE u.is_active = 1'
      );
      const [[roomsStats]] = await pool.query(`
        SELECT
          COUNT(*) AS total_rooms,
          COALESCE(SUM(capacity), 0) AS total_beds
        FROM rooms
      `);
      const [[allocStats]] = await pool.query(`
        SELECT
          COUNT(DISTINCT room_id) AS occupied_rooms,
          COUNT(*) AS occupied_beds
        FROM room_allocations WHERE status = 'active'
      `);
      const [[usersCount]] = await pool.query('SELECT COUNT(*) AS total FROM users');
      const [roleBreakdown] = await pool.query(
        'SELECT role, COUNT(*) AS count FROM users GROUP BY role'
      );
      const [recentUsers] = await pool.query(
        'SELECT id, full_name, email, role, is_active, created_at FROM users ORDER BY created_at DESC LIMIT 5'
      );
      const [[tqmStats]] = await pool.query(
        'SELECT COALESCE(ROUND(AVG(rating), 2), 0) AS avg_rating, COUNT(*) AS total_feedback FROM tqm_feedback'
      );

      return res.json({
        success: true,
        role,
        stats: {
          total_students: studentsCount.total,
          total_rooms: roomsStats.total_rooms,
          occupied_rooms: allocStats.occupied_rooms,
          available_beds: Math.max(0, roomsStats.total_beds - allocStats.occupied_beds),
          total_beds: roomsStats.total_beds,
          occupied_beds: allocStats.occupied_beds,
          total_users: usersCount.total,
          tqm_avg_rating: Number(tqmStats.avg_rating),
          tqm_total_feedback: tqmStats.total_feedback
        },
        roleBreakdown,
        recentUsers
      });
    }

    if (role === 'warden') {
      const [wardenStudents] = await pool.query(`
        SELECT
          sp.id, sp.roll_number, sp.department, sp.year_of_study, sp.presence_status,
          u.full_name, u.phone,
          r.room_number, r.block_name, ra.bed_number,
          (SELECT pu.full_name FROM parent_student_links psl JOIN users pu ON psl.parent_user_id = pu.id WHERE psl.student_id = sp.id ORDER BY psl.is_primary DESC, psl.id ASC LIMIT 1) AS parent_name,
          (SELECT psl.relationship FROM parent_student_links psl WHERE psl.student_id = sp.id ORDER BY psl.is_primary DESC, psl.id ASC LIMIT 1) AS parent_relationship,
          (SELECT gl.action_type FROM gate_logs gl WHERE gl.student_id = sp.id ORDER BY gl.log_time DESC LIMIT 1) AS last_gate_action,
          (SELECT gl.checkpoint_name FROM gate_logs gl WHERE gl.student_id = sp.id ORDER BY gl.log_time DESC LIMIT 1) AS last_gate_checkpoint,
          (SELECT gl.log_time FROM gate_logs gl WHERE gl.student_id = sp.id ORDER BY gl.log_time DESC LIMIT 1) AS last_gate_time,
          (SELECT sr.request_type FROM student_requests sr WHERE sr.student_id = sp.id AND sr.status = 'approved' ORDER BY sr.from_datetime DESC LIMIT 1) AS leave_type,
          (SELECT sr.destination FROM student_requests sr WHERE sr.student_id = sp.id AND sr.status = 'approved' ORDER BY sr.from_datetime DESC LIMIT 1) AS leave_destination,
          (SELECT sr.from_datetime FROM student_requests sr WHERE sr.student_id = sp.id AND sr.status = 'approved' ORDER BY sr.from_datetime DESC LIMIT 1) AS leave_from,
          (SELECT sr.to_datetime FROM student_requests sr WHERE sr.student_id = sp.id AND sr.status = 'approved' ORDER BY sr.from_datetime DESC LIMIT 1) AS leave_to
        FROM student_profiles sp
        JOIN users u ON sp.user_id = u.id
        LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
        LEFT JOIN rooms r ON ra.room_id = r.id
        WHERE u.is_active = 1 AND sp.presence_status IN ('inside', 'on_leave')
        ORDER BY sp.roll_number ASC
      `);
      const presentStudents = wardenStudents.filter(s => s.presence_status === 'inside');
      const onLeaveStudents = wardenStudents.filter(s => s.presence_status === 'on_leave');

      const [[pendingReq]] = await pool.query(
        "SELECT COUNT(*) AS total FROM student_requests WHERE status = 'pending'"
      );
      const [[pendingComp]] = await pool.query(
        "SELECT COUNT(*) AS total FROM complaints WHERE status IN ('open', 'in_progress')"
      );
      const [[feeOverview]] = await pool.query(`
        SELECT
          COALESCE(SUM(amount_due), 0) AS total_due,
          COALESCE(SUM(amount_paid), 0) AS total_collected,
          COALESCE(SUM(amount_due - amount_paid), 0) AS total_pending
        FROM fee_records
      `);
      const [messAlerts] = await pool.query(
        'SELECT id, item_name, category, quantity, unit, reorder_level FROM mess_inventory WHERE quantity <= reorder_level ORDER BY quantity ASC'
      );
      const [recentLeaves] = await pool.query(`
        SELECT sr.id, sr.request_type, sr.destination, sr.from_datetime, sr.to_datetime, sr.status,
               u.full_name AS student_name, sp.roll_number
        FROM student_requests sr
        JOIN student_profiles sp ON sr.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        WHERE sr.status = 'pending'
        ORDER BY sr.created_at DESC LIMIT 5
      `);
      const [recentNotices] = await pool.query(
        'SELECT id, title, category, event_date, is_pinned, created_at FROM notices ORDER BY is_pinned DESC, created_at DESC LIMIT 4'
      );

      return res.json({
        success: true,
        role,
        stats: {
          present_students: presentStudents.length,
          on_leave_students: onLeaveStudents.length,
          pending_outpass: pendingReq.total,
          pending_complaints: pendingComp.total,
          fee_total_due: Number(feeOverview.total_due),
          fee_collected: Number(feeOverview.total_collected),
          fee_pending: Number(feeOverview.total_pending),
          mess_alerts_count: messAlerts.length
        },
        presentStudents,
        onLeaveStudents,
        messAlerts,
        recentLeaves,
        recentNotices
      });
    }

    if (role === 'student') {
      if (!studentId) {
        return res.status(404).json({ success: false, message: 'Student profile not found.' });
      }
      const [roomRows] = await pool.query(`
        SELECT r.room_number, r.block_name, r.floor_number, r.room_type, r.amenities, ra.bed_number, ra.allocated_date
        FROM room_allocations ra
        JOIN rooms r ON ra.room_id = r.id
        WHERE ra.student_id = ? AND ra.status = 'active'
        LIMIT 1
      `, [studentId]);

      const [[attStats]] = await pool.query(`
        SELECT
          COUNT(*) AS total_days,
          SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS present_days
        FROM student_attendance
        WHERE student_id = ?
      `, [studentId]);

      const attendancePct = attStats.total_days > 0
        ? Math.round((attStats.present_days / attStats.total_days) * 100)
        : 100;

      const [[feeStats]] = await pool.query(`
        SELECT
          COALESCE(SUM(amount_due - amount_paid), 0) AS pending_dues,
          COALESCE(SUM(amount_paid), 0) AS total_paid
        FROM fee_records WHERE student_id = ?
      `, [studentId]);

      const [latestRequests] = await pool.query(
        'SELECT id, request_type, destination, from_datetime, to_datetime, status, created_at FROM student_requests WHERE student_id = ? ORDER BY created_at DESC LIMIT 4',
        [studentId]
      );
      const [latestComplaints] = await pool.query(
        'SELECT id, category, title, priority, status, created_at FROM complaints WHERE student_id = ? ORDER BY created_at DESC LIMIT 4',
        [studentId]
      );
      const [latestNotices] = await pool.query(
        "SELECT id, title, content, category, event_date, is_pinned, created_at FROM notices WHERE target_audience IN ('all', 'students') ORDER BY is_pinned DESC, created_at DESC LIMIT 5"
      );

      return res.json({
        success: true,
        role,
        room: roomRows[0] || null,
        stats: {
          attendance_percentage: attendancePct,
          total_attendance_days: attStats.total_days,
          pending_fee_dues: Number(feeStats.pending_dues),
          total_fee_paid: Number(feeStats.total_paid),
          active_leaves: latestRequests.filter(r => r.status === 'pending').length,
          open_complaints: latestComplaints.filter(c => c.status !== 'closed' && c.status !== 'resolved').length
        },
        latestRequests,
        latestComplaints,
        latestNotices
      });
    }

    if (role === 'parent') {
      if (!linkedIds || linkedIds.length === 0) {
        return res.json({
          success: true,
          role,
          linkedStudent: null,
          gateLogs: [],
          approvedLeaves: [],
          notices: []
        });
      }
      const primaryStudentId = linkedIds[0];
      const [studentRows] = await pool.query(`
        SELECT sp.id, sp.roll_number, sp.department, sp.year_of_study, sp.presence_status, sp.blood_group,
               u.full_name, u.email, u.phone,
               r.room_number, r.block_name, ra.bed_number
        FROM student_profiles sp
        JOIN users u ON sp.user_id = u.id
        LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
        LEFT JOIN rooms r ON ra.room_id = r.id
        WHERE sp.id = ?
      `, [primaryStudentId]);

      const [gateLogs] = await pool.query(
        'SELECT id, action_type, checkpoint_name, purpose, log_time, notes FROM gate_logs WHERE student_id = ? ORDER BY log_time DESC LIMIT 8',
        [primaryStudentId]
      );
      const [approvedLeaves] = await pool.query(
        "SELECT id, request_type, reason, destination, from_datetime, to_datetime, reviewed_at FROM student_requests WHERE student_id = ? AND status = 'approved' ORDER BY from_datetime DESC LIMIT 5",
        [primaryStudentId]
      );
      const [notices] = await pool.query(
        "SELECT id, title, content, category, event_date, created_at FROM notices WHERE target_audience IN ('all', 'parents') ORDER BY is_pinned DESC, created_at DESC LIMIT 5"
      );

      return res.json({
        success: true,
        role,
        linkedStudent: studentRows[0] || null,
        gateLogs,
        approvedLeaves,
        notices
      });
    }

    if (role === 'security') {
      const [[insideCount]] = await pool.query(
        "SELECT COUNT(*) AS total FROM student_profiles WHERE presence_status = 'inside'"
      );
      const [[outsideCount]] = await pool.query(
        "SELECT COUNT(*) AS total FROM student_profiles WHERE presence_status IN ('outside', 'on_leave')"
      );
      const [recentEntries] = await pool.query(`
        SELECT gl.id, gl.checkpoint_name, gl.log_time, gl.purpose, u.full_name AS student_name, sp.roll_number
        FROM gate_logs gl
        JOIN student_profiles sp ON gl.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        WHERE gl.action_type = 'entry'
        ORDER BY gl.log_time DESC LIMIT 6
      `);
      const [recentExits] = await pool.query(`
        SELECT gl.id, gl.checkpoint_name, gl.log_time, gl.purpose, u.full_name AS student_name, sp.roll_number
        FROM gate_logs gl
        JOIN student_profiles sp ON gl.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        WHERE gl.action_type = 'exit'
        ORDER BY gl.log_time DESC LIMIT 6
      `);

      return res.json({
        success: true,
        role,
        stats: {
          students_inside: insideCount.total,
          students_outside: outsideCount.total,
          recent_entries_count: recentEntries.length,
          recent_exits_count: recentExits.length
        },
        recentEntries,
        recentExits
      });
    }

    res.status(400).json({ success: false, message: 'Unsupported role.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
