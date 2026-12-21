const express = require('express');
const pool = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// GET /api/dashboard/summary - Role-aware dashboard data from real MySQL queries
router.get('/summary', authenticate, async (req, res, next) => {
  try {
    const { role, id: userId, student_id: studentId, linked_student_ids: linkedIds } = req.user;

    if (role === 'super_admin') {
      const [[hostelStats]] = await pool.query(
        'SELECT COUNT(*) AS total_hostels, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_hostels FROM hostels'
      );
      const [[studentsCount]] = await pool.query(
        'SELECT COUNT(*) AS total FROM student_profiles sp JOIN users u ON sp.user_id = u.id WHERE u.is_active = 1'
      );
      const [[roomsStats]] = await pool.query('SELECT COUNT(*) AS total_rooms, COALESCE(SUM(capacity), 0) AS total_beds FROM rooms');
      const [[allocStats]] = await pool.query("SELECT COUNT(DISTINCT room_id) AS occupied_rooms, COUNT(*) AS occupied_beds FROM room_allocations WHERE status = 'active'");
      const [[usersCount]] = await pool.query('SELECT COUNT(*) AS total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users FROM users');
      const [[hostelAdmins]] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'");
      const [[tqmStats]] = await pool.query('SELECT COALESCE(ROUND(AVG(rating), 2), 0) AS avg_rating, COUNT(*) AS total_feedback FROM tqm_feedback');
      const [[complaintStats]] = await pool.query("SELECT COUNT(*) AS open_complaints FROM complaints WHERE status IN ('open', 'in_progress')");
      const [roleBreakdown] = await pool.query('SELECT role, COUNT(*) AS count FROM users GROUP BY role ORDER BY count DESC');
      const [recentUsers] = await pool.query('SELECT id, full_name, email, role, designation, is_active, created_at FROM users ORDER BY created_at DESC LIMIT 8');
      const [settingsRows] = await pool.query('SELECT setting_key, setting_value FROM hostel_settings');
      const hostelInfo = settingsRows.reduce((acc, row) => {
        acc[row.setting_key] = row.setting_value;
        return acc;
      }, {});

      return res.json({
        success: true,
        role,
        stats: {
          total_hostels: hostelStats.total_hostels,
          active_hostels: Number(hostelStats.active_hostels || 0),
          total_users: usersCount.total,
          active_users: Number(usersCount.active_users || 0),
          hostel_admins: hostelAdmins.total,
          total_students: studentsCount.total,
          total_rooms: roomsStats.total_rooms,
          occupied_rooms: allocStats.occupied_rooms,
          available_beds: Math.max(0, roomsStats.total_beds - allocStats.occupied_beds),
          open_complaints: complaintStats.open_complaints,
          tqm_avg_rating: Number(tqmStats.avg_rating),
          tqm_total_feedback: tqmStats.total_feedback
        },
        hostelInfo,
        roleBreakdown,
        recentUsers
      });
    }

    if (role === 'accountant') {
      const [[feeSummary]] = await pool.query(`
        SELECT
          COUNT(*) AS total_invoices,
          COALESCE(SUM(amount_due), 0) AS total_billed,
          COALESCE(SUM(amount_paid), 0) AS total_collected,
          COALESCE(SUM(amount_due - amount_paid), 0) AS total_pending,
          SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
          SUM(CASE WHEN status != 'paid' AND due_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_count
        FROM fee_records
      `);
      const [recentPayments] = await pool.query(`
        SELECT fp.id, fp.amount, fp.payment_method, fp.transaction_ref AS reference_number, fp.payment_date AS paid_at,
               fp.verification_status, fr.invoice_number, fr.billing_month, u.full_name AS student_name, sp.roll_number
        FROM fee_payments fp
        JOIN fee_records fr ON fp.fee_record_id = fr.id
        JOIN student_profiles sp ON fr.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        ORDER BY fp.payment_date DESC, fp.id DESC LIMIT 8
      `);
      const [pendingDues] = await pool.query(`
        SELECT fr.id, fr.invoice_number, fr.fee_type, fr.billing_month, fr.amount_due, fr.amount_paid,
               (fr.amount_due - fr.amount_paid) AS balance, fr.due_date, fr.status,
               u.full_name AS student_name, sp.roll_number
        FROM fee_records fr
        JOIN student_profiles sp ON fr.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        WHERE fr.status != 'paid'
        ORDER BY fr.due_date ASC LIMIT 8
      `);
      return res.json({
        success: true,
        role,
        erp_note: 'Core university accounting is managed by the University ERP. Live ERP sync is not connected in this hostel module.',
        stats: {
          total_invoices: feeSummary.total_invoices,
          total_billed: Number(feeSummary.total_billed),
          total_collected: Number(feeSummary.total_collected),
          total_pending: Number(feeSummary.total_pending),
          paid_count: Number(feeSummary.paid_count || 0),
          overdue_count: Number(feeSummary.overdue_count || 0)
        },
        recentPayments,
        pendingDues
      });
    }

    if (role === 'mess_manager') {
      const [[invStats]] = await pool.query(`
        SELECT COUNT(*) AS total_items,
               SUM(CASE WHEN quantity <= reorder_level THEN 1 ELSE 0 END) AS low_stock_count
        FROM mess_inventory
      `);
      const [[fbStats]] = await pool.query('SELECT COUNT(*) AS total_feedback, COALESCE(ROUND(AVG(rating), 2), 0) AS avg_rating FROM mess_feedback');
      const [[foodComp]] = await pool.query("SELECT COUNT(*) AS open_count FROM complaints WHERE category = 'Mess Quality' AND status IN ('open', 'in_progress')");
      const [lowStockItems] = await pool.query('SELECT id, item_name, category, quantity, unit, reorder_level, supplier_name FROM mess_inventory WHERE quantity <= reorder_level ORDER BY quantity ASC LIMIT 8');
      const [recentFeedback] = await pool.query(`
        SELECT mf.id, mf.meal_type, mf.rating, mf.comments AS comment, mf.created_at, u.full_name AS student_name
        FROM mess_feedback mf
        JOIN student_profiles sp ON mf.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        ORDER BY mf.created_at DESC LIMIT 6
      `);
      const [foodComplaints] = await pool.query(`
        SELECT c.id, c.title, c.priority, c.status, c.created_at, u.full_name AS student_name
        FROM complaints c
        JOIN student_profiles sp ON c.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        WHERE c.category = 'Mess Quality'
        ORDER BY FIELD(c.status, 'open', 'in_progress', 'resolved', 'closed'), c.created_at DESC LIMIT 6
      `);
      return res.json({
        success: true,
        role,
        stats: {
          total_items: invStats.total_items,
          low_stock_count: Number(invStats.low_stock_count || 0),
          avg_rating: Number(fbStats.avg_rating),
          total_feedback: fbStats.total_feedback,
          open_food_complaints: foodComp.open_count
        },
        lowStockItems,
        recentFeedback,
        foodComplaints
      });
    }

    if (role === 'maintenance_staff') {
      const [[mStats]] = await pool.query(`
        SELECT
          COUNT(*) AS total_requests,
          SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count,
          SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count,
          SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) AS resolved_count
        FROM complaints WHERE request_kind = 'maintenance'
      `);
      const [activeRequests] = await pool.query(`
        SELECT c.id, c.category, c.title, c.asset_location, c.priority, c.status, c.created_at,
               u.full_name AS student_name, r.room_number,
               GREATEST(0, TIMESTAMPDIFF(HOUR, c.created_at, COALESCE(c.resolved_at, NOW()))) AS age_hours
        FROM complaints c
        JOIN student_profiles sp ON c.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
        LEFT JOIN rooms r ON ra.room_id = r.id
        WHERE c.request_kind = 'maintenance'
        ORDER BY FIELD(c.status, 'open', 'in_progress', 'resolved', 'closed'), c.created_at DESC LIMIT 10
      `);
      return res.json({
        success: true,
        role,
        stats: {
          total_requests: mStats.total_requests,
          open_count: Number(mStats.open_count || 0),
          in_progress_count: Number(mStats.in_progress_count || 0),
          resolved_count: Number(mStats.resolved_count || 0)
        },
        activeRequests
      });
    }

    if (role === 'vendor') {
      const [[orderStats]] = await pool.query(`
        SELECT
          COUNT(*) AS total_orders,
          SUM(CASE WHEN delivery_status = 'awaiting_dispatch' THEN 1 ELSE 0 END) AS awaiting_dispatch,
          SUM(CASE WHEN delivery_status = 'dispatched' THEN 1 ELSE 0 END) AS dispatched,
          SUM(CASE WHEN delivery_status = 'delivered' THEN 1 ELSE 0 END) AS delivered
        FROM mess_restock_requests
        WHERE status = 'ordered'
      `);
      const [orders] = await pool.query(`
        SELECT rr.*, ru.full_name AS requested_by_name, hu.full_name AS approved_by_name
        FROM mess_restock_requests rr
        JOIN users ru ON rr.requested_by = ru.id
        LEFT JOIN users hu ON rr.handled_by = hu.id
        WHERE rr.status = 'ordered'
        ORDER BY FIELD(rr.delivery_status, 'awaiting_dispatch', 'dispatched', 'delivered'), rr.handled_at DESC
        LIMIT 10
      `);
      const [suppliedItems] = await pool.query(`
        SELECT item_name, category, unit, supplier_name, last_restocked_at
        FROM mess_inventory
        ORDER BY item_name ASC
        LIMIT 12
      `);
      return res.json({
        success: true,
        role,
        stats: {
          total_orders: orderStats.total_orders,
          awaiting_dispatch: Number(orderStats.awaiting_dispatch || 0),
          dispatched: Number(orderStats.dispatched || 0),
          delivered: Number(orderStats.delivered || 0)
        },
        orders,
        suppliedItems
      });
    }

    if (role === 'admin') {
      const [[hostelStats]] = await pool.query(
        'SELECT COUNT(*) AS total_hostels, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_hostels FROM hostels'
      );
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
