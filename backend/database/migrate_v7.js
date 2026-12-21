const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');

async function addColumnIfMissing(table, column, definition) {
  const [cols] = await pool.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
  if (cols.length === 0) {
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    console.log(`Added column ${table}.${column}`);
  }
}

async function migrateV7() {
  try {
    console.log('Starting v7 migration (Vendor / Supplier login role & delivery tracking)...');

    // 1. Expand users.role ENUM to include 'vendor'
    await pool.query(`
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
        'maintenance_staff',
        'vendor'
      ) NOT NULL
    `);

    // 2. Add delivery tracking columns to mess_restock_requests
    await addColumnIfMissing(
      'mess_restock_requests',
      'delivery_status',
      "ENUM('awaiting_dispatch','dispatched','delivered') NOT NULL DEFAULT 'awaiting_dispatch'"
    );
    await addColumnIfMissing('mess_restock_requests', 'delivery_notes', 'VARCHAR(255) NULL');
    await addColumnIfMissing('mess_restock_requests', 'vendor_user_id', 'INT NULL');

    // 3. Seed demo Vendor account idempotently
    const passwordHash = await bcrypt.hash('Password@123', 10);
    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, designation, phone, is_active, hostel_id)
       VALUES (?, ?, ?, 'vendor', 'Approved Supplier', '9810000010', 1, 1)
       ON DUPLICATE KEY UPDATE
         role = 'vendor',
         designation = COALESCE(designation, 'Approved Supplier'),
         is_active = 1`,
      ['Mr. Rajesh Traders', 'vendor@hosteltqm.edu', passwordHash]
    );

    // 4. Seed a sample ordered supply request if none exist so Vendor portal has immediate real data
    const [[ordCount]] = await pool.query("SELECT COUNT(*) AS cnt FROM mess_restock_requests WHERE status = 'ordered'");
    if (ordCount.cnt === 0) {
      const [[messUser]] = await pool.query("SELECT id FROM users WHERE role = 'mess_manager' LIMIT 1");
      const [[wardenUser]] = await pool.query("SELECT id FROM users WHERE role = 'warden' LIMIT 1");
      const [[vendorUser]] = await pool.query("SELECT id FROM users WHERE role = 'vendor' LIMIT 1");
      if (messUser && wardenUser) {
        await pool.query(
          `INSERT INTO mess_restock_requests
           (item_name, requested_units, unit, supplier_name, notes, status, requested_by, handled_by, handled_at, delivery_status, vendor_user_id)
           VALUES
           ('Basmati Rice', '50', 'kg', 'Mr. Rajesh Traders', 'Monthly hostel mess stock order', 'ordered', ?, ?, NOW(), 'awaiting_dispatch', ?),
           ('Cooking Oil', '20', 'liters', 'Mr. Rajesh Traders', 'Kitchen refill order', 'ordered', ?, ?, NOW(), 'dispatched', ?)`,
          [messUser.id, wardenUser.id, vendorUser?.id || null, messUser.id, wardenUser.id, vendorUser?.id || null]
        );
      }
    }

    // 5. Welcome notification for vendor role
    const [[vNotif]] = await pool.query("SELECT COUNT(*) AS cnt FROM notifications WHERE role_target = 'vendor'");
    if (vNotif.cnt === 0) {
      await pool.query(
        'INSERT INTO notifications (user_id, role_target, title, message, type) VALUES (NULL, ?, ?, ?, ?)',
        ['vendor', 'Welcome to Vendor Portal', 'View Warden-approved supply orders and update dispatch/delivery status here.', 'info']
      );
    }

    console.log('v7 migration completed successfully.');
    process.exit(0);
  } catch (err) {
    console.error('v7 migration failed:', err);
    process.exit(1);
  }
}

migrateV7();
