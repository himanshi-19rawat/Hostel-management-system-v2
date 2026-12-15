const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const getGatewaySecret = () => process.env.PAYMENT_GATEWAY_KEY_SECRET || 'tqm_q03_sandbox_payment_hmac_secret';

// GET /api/fees/students - Minimal student directory for fee request targeting (Accountant, Warden, Admin)
router.get('/students', authorize('admin', 'warden', 'accountant'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT sp.id, sp.roll_number, u.full_name, u.is_active
      FROM student_profiles sp
      JOIN users u ON sp.user_id = u.id
      WHERE u.is_active = 1
      ORDER BY u.full_name ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/fees - Admin, Warden, Student (own), Parent (read-only linked student ONLY). Security Staff strictly BLOCKED (403).
router.get('/', authorize('super_admin', 'admin', 'warden', 'accountant', 'student', 'parent'), async (req, res, next) => {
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
    } else if (req.user.role === 'parent') {
      if (!req.user.linked_student_ids?.length) {
        return res.json({ success: true, data: [], payments: [] });
      }
      sql += ` AND fr.student_id IN (${req.user.linked_student_ids.map(() => '?').join(',')})`;
      params.push(...req.user.linked_student_ids);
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
    } else if (req.user.role === 'parent') {
      paySql += ` WHERE fp.student_id IN (${req.user.linked_student_ids.map(() => '?').join(',')})`;
      payParams.push(...req.user.linked_student_ids);
    }
    paySql += ' ORDER BY fp.payment_date DESC LIMIT 30';
    const [payments] = await pool.query(paySql, payParams);

    res.json({ success: true, data: records, payments });
  } catch (err) {
    next(err);
  }
});

// POST /api/fees - Create new fee invoice (Warden / Admin)
router.post('/', authorize('warden', 'admin', 'accountant'), async (req, res, next) => {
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
router.post('/bulk-request', authorize('warden', 'admin', 'accountant'), async (req, res, next) => {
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
router.post('/:id/pay', authorize('warden', 'admin', 'accountant'), async (req, res, next) => {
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

// POST /api/fees/:id/create-order - Student initiates secure online fee payment order
router.post('/:id/create-order', authorize('student'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const [[fee]] = await pool.query('SELECT * FROM fee_records WHERE id = ? AND student_id = ?', [id, req.user.student_id]);
    if (!fee) {
      return res.status(404).json({ success: false, message: 'Fee invoice not found.' });
    }
    const balance = Number(fee.amount_due) - Number(fee.amount_paid);
    if (balance <= 0) {
      return res.status(400).json({ success: false, message: 'This invoice is already paid in full.' });
    }
    const payAmount = req.body.amount ? Number(req.body.amount) : balance;
    if (!payAmount || payAmount <= 0 || payAmount > balance + 0.01) {
      return res.status(400).json({ success: false, message: `Amount must be between 1 and ${balance.toFixed(2)}.` });
    }

    const orderId = `ORD-${fee.id}-${Date.now()}`;
    const paymentId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const provider = process.env.PAYMENT_GATEWAY_PROVIDER || 'sandbox';
    const signature = crypto
      .createHmac('sha256', getGatewaySecret())
      .update(`${orderId}|${paymentId}|${payAmount.toFixed(2)}`)
      .digest('hex');

    res.json({
      success: true,
      data: {
        fee_record_id: fee.id,
        invoice_number: fee.invoice_number,
        order_id: orderId,
        payment_id: paymentId,
        amount: payAmount,
        currency: 'INR',
        provider,
        // Sandbox signature returned only in sandbox mode for demo checkout verification
        ...(provider === 'sandbox' ? { gateway_signature: signature } : {})
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/fees/:id/verify-payment - Server-side HMAC-SHA256 signature verification & recording
router.post('/:id/verify-payment', authorize('student'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { order_id, payment_id, amount, gateway_signature, payment_method } = req.body;
    const payAmount = Number(amount);
    if (!order_id || !payment_id || !gateway_signature || !payAmount || payAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Missing required payment verification fields.' });
    }

    const expectedSig = crypto
      .createHmac('sha256', getGatewaySecret())
      .update(`${order_id}|${payment_id}|${payAmount.toFixed(2)}`)
      .digest('hex');

    if (expectedSig !== gateway_signature) {
      return res.status(400).json({ success: false, message: 'Payment signature verification failed. Transaction rejected.' });
    }

    await conn.beginTransaction();
    const [[fee]] = await conn.query('SELECT * FROM fee_records WHERE id = ? AND student_id = ? FOR UPDATE', [id, req.user.student_id]);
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
      `INSERT INTO fee_payments (fee_record_id, student_id, amount, payment_method, transaction_ref, gateway_provider, gateway_order_id, gateway_signature, verification_status, recorded_by, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, ?)`,
      [id, req.user.student_id, payAmount, payment_method || 'UPI', payment_id, process.env.PAYMENT_GATEWAY_PROVIDER || 'sandbox', order_id, gateway_signature, req.user.id, 'Online payment verified via server HMAC']
    );
    await conn.commit();

    res.json({
      success: true,
      message: `Payment of ₹${payAmount.toLocaleString()} verified and recorded!`,
      data: { invoice_status: newStatus, amount_paid: newPaid, balance: Number(fee.amount_due) - newPaid }
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
