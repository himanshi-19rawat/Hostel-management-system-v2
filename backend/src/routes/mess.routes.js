const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/mess/suppliers - Distinct existing suppliers
router.get('/suppliers', authorize('admin', 'warden'), async (req, res, next) => {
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
router.get('/', authorize('admin', 'warden'), async (req, res, next) => {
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

// POST /api/mess
router.post('/', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const { item_name, category, quantity, unit, reorder_level, unit_cost, supplier_name } = req.body;
    if (!item_name || quantity === undefined || !unit) {
      return res.status(400).json({ success: false, message: 'Item name, quantity, and unit are required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO mess_inventory (item_name, category, quantity, unit, reorder_level, unit_cost, supplier_name, last_restocked_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_DATE, ?)`,
      [item_name.trim(), category || 'Grains & Pulses', Number(quantity), unit.trim(), Number(reorder_level) || 10, Number(unit_cost) || 0, supplier_name || null, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Inventory item added.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/mess/:id - Update stock quantity or details
router.patch('/:id', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { quantity, reorder_level, unit_cost, supplier_name, restock } = req.body;

    await pool.query(
      `UPDATE mess_inventory SET
        quantity = COALESCE(?, quantity),
        reorder_level = COALESCE(?, reorder_level),
        unit_cost = COALESCE(?, unit_cost),
        supplier_name = COALESCE(?, supplier_name),
        last_restocked_at = CASE WHEN ? = 1 THEN CURRENT_DATE ELSE last_restocked_at END,
        updated_by = ?
      WHERE id = ?`,
      [quantity, reorder_level, unit_cost, supplier_name, restock ? 1 : 0, req.user.id, id]
    );
    res.json({ success: true, message: 'Mess inventory updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/mess/:id
router.delete('/:id', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM mess_inventory WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Inventory item deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
