const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/mess/menu - Weekly mess menu (accessible by all authenticated roles)
router.get('/menu', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT * FROM mess_menus
      ORDER BY FIELD(day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'),
               FIELD(meal_type, 'Breakfast','Lunch','Snacks','Dinner')
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// PUT /api/mess/menu - Add or update a meal in the weekly mess menu (Warden / Admin)
router.put('/menu', authorize('warden', 'admin', 'mess_manager'), async (req, res, next) => {
  try {
    const { day_of_week, meal_type, menu_items } = req.body;
    if (!day_of_week || !meal_type || !menu_items) {
      return res.status(400).json({ success: false, message: 'day_of_week, meal_type, and menu_items are required.' });
    }
    await pool.query(
      `INSERT INTO mess_menus (day_of_week, meal_type, menu_items, updated_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE menu_items = VALUES(menu_items), updated_by = VALUES(updated_by)`,
      [day_of_week, meal_type, menu_items.trim(), req.user.id]
    );
    res.json({ success: true, message: `${day_of_week} ${meal_type} menu updated.` });
  } catch (err) {
    next(err);
  }
});

// GET /api/mess/feedback - Warden/Admin see all, Student sees own
router.get('/feedback', authorize('super_admin', 'admin', 'warden', 'mess_manager', 'student'), async (req, res, next) => {
  try {
    let sql = `
      SELECT mf.*, sp.roll_number, u.full_name AS student_name
      FROM mess_feedback mf
      JOIN student_profiles sp ON mf.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
    `;
    const params = [];
    if (req.user.role === 'student') {
      sql += ' WHERE mf.student_id = ?';
      params.push(req.user.student_id);
    }
    sql += ' ORDER BY mf.created_at DESC LIMIT 60';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/mess/feedback - Student submits food feedback
router.post('/feedback', authorize('student'), async (req, res, next) => {
  try {
    const { meal_type, rating, comments, meal_date } = req.body;
    const numRating = Number(rating);
    if (!numRating || numRating < 1 || numRating > 5) {
      return res.status(400).json({ success: false, message: 'Rating between 1 and 5 is required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO mess_feedback (student_id, meal_date, meal_type, rating, comments) VALUES (?, ?, ?, ?, ?)',
      [req.user.student_id, meal_date || new Date().toISOString().split('T')[0], meal_type || 'Lunch', numRating, comments || null]
    );
    res.status(201).json({ success: true, message: 'Food feedback submitted! Thank you.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// GET /api/mess/suppliers - Distinct existing suppliers
router.get('/suppliers', authorize('super_admin', 'admin', 'warden', 'mess_manager'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      "SELECT DISTINCT supplier_name FROM mess_inventory WHERE supplier_name IS NOT NULL AND TRIM(supplier_name) != '' ORDER BY supplier_name ASC"
    );
    res.json({ success: true, data: rows.map((r) => r.supplier_name) });
  } catch (err) {
    next(err);
  }
});

// GET /api/mess
router.get('/', authorize('super_admin', 'admin', 'warden', 'mess_manager'), async (req, res, next) => {
  try {
    const { category, search, low_stock } = req.query;
    let sql = 'SELECT * FROM mess_inventory WHERE 1=1';
    const params = [];

    if (category && category !== 'all') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (low_stock === 'true') {
      sql += ' AND quantity <= reorder_level';
    }
    if (search) {
      sql += ' AND (item_name LIKE ? OR supplier_name LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q);
    }
    sql += ' ORDER BY (quantity <= reorder_level) DESC, item_name ASC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/mess/restock-requests - Mess Manager/Warden/Admin see all; Vendor sees approved/ordered supply orders
router.get('/restock-requests', authorize('super_admin', 'admin', 'warden', 'mess_manager', 'vendor'), async (req, res, next) => {
  try {
    let sql = `
      SELECT rr.*, ru.full_name AS requested_by_name, hu.full_name AS handled_by_name
      FROM mess_restock_requests rr
      JOIN users ru ON rr.requested_by = ru.id
      LEFT JOIN users hu ON rr.handled_by = hu.id
    `;
    if (req.user.role === 'vendor') {
      sql += " WHERE rr.status = 'ordered'";
    }
    sql += " ORDER BY FIELD(rr.status, 'pending', 'ordered', 'rejected'), rr.created_at DESC";
    const [rows] = await pool.query(sql);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/mess/restock-requests - Mess Manager requests restock from Warden
router.post('/restock-requests', authorize('mess_manager'), async (req, res, next) => {
  try {
    const { item_id, item_name, requested_units, unit, supplier_name, notes } = req.body;
    if (!item_name || !requested_units || !unit) {
      return res.status(400).json({ success: false, message: 'Item name, requested units, and unit are required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO mess_restock_requests (item_id, item_name, requested_units, unit, supplier_name, notes, status, requested_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [item_id || null, item_name.trim(), String(requested_units).trim(), unit.trim(), supplier_name || null, notes || null, req.user.id]
    );
    await pool.query(
      'INSERT INTO notifications (role_target, title, message, type) VALUES (?, ?, ?, ?)',
      ['warden', 'New Mess Restock Request', `${req.user.full_name} requested ${requested_units} ${unit} of ${item_name.trim()}.`, 'warning']
    );
    res.status(201).json({ success: true, message: 'Restock request sent to Warden.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/mess/restock-requests/:id - Warden places supplier order or rejects request
router.patch('/restock-requests/:id', authorize('warden'), async (req, res, next) => {
  try {
    const { status, supplier_name, notes } = req.body;
    if (!['ordered', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be 'ordered' or 'rejected'." });
    }
    const [[rr]] = await pool.query('SELECT * FROM mess_restock_requests WHERE id = ?', [req.params.id]);
    if (!rr) return res.status(404).json({ success: false, message: 'Restock request not found.' });

    await pool.query(
      `UPDATE mess_restock_requests SET
        status = ?,
        supplier_name = COALESCE(?, supplier_name),
        notes = COALESCE(?, notes),
        handled_by = ?,
        handled_at = NOW()
       WHERE id = ?`,
      [status, supplier_name || null, notes || null, req.user.id, rr.id]
    );

    if (status === 'ordered' && rr.item_id) {
      await pool.query(
        'UPDATE mess_inventory SET last_restocked_at = CURRENT_DATE, supplier_name = COALESCE(?, supplier_name), updated_by = ? WHERE id = ?',
        [supplier_name || null, req.user.id, rr.item_id]
      );
    }

    await pool.query(
      'INSERT INTO notifications (user_id, role_target, title, message, type) VALUES (?, ?, ?, ?, ?)',
      [rr.requested_by, 'mess_manager', `Restock Request ${status === 'ordered' ? 'Ordered' : 'Rejected'}`, `Warden marked ${rr.item_name} (${rr.requested_units} ${rr.unit}) as ${status}.`, status === 'ordered' ? 'success' : 'info']
    );

    res.json({ success: true, message: `Restock request marked ${status}.` });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/mess/restock-requests/:id/delivery - Vendor updates dispatch/delivery status on ordered items
router.patch('/restock-requests/:id/delivery', authorize('vendor'), async (req, res, next) => {
  try {
    const { delivery_status, delivery_notes } = req.body;
    if (!['awaiting_dispatch', 'dispatched', 'delivered'].includes(delivery_status)) {
      return res.status(400).json({ success: false, message: 'Invalid delivery_status.' });
    }
    const [[rr]] = await pool.query("SELECT * FROM mess_restock_requests WHERE id = ? AND status = 'ordered'", [req.params.id]);
    if (!rr) {
      return res.status(404).json({ success: false, message: 'Ordered supply request not found.' });
    }
    await pool.query(
      'UPDATE mess_restock_requests SET delivery_status = ?, delivery_notes = COALESCE(?, delivery_notes), vendor_user_id = ? WHERE id = ?',
      [delivery_status, delivery_notes || null, req.user.id, rr.id]
    );
    await pool.query(
      'INSERT INTO notifications (role_target, title, message, type) VALUES (?, ?, ?, ?)',
      ['warden', 'Vendor Delivery Update', `${req.user.full_name} marked ${rr.item_name} (${rr.requested_units} ${rr.unit}) as ${delivery_status.replace('_', ' ')}.`, delivery_status === 'delivered' ? 'success' : 'info']
    );
    res.json({ success: true, message: `Delivery status updated to ${delivery_status.replace('_', ' ')}.` });
  } catch (err) {
    next(err);
  }
});

// POST /api/mess - Warden directly adds inventory item
router.post('/', authorize('warden'), async (req, res, next) => {
  try {
    const { item_name, category, quantity, unit, reorder_level, unit_cost, supplier_name } = req.body;
    if (!item_name || !unit) {
      return res.status(400).json({ success: false, message: 'Item name and unit are required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO mess_inventory (item_name, category, quantity, unit, reorder_level, unit_cost, supplier_name, last_restocked_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_DATE, ?)`,
      [item_name.trim(), category || 'Grains & Pulses', Number(quantity) || 0, unit.trim(), Number(reorder_level) || 0, Number(unit_cost) || 0, supplier_name || null, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Inventory item added.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/mess/:id - Warden directly updates unit/stock or places order
router.patch('/:id', authorize('warden'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { quantity, unit, reorder_level, unit_cost, supplier_name, restock } = req.body;

    await pool.query(
      `UPDATE mess_inventory SET
        quantity = COALESCE(?, quantity),
        unit = COALESCE(?, unit),
        reorder_level = COALESCE(?, reorder_level),
        unit_cost = COALESCE(?, unit_cost),
        supplier_name = COALESCE(?, supplier_name),
        last_restocked_at = CASE WHEN ? = 1 THEN CURRENT_DATE ELSE last_restocked_at END,
        updated_by = ?
      WHERE id = ?`,
      [quantity ?? null, unit || null, reorder_level ?? null, unit_cost ?? null, supplier_name || null, restock ? 1 : 0, req.user.id, id]
    );
    res.json({ success: true, message: 'Mess inventory updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/mess/:id - Warden only
router.delete('/:id', authorize('warden'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM mess_inventory WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Inventory item deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
