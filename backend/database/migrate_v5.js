const pool = require('../src/config/db');

async function addColumnIfMissing(table, column, definition) {
  const [cols] = await pool.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
  if (cols.length === 0) {
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    console.log(`Added column ${table}.${column}`);
  }
}

async function migrateV5() {
  try {
    console.log('Starting v5 migration (multi-hostel, common features, restock requests)...');

    // 1. Multi-hostel table (Boys & Girls categories)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS hostels (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        code VARCHAR(30) NOT NULL UNIQUE,
        category ENUM('boys', 'girls') NOT NULL,
        address VARCHAR(255) NULL,
        total_capacity INT NOT NULL DEFAULT 100,
        admin_user_id INT NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    // 2. Warden <-> Hostel many-to-many link (1+ wardens per hostel)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS warden_hostels (
        id INT AUTO_INCREMENT PRIMARY KEY,
        warden_user_id INT NOT NULL,
        hostel_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_warden_hostel (warden_user_id, hostel_id),
        FOREIGN KEY (warden_user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (hostel_id) REFERENCES hostels(id) ON DELETE CASCADE
      )
    `);

    // 3. Common features tables
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        role_target VARCHAR(40) NULL,
        title VARCHAR(150) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(30) NOT NULL DEFAULT 'info',
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_notif_user (user_id, is_read),
        INDEX idx_notif_role (role_target),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        action VARCHAR(80) NOT NULL,
        entity_type VARCHAR(60) NULL,
        entity_id VARCHAR(60) NULL,
        details TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_audit_user (user_id),
        INDEX idx_audit_created (created_at),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS support_tickets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        subject VARCHAR(150) NOT NULL,
        category VARCHAR(50) NOT NULL DEFAULT 'Technical',
        message TEXT NOT NULL,
        status ENUM('open', 'in_progress', 'resolved') NOT NULL DEFAULT 'open',
        response TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // 4. Mess Manager -> Warden restock requests
    await pool.query(`
      CREATE TABLE IF NOT EXISTS mess_restock_requests (
        id INT AUTO_INCREMENT PRIMARY KEY,
        item_id INT NULL,
        item_name VARCHAR(120) NOT NULL,
        requested_units VARCHAR(60) NOT NULL,
        unit VARCHAR(40) NOT NULL,
        supplier_name VARCHAR(120) NULL,
        notes TEXT NULL,
        status ENUM('pending', 'ordered', 'rejected') NOT NULL DEFAULT 'pending',
        requested_by INT NOT NULL,
        handled_by INT NULL,
        handled_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (item_id) REFERENCES mess_inventory(id) ON DELETE SET NULL,
        FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (handled_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    // 5. Seed 4 hostels (2 Boys, 2 Girls) idempotently
    const [[adminUser]] = await pool.query("SELECT id FROM users WHERE email = 'admin@hosteltqm.edu' LIMIT 1");
    const adminId = adminUser ? adminUser.id : null;
    const hostelsToSeed = [
      ['Boys Hostel A', 'BH-A', 'boys', 'North Campus Road', 120, adminId],
      ['Boys Hostel B', 'BH-B', 'boys', 'North Campus Annexe', 100, adminId],
      ['Girls Hostel A', 'GH-A', 'girls', 'East Campus Garden', 120, adminId],
      ['Girls Hostel B', 'GH-B', 'girls', 'East Campus Courtyard', 100, adminId]
    ];
    for (const h of hostelsToSeed) {
      await pool.query(
        `INSERT INTO hostels (name, code, category, address, total_capacity, admin_user_id)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), category = VALUES(category)`,
        h
      );
    }

    // 6. Add nullable hostel_id to key tables and backfill to hostel 1
    const [[defaultHostel]] = await pool.query("SELECT id FROM hostels WHERE code = 'BH-A' LIMIT 1");
    const defaultHostelId = defaultHostel ? defaultHostel.id : 1;

    for (const tbl of ['users', 'rooms', 'student_profiles', 'notices', 'mess_inventory', 'hostel_inventory']) {
      await addColumnIfMissing(tbl, 'hostel_id', 'INT NULL');
      await pool.query(`UPDATE \`${tbl}\` SET hostel_id = ? WHERE hostel_id IS NULL`, [defaultHostelId]);
    }

    // 7. Link existing wardens to Boys Hostel A & Girls Hostel A idempotently
    const [wardens] = await pool.query("SELECT id FROM users WHERE role = 'warden'");
    const [hostelRows] = await pool.query("SELECT id, code FROM hostels WHERE code IN ('BH-A', 'GH-A')");
    for (const w of wardens) {
      for (const hr of hostelRows) {
        await pool.query(
          'INSERT IGNORE INTO warden_hostels (warden_user_id, hostel_id) VALUES (?, ?)',
          [w.id, hr.id]
        );
      }
    }

    // 8. Seed a welcome notification per role if empty
    const [[notifCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM notifications');
    if (notifCount.cnt === 0) {
      const welcome = [
        [null, 'super_admin', 'System Multi-Hostel Ready', 'Multi-hostel management (Boys & Girls hostels), audit logs, and role permissions are active.', 'info'],
        [null, 'admin', 'Hostel Overview Updated', 'Use your dashboard to monitor hostel operations, staff, fees, and TQM analytics.', 'info'],
        [null, 'warden', 'Warden Operations Update', 'Students & Parents and Rooms & Allocations are now directly managed from your Warden portal.', 'info'],
        [null, 'mess_manager', 'Restock Request Workflow', 'Submit restock requests to the Warden directly from Mess Inventory.', 'info'],
        [null, 'security', 'Gate Exit Control', 'Security Staff now exclusively records student gate exit entries.', 'warning'],
        [null, 'student', 'Welcome to Student Portal', 'Submit leaves for current/future dates only. Track complaints, attendance, and fees here.', 'info'],
        [null, 'parent', 'Welcome to Parent Portal', 'View your linked ward attendance, fees, approved leaves, and notices.', 'info']
      ];
      for (const n of welcome) {
        await pool.query(
          'INSERT INTO notifications (user_id, role_target, title, message, type) VALUES (?, ?, ?, ?, ?)',
          n
        );
      }
    }

    console.log('v5 migration completed successfully.');
    process.exit(0);
  } catch (err) {
    console.error('v5 migration failed:', err);
    process.exit(1);
  }
}

migrateV5();
