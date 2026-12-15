const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// --- HOSTEL BUDGET & EXPENSES (Hostel Admin / Super Admin) ---
router.get('/expenses', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT e.*, h.name AS hostel_name, u.full_name AS recorded_by_name
      FROM hostel_expenses e
      LEFT JOIN hostels h ON e.hostel_id = h.id
      LEFT JOIN users u ON e.recorded_by = u.id
      ORDER BY e.expense_date DESC, e.id DESC
    `);
    const [[totals]] = await pool.query(
      'SELECT COALESCE(SUM(amount), 0) AS total_spent, COALESCE(SUM(budget_amount), 0) AS total_budget FROM hostel_expenses'
    );
    res.json({
      success: true,
      data: rows,
      summary: { total_spent: Number(totals.total_spent), total_budget: Number(totals.total_budget) }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/expenses', authorize('admin'), async (req, res, next) => {
  try {
    const { category, title, amount, budget_amount, expense_date, payment_mode, notes } = req.body;
    if (!title || !amount || Number(amount) <= 0 || !expense_date) {
      return res.status(400).json({ success: false, message: 'Title, positive amount, and expense date are required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO hostel_expenses (hostel_id, category, title, amount, budget_amount, expense_date, payment_mode, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.hostel_id || 1, category || 'Utilities', title.trim(), Number(amount), Number(budget_amount) || 0, expense_date, payment_mode || 'UPI', notes || null, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Expense recorded.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

router.delete('/expenses/:id', authorize('admin'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM hostel_expenses WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Expense deleted.' });
  } catch (err) {
    next(err);
  }
});

// --- STAFF DUTY & SHIFTS (Hostel Admin / Warden / Super Admin read) ---
router.get('/duties', authorize('admin', 'warden', 'super_admin'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT d.*, su.full_name AS staff_name, su.role AS staff_role, su.designation AS staff_designation,
             h.name AS hostel_name, au.full_name AS assigned_by_name
      FROM staff_duties d
      JOIN users su ON d.staff_user_id = su.id
      LEFT JOIN hostels h ON d.hostel_id = h.id
      LEFT JOIN users au ON d.assigned_by = au.id
      ORDER BY d.duty_date DESC, d.id DESC
    `);
    const [staffList] = await pool.query(
      "SELECT id, full_name, role, designation FROM users WHERE role IN ('warden','accountant','mess_manager','maintenance_staff','security') AND is_active = 1 ORDER BY full_name ASC"
    );
    res.json({ success: true, data: rows, staff: staffList });
  } catch (err) {
    next(err);
  }
});

router.post('/duties', authorize('admin'), async (req, res, next) => {
  try {
    const { staff_user_id, duty_title, shift, duty_date, notes } = req.body;
    if (!staff_user_id || !duty_title || !duty_date) {
      return res.status(400).json({ success: false, message: 'Staff member, duty title, and date are required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO staff_duties (hostel_id, staff_user_id, duty_title, shift, duty_date, status, notes, assigned_by)
       VALUES (?, ?, ?, ?, ?, 'scheduled', ?, ?)`,
      [req.user.hostel_id || 1, Number(staff_user_id), duty_title.trim(), shift || 'Morning', duty_date, notes || null, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Staff duty assigned.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

router.patch('/duties/:id/status', authorize('admin', 'warden'), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['scheduled', 'completed', 'absent'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid duty status.' });
    }
    await pool.query('UPDATE staff_duties SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true, message: 'Duty status updated.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
