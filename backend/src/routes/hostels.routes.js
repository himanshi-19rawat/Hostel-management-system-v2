const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/hostels - List hostels with warden list & counts
router.get('/', authorize('super_admin', 'admin', 'warden', 'accountant', 'security'), async (req, res, next) => {
  try {
    let sql = `
      SELECT h.*, au.full_name AS admin_name,
             (SELECT COUNT(*) FROM rooms r WHERE r.hostel_id = h.id) AS room_count,
             (SELECT COUNT(*) FROM student_profiles sp WHERE sp.hostel_id = h.id) AS student_count
      FROM hostels h
      LEFT JOIN users au ON h.admin_user_id = au.id
    `;
    const params = [];
    if (req.user.role === 'warden') {
      sql += ` WHERE h.id IN (SELECT hostel_id FROM warden_hostels WHERE warden_user_id = ?)`;
      params.push(req.user.id);
    } else if (req.user.role === 'admin' && req.user.hostel_id) {
      sql += ' WHERE h.id = ?';
      params.push(req.user.hostel_id);
    }
    sql += ' ORDER BY h.category ASC, h.name ASC';
    const [hostels] = await pool.query(sql, params);

    const [links] = await pool.query(`
      SELECT wh.hostel_id, u.id AS warden_id, u.full_name, u.designation, u.email
      FROM warden_hostels wh
      JOIN users u ON wh.warden_user_id = u.id
      ORDER BY u.full_name ASC
    `);

    const byHostel = {};
    for (const l of links) {
      if (!byHostel[l.hostel_id]) byHostel[l.hostel_id] = [];
      byHostel[l.hostel_id].push(l);
    }

    const enriched = hostels.map((h) => ({ ...h, wardens: byHostel[h.id] || [] }));
    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/hostels/wardens - Helper list of active wardens for assignment
router.get('/wardens', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, full_name, email, designation FROM users WHERE role = 'warden' AND is_active = 1 ORDER BY full_name ASC"
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/hostels - Super Admin creates a Boys/Girls hostel
router.post('/', authorize('super_admin'), async (req, res, next) => {
  try {
    const { name, code, category, address, total_capacity, admin_user_id } = req.body;
    if (!name || !code || !['boys', 'girls'].includes(category)) {
      return res.status(400).json({ success: false, message: 'Hostel name, code, and category (boys/girls) are required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO hostels (name, code, category, address, total_capacity, admin_user_id) VALUES (?, ?, ?, ?, ?, ?)',
      [name.trim(), code.trim().toUpperCase(), category, address || null, Number(total_capacity) || 100, admin_user_id || null]
    );
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, 'hostel_created', 'hostel', result.insertId, `${name.trim()} (${category})`]
    );
    res.status(201).json({ success: true, message: 'Hostel created successfully.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/hostels/:id - Super Admin updates hostel details
router.put('/:id', authorize('super_admin'), async (req, res, next) => {
  try {
    const { name, category, address, total_capacity, admin_user_id } = req.body;
    if (category && !['boys', 'girls'].includes(category)) {
      return res.status(400).json({ success: false, message: 'Category must be boys or girls.' });
    }
    await pool.query(
      `UPDATE hostels SET
        name = COALESCE(?, name),
        category = COALESCE(?, category),
        address = COALESCE(?, address),
        total_capacity = COALESCE(?, total_capacity),
        admin_user_id = COALESCE(?, admin_user_id)
       WHERE id = ?`,
      [name || null, category || null, address || null, total_capacity ? Number(total_capacity) : null, admin_user_id || null, req.params.id]
    );
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, 'hostel_updated', 'hostel', req.params.id, `Updated hostel ${name || req.params.id}`]
    );
    res.json({ success: true, message: 'Hostel updated.' });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/hostels/:id/toggle - Activate / deactivate hostel
router.patch('/:id/toggle', authorize('super_admin'), async (req, res, next) => {
  try {
    const [[h]] = await pool.query('SELECT id, is_active, name FROM hostels WHERE id = ?', [req.params.id]);
    if (!h) return res.status(404).json({ success: false, message: 'Hostel not found.' });
    const nextState = h.is_active ? 0 : 1;
    await pool.query('UPDATE hostels SET is_active = ? WHERE id = ?', [nextState, h.id]);
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, nextState ? 'hostel_activated' : 'hostel_deactivated', 'hostel', h.id, h.name]
    );
    res.json({ success: true, message: `Hostel ${nextState ? 'activated' : 'deactivated'}.` });
  } catch (err) {
    next(err);
  }
});

// POST /api/hostels/:id/wardens - Assign a warden to a hostel (supports 1+ wardens per hostel)
router.post('/:id/wardens', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    const { warden_user_id } = req.body;
    if (!warden_user_id) {
      return res.status(400).json({ success: false, message: 'warden_user_id is required.' });
    }
    await pool.query(
      'INSERT IGNORE INTO warden_hostels (warden_user_id, hostel_id) VALUES (?, ?)',
      [warden_user_id, req.params.id]
    );
    res.status(201).json({ success: true, message: 'Warden assigned to hostel.' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/hostels/:id/wardens/:wardenId
router.delete('/:id/wardens/:wardenId', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    await pool.query(
      'DELETE FROM warden_hostels WHERE hostel_id = ? AND warden_user_id = ?',
      [req.params.id, req.params.wardenId]
    );
    res.json({ success: true, message: 'Warden removed from hostel.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
