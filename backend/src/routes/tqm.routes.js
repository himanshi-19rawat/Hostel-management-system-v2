const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/tqm/feedback - Admin/Warden see all; Student/Parent see ONLY their own feedback; Security blocked
router.get('/feedback', authorize('super_admin', 'admin', 'warden', 'student', 'parent'), async (req, res, next) => {
  try {
    let sql = `
      SELECT tf.*, u.full_name AS user_name, u.role AS user_role
      FROM tqm_feedback tf
      JOIN users u ON tf.user_id = u.id
    `;
    const params = [];

    if (!['super_admin', 'admin', 'warden'].includes(req.user.role)) {
      sql += ' WHERE tf.user_id = ?';
      params.push(req.user.id);
    }
    sql += ' ORDER BY tf.created_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/tqm/feedback - Student, Parent, Warden, Admin can submit quality feedback
router.post('/feedback', authorize('admin', 'warden', 'student', 'parent'), async (req, res, next) => {
  try {
    const { service_area, rating, comments, improvement_suggestion } = req.body;
    const numRating = Number(rating);
    if (!service_area || !numRating || numRating < 1 || numRating > 5) {
      return res.status(400).json({ success: false, message: 'Service area and rating (1-5) are required.' });
    }

    const [result] = await pool.query(
      'INSERT INTO tqm_feedback (user_id, service_area, rating, comments, improvement_suggestion) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, service_area, numRating, comments || null, improvement_suggestion || null]
    );
    res.status(201).json({ success: true, message: 'Thank you! Your TQM quality feedback has been recorded.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// GET /api/tqm/analytics - Admin & Warden only
router.get('/analytics', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const [areaRatings] = await pool.query(`
      SELECT service_area, ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS responses
      FROM tqm_feedback
      GROUP BY service_area
      ORDER BY avg_rating DESC
    `);

    const [complaintStats] = await pool.query(`
      SELECT status, COUNT(*) AS count FROM complaints GROUP BY status
    `);

    const [complaintCategories] = await pool.query(`
      SELECT category, COUNT(*) AS count FROM complaints GROUP BY category ORDER BY count DESC
    `);

    const [attendanceTrend] = await pool.query(`
      SELECT attendance_date,
             SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS present_count,
             SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
             SUM(CASE WHEN status = 'on_leave' THEN 1 ELSE 0 END) AS leave_count
      FROM student_attendance
      GROUP BY attendance_date
      ORDER BY attendance_date ASC
      LIMIT 14
    `);

    const [[feeSummary]] = await pool.query(`
      SELECT
        COALESCE(SUM(amount_due), 0) AS total_billed,
        COALESCE(SUM(amount_paid), 0) AS total_collected
      FROM fee_records
    `);

    const [[overallTqm]] = await pool.query(`
      SELECT COALESCE(ROUND(AVG(rating), 2), 0) AS overall_score, COUNT(*) AS total_reviews
      FROM tqm_feedback
    `);

    res.json({
      success: true,
      data: {
        overallScore: Number(overallTqm.overall_score),
        totalReviews: overallTqm.total_reviews,
        areaRatings,
        complaintStats,
        complaintCategories,
        attendanceTrend,
        feeSummary: {
          total_billed: Number(feeSummary.total_billed),
          total_collected: Number(feeSummary.total_collected),
          collection_rate: feeSummary.total_billed > 0
            ? Math.round((feeSummary.total_collected / feeSummary.total_billed) * 100)
            : null
        }
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/tqm/pareto?from=YYYY-MM-DD&to=YYYY-MM-DD - 80/20 Pareto Analysis on real complaints (Admin & Warden)
router.get('/pareto', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    let sql = 'SELECT category, COUNT(*) AS count FROM complaints WHERE 1=1';
    const params = [];
    if (from) {
      sql += ' AND DATE(created_at) >= ?';
      params.push(from);
    }
    if (to) {
      sql += ' AND DATE(created_at) <= ?';
      params.push(to);
    }
    sql += ' GROUP BY category ORDER BY count DESC, category ASC';

    const [rows] = await pool.query(sql, params);
    const total = rows.reduce((sum, r) => sum + Number(r.count), 0);

    let running = 0;
    let crossed80 = false;
    const data = rows.map((r) => {
      const cnt = Number(r.count);
      const pct = total > 0 ? Number(((cnt / total) * 100).toFixed(1)) : 0;
      running += cnt;
      const cumPct = total > 0 ? Number(((running / total) * 100).toFixed(1)) : 0;
      const vitalFew = !crossed80;
      if (cumPct >= 80) crossed80 = true;
      return {
        category: r.category,
        count: cnt,
        percentage: pct,
        cumulative_percentage: cumPct,
        vital_few: vitalFew
      };
    });

    res.json({
      success: true,
      total_complaints: total,
      vital_few_count: data.filter((d) => d.vital_few).length,
      data
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/tqm/pdca - List all PDCA improvement cycles (Admin & Warden)
router.get('/pdca', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const { phase } = req.query;
    let sql = `
      SELECT p.*, cu.full_name AS created_by_name, uu.full_name AS updated_by_name
      FROM pdca_improvements p
      LEFT JOIN users cu ON p.created_by = cu.id
      LEFT JOIN users uu ON p.updated_by = uu.id
      WHERE 1=1
    `;
    const params = [];
    if (phase && phase !== 'all') {
      sql += ' AND p.phase = ?';
      params.push(phase);
    }
    sql += ' ORDER BY FIELD(p.phase, "plan", "do", "check", "act", "standardized"), p.updated_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/tqm/pdca - Create new PDCA improvement cycle (PLAN phase)
router.post('/pdca', authorize('admin', 'warden'), async (req, res, next) => {
  try {
    const { title, category, problem_statement, objective, target_value, responsible_person, deadline, before_measurement, measurement_unit } = req.body;
    if (!title || !problem_statement || !objective || !target_value || !responsible_person || !deadline) {
      return res.status(400).json({
        success: false,
        message: 'Title, problem statement, objective, target, responsible person, and deadline are required.'
      });
    }

    const beforeVal = before_measurement !== undefined && before_measurement !== '' ? Number(before_measurement) : null;
    const [result] = await pool.query(
      `INSERT INTO pdca_improvements
        (title, category, phase, problem_statement, objective, target_value, responsible_person, deadline, before_measurement, measurement_unit, created_by, updated_by)
       VALUES (?, ?, 'plan', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title.trim(), category || 'General', problem_statement.trim(), objective.trim(), target_value.trim(), responsible_person.trim(), deadline, beforeVal, measurement_unit || null, req.user.id, req.user.id]
    );

    res.status(201).json({ success: true, message: 'PDCA improvement cycle created (Plan phase).', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/tqm/pdca/:id - Update PDCA cycle across Plan / Do / Check / Act / Standardized
router.put('/pdca/:id', authorize('admin', 'warden'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM pdca_improvements WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'PDCA record not found.' });

    const {
      phase, actions_taken, implementation_date, progress_pct,
      before_measurement, after_measurement, measurement_unit, target_met, check_notes,
      corrective_actions, is_standardized
    } = req.body;

    const validPhases = ['plan', 'do', 'check', 'act', 'standardized'];
    const nextPhase = phase && validPhases.includes(phase) ? phase : existing.phase;

    const beforeVal = before_measurement !== undefined && before_measurement !== '' ? Number(before_measurement) : existing.before_measurement;
    const afterVal = after_measurement !== undefined && after_measurement !== '' ? Number(after_measurement) : existing.after_measurement;

    let improvementPct = existing.improvement_pct;
    if (beforeVal !== null && afterVal !== null && Number(beforeVal) !== 0) {
      improvementPct = Number((((Number(beforeVal) - Number(afterVal)) / Math.abs(Number(beforeVal))) * 100).toFixed(2));
    }

    const standardizedFlag = is_standardized !== undefined ? (is_standardized ? 1 : 0) : (nextPhase === 'standardized' ? 1 : existing.is_standardized);
    const finalPhase = standardizedFlag ? 'standardized' : nextPhase;
    const progress = progress_pct !== undefined ? Math.max(0, Math.min(100, Number(progress_pct))) : existing.progress_pct;

    await pool.query(
      `UPDATE pdca_improvements SET
        phase = ?,
        actions_taken = COALESCE(?, actions_taken),
        implementation_date = COALESCE(?, implementation_date),
        progress_pct = ?,
        before_measurement = ?,
        after_measurement = ?,
        measurement_unit = COALESCE(?, measurement_unit),
        improvement_pct = ?,
        target_met = COALESCE(?, target_met),
        check_notes = COALESCE(?, check_notes),
        corrective_actions = COALESCE(?, corrective_actions),
        is_standardized = ?,
        standardized_at = CASE WHEN ? = 1 AND standardized_at IS NULL THEN NOW() ELSE standardized_at END,
        updated_by = ?
      WHERE id = ?`,
      [
        finalPhase, actions_taken ?? null, implementation_date || null, progress,
        beforeVal, afterVal, measurement_unit ?? null, improvementPct,
        target_met !== undefined && target_met !== null ? (target_met ? 1 : 0) : null,
        check_notes ?? null, corrective_actions ?? null,
        standardizedFlag, standardizedFlag, req.user.id, id
      ]
    );

    res.json({ success: true, message: `PDCA record updated (${finalPhase.toUpperCase()} phase).` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
