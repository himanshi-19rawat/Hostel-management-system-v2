const express = require('express');
const crypto = require('crypto');
const QRCode = require('qrcode');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

async function buildIdCard(studentId) {
  const [[st]] = await pool.query(`
    SELECT sp.id, sp.roll_number, sp.department, sp.year_of_study, sp.gender, sp.blood_group,
           sp.emergency_contact, sp.admission_date, sp.qr_token,
           u.full_name, u.email, u.phone,
           r.room_number, r.block_name, ra.bed_number
    FROM student_profiles sp
    JOIN users u ON sp.user_id = u.id
    LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
    LEFT JOIN rooms r ON ra.room_id = r.id
    WHERE sp.id = ?
  `, [studentId]);
  if (!st) return null;

  let qrToken = st.qr_token;
  if (!qrToken) {
    qrToken = `HMS-QR-${st.roll_number}-${crypto.createHash('sha256').update(`${st.id}:${st.roll_number}:tqm`).digest('hex').slice(0, 8).toUpperCase()}`;
    await pool.query('UPDATE student_profiles SET qr_token = ? WHERE id = ?', [qrToken, st.id]);
    st.qr_token = qrToken;
  }

  const qrDataUrl = await QRCode.toDataURL(qrToken, { width: 220, margin: 1 });
  const [[hostelName]] = await pool.query("SELECT setting_value FROM hostel_settings WHERE setting_key = 'hostel_name'");
  const [[helpline]] = await pool.query("SELECT setting_value FROM hostel_settings WHERE setting_key = 'emergency_helpline'");

  return {
    ...st,
    hostel_name: hostelName?.setting_value || 'TQM Q03 Scholars Residency',
    emergency_helpline: helpline?.setting_value || '9876500112',
    qr_data_url: qrDataUrl
  };
}

// GET /api/idcard/my - Student's own ID card
router.get('/my', authorize('student'), async (req, res, next) => {
  try {
    const card = await buildIdCard(req.user.student_id);
    if (!card) return res.status(404).json({ success: false, message: 'Student profile not found.' });
    res.json({ success: true, data: card });
  } catch (err) {
    next(err);
  }
});

// GET /api/idcard/students - List students for Admin/Warden ID card generator
router.get('/students', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT sp.id, sp.roll_number, sp.department, u.full_name, r.room_number
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      ORDER BY sp.roll_number ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/idcard/:studentId - Admin/Warden generates ID card for any student
router.get('/:studentId', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const card = await buildIdCard(req.params.studentId);
    if (!card) return res.status(404).json({ success: false, message: 'Student not found.' });
    res.json({ success: true, data: card });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
