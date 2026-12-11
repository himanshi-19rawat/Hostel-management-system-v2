const jwt = require('jsonwebtoken');
const pool = require('../config/db');

/**
 * Verifies JWT Bearer token and attaches fresh user record to req.user.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authentication required. Missing token.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const [rows] = await pool.query(
      'SELECT id, full_name, email, role, designation, phone, is_active FROM users WHERE id = ?',
      [decoded.id]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, message: 'User account no longer exists.' });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account is deactivated. Contact administrator.' });
    }

    // Attach student_id if user is a student
    if (user.role === 'student') {
      const [sRows] = await pool.query('SELECT id, roll_number FROM student_profiles WHERE user_id = ?', [user.id]);
      if (sRows.length) {
        user.student_id = sRows[0].id;
        user.roll_number = sRows[0].roll_number;
      }
    }

    // Attach linked student IDs if user is a parent
    if (user.role === 'parent') {
      const [pRows] = await pool.query('SELECT student_id FROM parent_student_links WHERE parent_user_id = ?', [user.id]);
      user.linked_student_ids = pRows.map(r => r.student_id);
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ success: false, message: 'Invalid authentication token.' });
  }
}

/**
 * Role-based access control middleware.
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Role '${req.user.role}' is not permitted to perform this action.`
      });
    }
    next();
  };
}

module.exports = { authenticate, authorize };
