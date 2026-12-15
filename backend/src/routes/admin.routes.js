const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

const isTenDigits = (val) => /^\d{10}$/.test(String(val || '').trim());
const isTimeHHMM = (val) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(val || '').trim());

// All routes in admin.routes.js require authentication; most require 'admin'
router.use(authenticate);

// GET /api/admin/users
router.get('/users', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    const { role, search } = req.query;
    let sql = 'SELECT id, full_name, email, role, designation, phone, is_active, last_login, created_at FROM users WHERE 1=1';
    const params = [];

    if (role && role !== 'all') {
      sql += ' AND role = ?';
      params.push(role);
    }
    if (search) {
      sql += ' AND (full_name LIKE ? OR email LIKE ? OR phone LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q);
    }
    sql += ' ORDER BY created_at DESC';

    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/users
router.post('/users', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    const { full_name, email, password, role, designation, phone } = req.body;
    if (!full_name || !email || !password || !role) {
      return res.status(400).json({ success: false, message: 'full_name, email, password, and role are required.' });
    }
    const validRoles = ['super_admin', 'admin', 'warden', 'student', 'parent', 'security', 'accountant', 'mess_manager', 'maintenance_staff'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role specified.' });
    }
    if (role === 'super_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ success: false, message: 'Only Website Admin (Super Admin) can create Super Admin accounts.' });
    }
    if (role === 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ success: false, message: 'Only Website Admin (Super Admin) can create Hostel Admin accounts.' });
    }
    if (!isTenDigits(phone)) {
      return res.status(400).json({ success: false, message: 'Phone number must be exactly 10 digits.' });
    }

    const finalDesignation = role === 'warden'
      ? (['Normal Warden', 'Assistant Warden', 'Head Warden'].includes(designation) ? designation : 'Normal Warden')
      : (designation || null);

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (full_name, email, password_hash, role, designation, phone) VALUES (?, ?, ?, ?, ?, ?)',
      [full_name.trim(), email.trim().toLowerCase(), hash, role, finalDesignation, String(phone).trim()]
    );

    res.status(201).json({
      success: true,
      message: 'User account created successfully.',
      data: { id: result.insertId, full_name, email, role, designation: finalDesignation, phone, is_active: 1 }
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/users/:id/designation - Update Warden designation
router.patch('/users/:id/designation', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { designation } = req.body;
    if (!['Normal Warden', 'Assistant Warden', 'Head Warden'].includes(designation)) {
      return res.status(400).json({ success: false, message: "Designation must be 'Normal Warden', 'Assistant Warden', or 'Head Warden'." });
    }
    const [[user]] = await pool.query("SELECT id, role FROM users WHERE id = ? AND role = 'warden'", [id]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Warden user not found.' });
    }
    await pool.query('UPDATE users SET designation = ? WHERE id = ?', [designation, id]);
    res.json({ success: true, message: `Warden designation updated to ${designation}.` });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/users/:id/toggle
router.patch('/users/:id/toggle', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (Number(id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own account.' });
    }
    const [[target]] = await pool.query('SELECT id, role FROM users WHERE id = ?', [id]);
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (target.role === 'super_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ success: false, message: 'Only Website Admin can modify Super Admin accounts.' });
    }
    await pool.query('UPDATE users SET is_active = NOT is_active WHERE id = ?', [id]);
    const [[updated]] = await pool.query('SELECT id, full_name, is_active FROM users WHERE id = ?', [id]);
    res.json({
      success: true,
      message: `User ${updated.is_active ? 'activated' : 'deactivated'} successfully.`,
      data: updated
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/students (also accessible by warden for attendance/fees)
router.get('/students', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const { search, presence } = req.query;
    let sql = `
      SELECT sp.*, u.full_name, u.email, u.phone, u.is_active,
             r.room_number, r.block_name, ra.bed_number
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
      LEFT JOIN rooms r ON ra.room_id = r.id
      WHERE 1=1
    `;
    const params = [];

    if (presence && presence !== 'all') {
      sql += ' AND sp.presence_status = ?';
      params.push(presence);
    }
    if (search) {
      sql += ' AND (u.full_name LIKE ? OR sp.roll_number LIKE ? OR sp.department LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q);
    }
    sql += ' ORDER BY sp.roll_number ASC';

    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/students (creates user + student_profile in transaction)
router.post('/students', authorize('admin', 'warden'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const {
      full_name, email, password, phone,
      roll_number, department, year_of_study, gender, blood_group, emergency_contact, home_address
    } = req.body;

    if (!full_name || !email || !roll_number || !department) {
      return res.status(400).json({ success: false, message: 'Name, email, roll number, and department are required.' });
    }
    if (!isTenDigits(phone)) {
      return res.status(400).json({ success: false, message: 'Student phone number must be exactly 10 digits.' });
    }
    if (!isTenDigits(emergency_contact)) {
      return res.status(400).json({ success: false, message: 'Emergency contact number must be exactly 10 digits.' });
    }

    await conn.beginTransaction();
    const hash = await bcrypt.hash(password || 'Password@123', 10);
    const [uRes] = await conn.query(
      'INSERT INTO users (full_name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)',
      [full_name.trim(), email.trim().toLowerCase(), hash, 'student', String(phone).trim()]
    );

    const [sRes] = await conn.query(
      `INSERT INTO student_profiles (user_id, roll_number, department, year_of_study, gender, blood_group, emergency_contact, home_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [uRes.insertId, roll_number.trim().toUpperCase(), department.trim(), Number(year_of_study) || 1, gender || 'Male', blood_group || null, String(emergency_contact).trim(), home_address || null]
    );

    await conn.commit();
    res.status(201).json({
      success: true,
      message: 'Student account and profile created successfully.',
      data: { id: sRes.insertId, user_id: uRes.insertId, full_name, email, roll_number }
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// PUT /api/admin/students/:id
router.put('/students/:id', authorize('admin', 'warden'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { full_name, phone, department, year_of_study, gender, blood_group, emergency_contact, home_address } = req.body;

    if (phone !== undefined && !isTenDigits(phone)) {
      return res.status(400).json({ success: false, message: 'Student phone number must be exactly 10 digits.' });
    }
    if (emergency_contact !== undefined && !isTenDigits(emergency_contact)) {
      return res.status(400).json({ success: false, message: 'Emergency contact number must be exactly 10 digits.' });
    }

    const [[student]] = await conn.query('SELECT user_id FROM student_profiles WHERE id = ?', [id]);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    await conn.beginTransaction();
    if (full_name || phone !== undefined) {
      await conn.query('UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?', [full_name, phone, student.user_id]);
    }
    await conn.query(
      `UPDATE student_profiles SET
        department = COALESCE(?, department),
        year_of_study = COALESCE(?, year_of_study),
        gender = COALESCE(?, gender),
        blood_group = COALESCE(?, blood_group),
        emergency_contact = COALESCE(?, emergency_contact),
        home_address = COALESCE(?, home_address)
      WHERE id = ?`,
      [department, year_of_study, gender, blood_group, emergency_contact, home_address, id]
    );
    await conn.commit();
    res.json({ success: true, message: 'Student profile updated successfully.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// PATCH /api/admin/students/:id/toggle - Deactivate or reactivate student account while preserving historical records
router.patch('/students/:id/toggle', authorize('admin', 'warden'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const [[student]] = await pool.query('SELECT user_id FROM student_profiles WHERE id = ?', [id]);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }
    await pool.query('UPDATE users SET is_active = NOT is_active WHERE id = ?', [student.user_id]);
    const [[updated]] = await pool.query('SELECT id, full_name, is_active FROM users WHERE id = ?', [student.user_id]);
    res.json({
      success: true,
      message: `Student account ${updated.is_active ? 'reactivated' : 'deactivated'} (historical records preserved).`,
      data: updated
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/parent-links
router.get('/parent-links', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const [links] = await pool.query(`
      SELECT psl.id, psl.relationship, psl.is_primary, psl.created_at,
             pu.id AS parent_user_id, pu.full_name AS parent_name, pu.email AS parent_email, pu.phone AS parent_phone,
             sp.id AS student_id, sp.roll_number, su.full_name AS student_name, sp.department
      FROM parent_student_links psl
      JOIN users pu ON psl.parent_user_id = pu.id
      JOIN student_profiles sp ON psl.student_id = sp.id
      JOIN users su ON sp.user_id = su.id
      ORDER BY psl.created_at DESC
    `);
    const [parents] = await pool.query("SELECT id, full_name, email, phone FROM users WHERE role = 'parent' AND is_active = 1 ORDER BY full_name");
    res.json({ success: true, data: links, parents });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/parent-links
router.post('/parent-links', authorize('admin', 'warden'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { parent_user_id, student_id, relationship, parent_phone } = req.body;
    if (!parent_user_id || !student_id) {
      return res.status(400).json({ success: false, message: 'Parent and student are required.' });
    }
    if (!isTenDigits(parent_phone)) {
      return res.status(400).json({ success: false, message: 'Parent contact number must be exactly 10 digits.' });
    }
    const [pCheck] = await conn.query("SELECT id FROM users WHERE id = ? AND role = 'parent'", [parent_user_id]);
    if (!pCheck.length) {
      return res.status(400).json({ success: false, message: 'Selected user is not a parent account.' });
    }
    await conn.beginTransaction();
    await conn.query('UPDATE users SET phone = ? WHERE id = ?', [String(parent_phone).trim(), parent_user_id]);
    const [result] = await conn.query(
      'INSERT INTO parent_student_links (parent_user_id, student_id, relationship) VALUES (?, ?, ?)',
      [parent_user_id, student_id, relationship || 'Guardian']
    );
    await conn.commit();
    res.status(201).json({ success: true, message: 'Parent linked to student successfully.', data: { id: result.insertId } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// DELETE /api/admin/parent-links/:id
router.delete('/parent-links/:id', authorize('admin', 'warden'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM parent_student_links WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Parent-student link removed.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/settings (publicly readable by authenticated users for curfew/mess times, editable only by admin)
router.get('/settings', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT setting_key, setting_value, description, updated_at FROM hostel_settings ORDER BY id ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/settings
router.put('/settings', authorize('super_admin', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { settings } = req.body; // Array of { setting_key, setting_value }
    if (!Array.isArray(settings) || settings.length === 0) {
      return res.status(400).json({ success: false, message: 'Settings array is required.' });
    }
    for (const item of settings) {
      if (item.setting_key === 'emergency_helpline' && !isTenDigits(item.setting_value)) {
        return res.status(400).json({ success: false, message: 'Emergency helpline must be exactly 10 digits.' });
      }
      if (item.setting_key === 'mess_breakfast_time' && !isTimeHHMM(item.setting_value)) {
        return res.status(400).json({ success: false, message: 'Mess breakfast time must be a valid 24-hour time (HH:MM).' });
      }
    }
    await conn.beginTransaction();
    for (const item of settings) {
      await conn.query(
        'UPDATE hostel_settings SET setting_value = ?, updated_by = ? WHERE setting_key = ?',
        [String(item.setting_value), req.user.id, item.setting_key]
      );
    }
    await conn.commit();
    res.json({ success: true, message: 'Hostel settings updated successfully.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
