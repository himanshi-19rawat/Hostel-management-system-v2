const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function migrateV4() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hostel_tqm_db'
  });

  try {
    console.log('Connected to MySQL. Running non-destructive v4 10-stakeholder migration...');

    // 1. Expand users.role ENUM cleanly (preserves all existing users & data)
    await conn.query(`
      ALTER TABLE users
      MODIFY COLUMN role ENUM(
        'super_admin',
        'admin',
        'warden',
        'student',
        'parent',
        'security',
        'accountant',
        'mess_manager',
        'maintenance_staff'
      ) NOT NULL;
    `);

    // 2. Ensure Hostel Admin designation label is clear
    await conn.query("UPDATE users SET designation = 'Hostel Admin' WHERE role = 'admin' AND (designation IS NULL OR designation = '')");

    // 3. Idempotently seed demo accounts for the 4 new login stakeholder roles (Password: Password@123)
    const passwordHash = await bcrypt.hash('Password@123', 10);
    const newAccounts = [
      ['Ms. Nandini Rao', 'superadmin@hosteltqm.edu', passwordHash, 'super_admin', 'Website Admin (Super Admin)', '9810000001', 1],
      ['Mr. Deepak Kapoor', 'accountant@hosteltqm.edu', passwordHash, 'accountant', 'Fee Coordinator (ERP Liaison)', '9810066001', 1],
      ['Mr. Mohan Lal', 'mess@hosteltqm.edu', passwordHash, 'mess_manager', 'Mess Manager', '9810077001', 1],
      ['Mr. Rajesh Electrician', 'maintenance@hosteltqm.edu', passwordHash, 'maintenance_staff', 'Maintenance Technician', '9810088001', 1]
    ];

    for (const acc of newAccounts) {
      await conn.query(
        'INSERT IGNORE INTO users (full_name, email, password_hash, role, designation, phone, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
        acc
      );
    }

    console.log('v4 10-stakeholder migration completed successfully!');
  } finally {
    await conn.end();
  }
}

migrateV4().catch((err) => {
  console.error('v4 migration failed:', err);
  process.exit(1);
});
