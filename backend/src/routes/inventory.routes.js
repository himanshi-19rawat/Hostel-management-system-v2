const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/inventory - List hostel inventory items & recent transactions
router.get('/', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const { category, search, low_stock } = req.query;
    let sql = 'SELECT * FROM hostel_inventory WHERE 1=1';
    const params = [];

    if (category && category !== 'all') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (low_stock === 'true') {
      sql += ' AND quantity <= reorder_level';
    }
    if (search) {
      sql += ' AND (item_name LIKE ? OR supplier_name LIKE ? OR location LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q);
    }
    sql += ' ORDER BY (quantity <= reorder_level) DESC, item_name ASC';

    const [items] = await pool.query(sql, params);
    const [transactions] = await pool.query(`
      SELECT it.*, u.full_name AS recorded_by_name
      FROM inventory_transactions it
      LEFT JOIN users u ON it.recorded_by = u.id
      WHERE it.inventory_scope = 'hostel'
      ORDER BY it.created_at DESC
      LIMIT 40
    `);

    res.json({ success: true, data: items, transactions });
  } catch (err) {
    next(err);
  }
});

// POST /api/inventory - Add new hostel inventory item (Admin)
router.post('/', authorize('super_admin', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { item_name, category, quantity, unit, reorder_level, unit_cost, location, supplier_name } = req.body;
    if (!item_name || quantity === undefined || !unit) {
      return res.status(400).json({ success: false, message: 'Item name, quantity, and unit are required.' });
    }
    const qty = Number(quantity);
    if (isNaN(qty) || qty < 0) {
      return res.status(400).json({ success: false, message: 'Quantity must be a non-negative number.' });
    }

    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO hostel_inventory (item_name, category, quantity, unit, reorder_level, unit_cost, location, supplier_name, last_restocked_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_DATE, ?)`,
      [item_name.trim(), category || 'General', qty, unit.trim(), Number(reorder_level) || 5, Number(unit_cost) || 0, location || 'Main Store Room', supplier_name || null, req.user.id]
    );
    if (qty > 0) {
      await conn.query(
        "INSERT INTO inventory_transactions (inventory_scope, item_id, item_name, transaction_type, quantity, notes, recorded_by) VALUES ('hostel', ?, ?, 'addition', ?, 'Initial stock entry', ?)",
        [result.insertId, item_name.trim(), qty, req.user.id]
      );
    }
    await conn.commit();
    res.status(201).json({ success: true, message: 'Hostel inventory item added.', data: { id: result.insertId } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// POST /api/inventory/:id/transaction - Record stock addition or usage
router.post('/:id/transaction', authorize('admin', 'warden'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { transaction_type, quantity, notes } = req.body;
    const qty = Number(quantity);

    if (!['addition', 'usage'].includes(transaction_type) || !qty || qty <= 0) {
      return res.status(400).json({ success: false, message: "Valid transaction_type ('addition' or 'usage') and positive quantity are required." });
    }
    if (transaction_type === 'addition' && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only administrators can add new stock to hostel inventory.' });
    }

    await conn.beginTransaction();
    const [[item]] = await conn.query('SELECT * FROM hostel_inventory WHERE id = ? FOR UPDATE', [id]);
    if (!item) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Inventory item not found.' });
    }
    if (transaction_type === 'usage' && qty > Number(item.quantity)) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Insufficient stock (${item.quantity} ${item.unit} available).` });
    }

    const nextQty = transaction_type === 'addition' ? Number(item.quantity) + qty : Number(item.quantity) - qty;
    await conn.query(
      `UPDATE hostel_inventory
       SET quantity = ?, last_restocked_at = CASE WHEN ? = 'addition' THEN CURRENT_DATE ELSE last_restocked_at END, updated_by = ?
       WHERE id = ?`,
      [nextQty, transaction_type, req.user.id, id]
    );
    await conn.query(
      'INSERT INTO inventory_transactions (inventory_scope, item_id, item_name, transaction_type, quantity, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['hostel', item.id, item.item_name, transaction_type, qty, notes || null, req.user.id]
    );

    await conn.commit();
    res.json({ success: true, message: `Stock ${transaction_type} recorded. New balance: ${nextQty} ${item.unit}.`, data: { quantity: nextQty } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// DELETE /api/inventory/:id (Admin)
router.delete('/:id', authorize('admin'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM hostel_inventory WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Inventory item deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
