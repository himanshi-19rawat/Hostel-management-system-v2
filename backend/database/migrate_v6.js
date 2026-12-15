const pool = require('../src/config/db');

async function migrateV6() {
  try {
    console.log('Starting v6 migration (hostel_expenses & staff_duties)...');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS hostel_expenses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        hostel_id INT NULL,
        category VARCHAR(60) NOT NULL,
        title VARCHAR(150) NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        budget_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        expense_date DATE NOT NULL,
        payment_mode VARCHAR(40) NOT NULL DEFAULT 'UPI',
        notes TEXT NULL,
        recorded_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (hostel_id) REFERENCES hostels(id) ON DELETE SET NULL,
        FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS staff_duties (
        id INT AUTO_INCREMENT PRIMARY KEY,
        hostel_id INT NULL,
        staff_user_id INT NOT NULL,
        duty_title VARCHAR(120) NOT NULL,
        shift ENUM('Morning', 'Afternoon', 'Night', 'Full Day') NOT NULL DEFAULT 'Morning',
        duty_date DATE NOT NULL,
        status ENUM('scheduled', 'completed', 'absent') NOT NULL DEFAULT 'scheduled',
        notes TEXT NULL,
        assigned_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (hostel_id) REFERENCES hostels(id) ON DELETE SET NULL,
        FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    // Seed sample rows once if empty
    const [[expCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM hostel_expenses');
    if (expCount.cnt === 0) {
      const [[adminUser]] = await pool.query("SELECT id FROM users WHERE email = 'admin@hosteltqm.edu' LIMIT 1");
      const [[h]] = await pool.query("SELECT id FROM hostels WHERE code = 'BH-A' LIMIT 1");
      const uid = adminUser?.id || null;
      const hid = h?.id || null;
      await pool.query(
        `INSERT INTO hostel_expenses (hostel_id, category, title, amount, budget_amount, expense_date, payment_mode, notes, recorded_by) VALUES
         (?, 'Utilities', 'Monthly Electricity Bill', 18500.00, 22000.00, CURRENT_DATE, 'Bank Transfer', 'Hostel Wing A & B', ?),
         (?, 'Maintenance', 'Plumbing & Valve Repairs', 4200.00, 6000.00, CURRENT_DATE, 'UPI', 'Bathroom floor 2', ?),
         (?, 'Housekeeping', 'Cleaning Supplies Restock', 2850.00, 4000.00, CURRENT_DATE, 'Cash', 'Sanitizers and mops', ?)`,
        [hid, uid, hid, uid, hid, uid]
      );
    }

    const [[dutyCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM staff_duties');
    if (dutyCount.cnt === 0) {
      const [staff] = await pool.query(
        "SELECT id, full_name, role FROM users WHERE role IN ('warden','security','maintenance_staff','mess_manager') LIMIT 4"
      );
      const [[adminUser]] = await pool.query("SELECT id FROM users WHERE email = 'admin@hosteltqm.edu' LIMIT 1");
      const [[h]] = await pool.query("SELECT id FROM hostels WHERE code = 'BH-A' LIMIT 1");
      for (const s of staff) {
        const title = s.role === 'security' ? 'Main Gate Supervision'
          : s.role === 'mess_manager' ? 'Dining Hall Operations'
          : s.role === 'maintenance_staff' ? 'Electrical & Plumbing Round'
          : 'Evening Attendance & Floor Check';
        await pool.query(
          `INSERT INTO staff_duties (hostel_id, staff_user_id, duty_title, shift, duty_date, status, assigned_by)
           VALUES (?, ?, ?, 'Morning', CURRENT_DATE, 'scheduled', ?)`,
          [h?.id || null, s.id, title, adminUser?.id || null]
        );
      }
    }

    console.log('v6 migration completed successfully.');
    process.exit(0);
  } catch (err) {
    console.error('v6 migration failed:', err);
    process.exit(1);
  }
}

migrateV6();
