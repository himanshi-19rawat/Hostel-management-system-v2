const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/tqm/feedback
router.get('/feedback', async (req, res, next) => {
  try {
    let sql = `
      SELECT tf.*, u.full_name AS user_name, u.role AS user_role
      FROM tqm_feedback tf
      JOIN users u ON tf.user_id = u.id
    `;
    const params = [];

    if (!['admin', 'warden'].includes(req.user.role)) {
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

// POST /api/tqm/feedback
router.post('/feedback', async (req, res, next) => {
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

// GET /api/tqm/analytics - Comprehensive TQM & Operational Reports (Admin & Warden)
router.get('/analytics', authorize('admin', 'warden'), async (req, res, next) => {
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
            : 100
        }
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
