const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// Helper to write audit log safely
async function writeAuditLog(userId, action, entityType, entityId, details) {
  try {
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [userId || null, action, entityType || null, entityId ? String(entityId) : null, details || null]
    );
  } catch (err) {
    console.error('[AuditLog] Failed:', err.message);
  }
}

// GET /api/common/profile
router.get('/profile', async (req, res, next) => {
  try {
    const [[user]] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.designation, u.phone, u.is_active,
              u.hostel_id, h.name AS hostel_name, h.category AS hostel_category,
              u.last_login, u.created_at
       FROM users u
       LEFT JOIN hostels h ON u.hostel_id = h.id
       WHERE u.id = ?`,
      [req.user.id]
    );
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    let assignedHostels = [];
    if (req.user.role === 'warden') {
      const [wh] = await pool.query(
        `SELECT h.id, h.name, h.code, h.category
         FROM warden_hostels wh
         JOIN hostels h ON wh.hostel_id = h.id
         WHERE wh.warden_user_id = ?
         ORDER BY h.category, h.name`,
        [req.user.id]
      );
      assignedHostels = wh;
    }

    res.json({ success: true, data: { ...user, assigned_hostels: assignedHostels } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/common/profile - Edit permitted personal fields only (never role/designation)
router.put('/profile', async (req, res, next) => {
  try {
    const { full_name, phone } = req.body;
    if (!full_name || String(full_name).trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Full name must be at least 2 characters.' });
    }
    if (phone !== undefined && phone !== '' && !/^\d{10}$/.test(String(phone).trim())) {
      return res.status(400).json({ success: false, message: 'Phone number must be exactly 10 digits.' });
    }

    await pool.query(
      'UPDATE users SET full_name = ?, phone = ? WHERE id = ?',
      [String(full_name).trim(), phone ? String(phone).trim() : null, req.user.id]
    );
    await writeAuditLog(req.user.id, 'profile_updated', 'user', req.user.id, `Updated profile (${full_name.trim()})`);
    res.json({ success: true, message: 'Profile updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/common/change-password
router.put('/change-password', async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password || String(new_password).length < 6) {
      return res.status(400).json({ success: false, message: 'Current password and a new password (min 6 chars) are required.' });
    }
    const [[user]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const match = await bcrypt.compare(current_password, user.password_hash);
    if (!match) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(String(new_password), 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);
    await writeAuditLog(req.user.id, 'password_changed', 'user', req.user.id, 'User changed account password');
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/common/notifications
router.get('/notifications', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, user_id, role_target, title, message, type, is_read, created_at
       FROM notifications
       WHERE user_id = ? OR role_target = ? OR role_target = 'all'
       ORDER BY is_read ASC, created_at DESC
       LIMIT 60`,
      [req.user.id, req.user.role]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/common/notifications/:id/read
router.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    const { is_read = 1 } = req.body;
    await pool.query(
      `UPDATE notifications SET is_read = ?
       WHERE id = ? AND (user_id = ? OR role_target = ? OR role_target = 'all')`,
      [is_read ? 1 : 0, req.params.id, req.user.id, req.user.role]
    );
    res.json({ success: true, message: is_read ? 'Marked as read.' : 'Marked as unread.' });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/common/notifications/read-all
router.patch('/notifications/read-all', async (req, res, next) => {
  try {
    await pool.query(
      `UPDATE notifications SET is_read = 1
       WHERE (user_id = ? OR role_target = ? OR role_target = 'all') AND is_read = 0`,
      [req.user.id, req.user.role]
    );
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/common/audit-logs - super_admin & admin see all; other roles see own activity only
router.get('/audit-logs', async (req, res, next) => {
  try {
    const { search, action } = req.query;
    let sql = `
      SELECT a.*, u.full_name AS user_name, u.email AS user_email, u.role AS user_role
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (!['super_admin', 'admin'].includes(req.user.role)) {
      sql += ' AND a.user_id = ?';
      params.push(req.user.id);
    }
    if (action && action !== 'all') {
      sql += ' AND a.action = ?';
      params.push(action);
    }
    if (search) {
      sql += ' AND (a.action LIKE ? OR a.details LIKE ? OR u.full_name LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q);
    }

    sql += ' ORDER BY a.created_at DESC LIMIT 120';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/common/support
router.get('/support', async (req, res, next) => {
  try {
    let sql = `
      SELECT st.*, u.full_name AS user_name, u.email AS user_email, u.role AS user_role
      FROM support_tickets st
      JOIN users u ON st.user_id = u.id
    `;
    const params = [];
    if (!['super_admin', 'admin'].includes(req.user.role)) {
      sql += ' WHERE st.user_id = ?';
      params.push(req.user.id);
    }
    sql += ' ORDER BY FIELD(st.status, "open", "in_progress", "resolved"), st.created_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/common/support
router.post('/support', async (req, res, next) => {
  try {
    const { subject, category, message } = req.body;
    if (!subject || !message) {
      return res.status(400).json({ success: false, message: 'Subject and message are required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO support_tickets (user_id, subject, category, message, status) VALUES (?, ?, ?, ?, "open")',
      [req.user.id, String(subject).trim(), category || 'Technical', String(message).trim()]
    );
    await writeAuditLog(req.user.id, 'support_ticket_created', 'support_ticket', result.insertId, subject.trim());
    res.status(201).json({ success: true, message: 'Support ticket submitted.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/common/support/:id - Admin / Super Admin updates ticket status/response
router.patch('/support/:id', authorize('super_admin', 'admin'), async (req, res, next) => {
  try {
    const { status, response } = req.body;
    if (!['open', 'in_progress', 'resolved'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    await pool.query(
      'UPDATE support_tickets SET status = ?, response = COALESCE(?, response) WHERE id = ?',
      [status, response || null, req.params.id]
    );
    await writeAuditLog(req.user.id, 'support_ticket_updated', 'support_ticket', req.params.id, `Status set to ${status}`);
    res.json({ success: true, message: 'Support ticket updated.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
