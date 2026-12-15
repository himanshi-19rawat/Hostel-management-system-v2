const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/search?q=...&scope=all|students|rooms|visitors|complaints|inventory
// Strictly enforces role-based field visibility: Security Staff NEVER receive fees, emails, phones, or addresses.
router.get('/', authorize('super_admin', 'admin', 'warden', 'security'), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const like = `%${q}%`;
    const isSecurity = req.user.role === 'security';

    const results = { students: [], rooms: [], visitors: [], complaints: [], inventory: [] };

    if (isSecurity) {
      const [students] = await pool.query(`
        SELECT sp.id, sp.roll_number, sp.department, sp.presence_status, u.full_name, r.room_number, r.block_name
        FROM student_profiles sp
        JOIN users u ON sp.user_id = u.id
        LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
        LEFT JOIN rooms r ON ra.room_id = r.id
        WHERE u.is_active = 1 AND (? = '' OR u.full_name LIKE ? OR sp.roll_number LIKE ? OR r.room_number LIKE ? OR sp.presence_status LIKE ?)
        ORDER BY sp.roll_number ASC LIMIT 30
      `, [q, like, like, like, like]);
      results.students = students;

      const [visitors] = await pool.query(`
        SELECT v.id, v.visitor_name, v.relationship, v.status, v.check_in_time, v.check_out_time, u.full_name AS student_name, sp.roll_number
        FROM visitors v
        JOIN student_profiles sp ON v.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        WHERE ? = '' OR v.visitor_name LIKE ? OR u.full_name LIKE ? OR sp.roll_number LIKE ?
        ORDER BY v.check_in_time DESC LIMIT 20
      `, [q, like, like, like]);
      results.visitors = visitors;

      return res.json({ success: true, data: results });
    }

    const [students] = await pool.query(`
      SELECT sp.id, sp.roll_number, sp.department, sp.year_of_study, sp.presence_status, u.full_name, u.email, u.phone, r.room_number
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      WHERE ? = '' OR u.full_name LIKE ? OR sp.roll_number LIKE ? OR sp.department LIKE ? OR u.email LIKE ? OR r.room_number LIKE ?
      ORDER BY sp.roll_number ASC LIMIT 30
    `, [q, like, like, like, like, like]);
    results.students = students;

    const [rooms] = await pool.query(
      'SELECT id, room_number, block_name, room_type, capacity, status FROM rooms WHERE ? = "" OR room_number LIKE ? OR block_name LIKE ? OR status LIKE ? LIMIT 20',
      [q, like, like, like]
    );
    results.rooms = rooms;

    const [visitors] = await pool.query(`
      SELECT v.id, v.visitor_name, v.visitor_phone, v.status, v.check_in_time, u.full_name AS student_name
      FROM visitors v
      JOIN student_profiles sp ON v.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
      WHERE ? = '' OR v.visitor_name LIKE ? OR v.visitor_phone LIKE ? OR u.full_name LIKE ?
      ORDER BY v.check_in_time DESC LIMIT 20
    `, [q, like, like, like]);
    results.visitors = visitors;

    const [complaints] = await pool.query(
      'SELECT id, request_kind, category, title, priority, status FROM complaints WHERE ? = "" OR title LIKE ? OR category LIKE ? OR description LIKE ? LIMIT 20',
      [q, like, like, like]
    );
    results.complaints = complaints;

    const [inventory] = await pool.query(
      'SELECT id, item_name, category, quantity, unit, location FROM hostel_inventory WHERE ? = "" OR item_name LIKE ? OR category LIKE ? OR location LIKE ? LIMIT 20',
      [q, like, like, like]
    );
    results.inventory = inventory;

    res.json({ success: true, data: results });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
