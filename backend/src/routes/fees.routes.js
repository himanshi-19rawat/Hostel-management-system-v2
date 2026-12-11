const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/fees - Security & Parents are NOT allowed to access fee records
router.get('/', authorize('admin', 'warden', 'student'), async (req, res, next) => {
  try {
    const { status, search } = req.query;
    let sql = `
      SELECT fr.*,
             (fr.amount_due - fr.amount_paid) AS balance,
             CASE
               WHEN fr.status = 'paid' OR fr.amount_paid >= fr.amount_due THEN 'paid'
               WHEN fr.due_date < CURDATE() AND fr.amount_paid < fr.amount_due THEN 'overdue'
               ELSE fr.status
             END AS status,
             sp.roll_number, u.full_name AS student_name, u.email AS student_email
      FROM fee_records fr
      JOIN student_profiles sp ON fr.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND fr.student_id = ?';
      params.push(req.user.student_id);
    }
    if (status && status !== 'all') {
      if (status === 'overdue') {
        sql += " AND fr.status != 'paid' AND fr.amount_paid < fr.amount_due AND fr.due_date < CURDATE()";
      } else if (status === 'paid') {
        sql += " AND (fr.status = 'paid' OR fr.amount_paid >= fr.amount_due)";
      } else {
        sql += ' AND fr.status = ? AND fr.due_date >= CURDATE()';
        params.push(status);
      }
    }
    if (search) {
      sql += ' AND (fr.invoice_number LIKE ? OR u.full_name LIKE ? OR sp.roll_number LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q);
    }

    sql += ' ORDER BY fr.created_at DESC';
    const [records] = await pool.query(sql, params);

    // Fetch payment history
    let paySql = `
      SELECT fp.*, fr.invoice_number, sp.roll_number, u.full_name AS student_name
      FROM fee_payments fp
      JOIN fee_records fr ON fp.fee_record_id = fr.id
      JOIN student_profiles sp ON fp.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
    `;
    const payParams = [];
    if (req.user.role === 'student') {
      paySql += ' WHERE fp.student_id = ?';
      payParams.push(req.user.student_id);
    }
    paySql += ' ORDER BY fp.payment_date DESC LIMIT 30';
    const [payments] = await pool.query(paySql, payParams);

    res.json({ success: true, data: records, payments });
  } catch (err) {
    next(err);
  }
});

// POST /api/fees - Create new fee invoice (Warden / Admin)
router.post('/', authorize('warden', 'admin'), async (req, res, next) => {
  try {
    const { student_id, fee_type, billing_month, amount_due, due_date, description } = req.body;
    if (!student_id || !billing_month || !amount_due || !due_date || Number(amount_due) <= 0) {
      return res.status(400).json({ success: false, message: 'Student, billing month, positive amount, and due date are required.' });
    }

    const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const [result] = await pool.query(
      `INSERT INTO fee_records (student_id, invoice_number, fee_type, billing_month, amount_due, amount_paid, due_date, status, description, created_by)
       VALUES (?, ?, ?, ?, ?, 0.00, ?, 'pending', ?, ?)`,
      [student_id, invoiceNumber, fee_type || 'Hostel Rent', billing_month, Number(amount_due), due_date, description || null, req.user.id]
    );

    res.status(201).json({
      success: true,
      message: `Invoice ${invoiceNumber} created successfully.`,
      data: { id: result.insertId, invoice_number: invoiceNumber }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/fees/bulk-request - Send fee payment request to All Students or an Individual Student (prevents duplicates)
router.post('/bulk-request', authorize('warden', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { target_type, student_id, fee_type, billing_month, amount_due, due_date, description } = req.body;
    const amt = Number(amount_due);
    if (!['all', 'individual'].includes(target_type)) {
      return res.status(400).json({ success: false, message: "target_type must be 'all' or 'individual'." });
    }
    if (!billing_month || !amt || amt <= 0 || !due_date) {
      return res.status(400).json({ success: false, message: 'Billing period, positive amount, and due date are required.' });
    }
    if (target_type === 'individual' && !student_id) {
      return res.status(400).json({ success: false, message: 'Please select a student for an individual fee request.' });
    }

    await conn.beginTransaction();

    let targetStudentIds = [];
    if (target_type === 'individual') {
      targetStudentIds = [Number(student_id)];
    } else {
      const [activeStudents] = await conn.query(
        'SELECT sp.id FROM student_profiles sp JOIN users u ON sp.user_id = u.id WHERE u.is_active = 1'
      );
      targetStudentIds = activeStudents.map((s) => s.id);
    }

    const finalFeeType = fee_type || 'Hostel Rent';
    let createdCount = 0;
    let skippedCount = 0;

    for (const sId of targetStudentIds) {
      const [dup] = await conn.query(
        'SELECT id FROM fee_records WHERE student_id = ? AND fee_type = ? AND billing_month = ?',
        [sId, finalFeeType, billing_month.trim()]
      );
      if (dup.length) {
        skippedCount++;
        continue;
      }
      const invNo = `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
      await conn.query(
        `INSERT INTO fee_records (student_id, invoice_number, fee_type, billing_month, amount_due, amount_paid, due_date, status, description, created_by)
         VALUES (?, ?, ?, ?, ?, 0.00, ?, 'pending', ?, ?)`,
        [sId, invNo, finalFeeType, billing_month.trim(), amt, due_date, description || `${finalFeeType} - ${billing_month.trim()}`, req.user.id]
      );
      createdCount++;
    }

    await conn.commit();
    res.status(201).json({
      success: true,
      message: createdCount > 0
        ? `Fee request sent to ${createdCount} student(s)${skippedCount > 0 ? ` (${skippedCount} already billed skipped)` : ''}.`
        : 'All selected students already have an invoice for this fee type and billing period.',
      data: { created_count: createdCount, skipped_count: skippedCount }
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// POST /api/fees/:id/pay - Record a fee payment and update balance
router.post('/:id/pay', authorize('warden', 'admin'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { amount, payment_method, transaction_ref, notes } = req.body;
    const payAmount = Number(amount);

    if (!payAmount || payAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero.' });
    }

    await conn.beginTransaction();
    const [[fee]] = await conn.query('SELECT * FROM fee_records WHERE id = ? FOR UPDATE', [id]);
    if (!fee) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Fee invoice not found.' });
    }

    const remaining = Number(fee.amount_due) - Number(fee.amount_paid);
    if (payAmount > remaining + 0.01) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Payment exceeds remaining balance (${remaining.toFixed(2)}).` });
    }

    const newPaid = Number(fee.amount_paid) + payAmount;
    const newStatus = newPaid >= Number(fee.amount_due) ? 'paid' : 'partial';

    await conn.query('UPDATE fee_records SET amount_paid = ?, status = ? WHERE id = ?', [newPaid, newStatus, id]);
    await conn.query(
      'INSERT INTO fee_payments (fee_record_id, student_id, amount, payment_method, transaction_ref, recorded_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, fee.student_id, payAmount, payment_method || 'UPI', transaction_ref || `TXN-${Date.now()}`, req.user.id, notes || null]
    );

    await conn.commit();
    res.json({ success: true, message: 'Payment recorded and balance updated.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
