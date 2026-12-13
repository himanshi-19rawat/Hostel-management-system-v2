const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function migrateV2() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hostel_tqm_db',
    multipleStatements: true
  });

  try {
    console.log('Connected to MySQL. Applying v2 feature migrations (non-destructive)...');

    // 1. Upgrade student_profiles with unique qr_token
    await conn.query(`
      ALTER TABLE student_profiles
        ADD COLUMN IF NOT EXISTS qr_token VARCHAR(120) DEFAULT NULL AFTER admission_date;
    `);
    const [existingIdx] = await conn.query(
      "SHOW INDEX FROM student_profiles WHERE Key_name = 'uq_student_qr_token'"
    );
    if (!existingIdx.length) {
      await conn.query('ALTER TABLE student_profiles ADD UNIQUE KEY uq_student_qr_token (qr_token)');
    }

    const [studentsWithoutQr] = await conn.query(
      "SELECT id, roll_number FROM student_profiles WHERE qr_token IS NULL OR qr_token = ''"
    );
    for (const s of studentsWithoutQr) {
      const token = `HMS-QR-${s.roll_number}-${crypto.createHash('sha256').update(`${s.id}:${s.roll_number}:tqm`).digest('hex').slice(0, 8).toUpperCase()}`;
      await conn.query('UPDATE student_profiles SET qr_token = ? WHERE id = ?', [token, s.id]);
    }

    // 2. Upgrade student_requests for security verification workflow
    await conn.query(`
      ALTER TABLE student_requests
        ADD COLUMN IF NOT EXISTS outpass_code VARCHAR(40) DEFAULT NULL AFTER status,
        ADD COLUMN IF NOT EXISTS security_status ENUM('pending', 'verified', 'returned') NOT NULL DEFAULT 'pending' AFTER outpass_code,
        ADD COLUMN IF NOT EXISTS verified_by INT DEFAULT NULL AFTER security_status,
        ADD COLUMN IF NOT EXISTS verified_at DATETIME DEFAULT NULL AFTER verified_by;
    `);
    const [reqIdx] = await conn.query(
      "SHOW INDEX FROM student_requests WHERE Key_name = 'uq_outpass_code'"
    );
    if (!reqIdx.length) {
      await conn.query('ALTER TABLE student_requests ADD UNIQUE KEY uq_outpass_code (outpass_code)');
    }
    const [approvedWithoutCode] = await conn.query(
      "SELECT id FROM student_requests WHERE status = 'approved' AND (outpass_code IS NULL OR outpass_code = '')"
    );
    for (const r of approvedWithoutCode) {
      const code = `OP-${new Date().getFullYear()}-${String(r.id).padStart(4, '0')}`;
      await conn.query('UPDATE student_requests SET outpass_code = ? WHERE id = ?', [code, r.id]);
    }

    // 3. Upgrade complaints to unify Complaints + Maintenance Requests
    await conn.query(`
      ALTER TABLE complaints
        ADD COLUMN IF NOT EXISTS request_kind ENUM('complaint', 'maintenance') NOT NULL DEFAULT 'complaint' AFTER category,
        ADD COLUMN IF NOT EXISTS asset_location VARCHAR(120) DEFAULT NULL AFTER request_kind;
    `);

    // 4. Upgrade fee_payments for payment gateway & server-side verification
    await conn.query(`
      ALTER TABLE fee_payments
        ADD COLUMN IF NOT EXISTS gateway_provider VARCHAR(40) DEFAULT NULL AFTER transaction_ref,
        ADD COLUMN IF NOT EXISTS gateway_order_id VARCHAR(100) DEFAULT NULL AFTER gateway_provider,
        ADD COLUMN IF NOT EXISTS gateway_signature VARCHAR(255) DEFAULT NULL AFTER gateway_order_id,
        ADD COLUMN IF NOT EXISTS verification_status ENUM('verified', 'pending', 'failed') NOT NULL DEFAULT 'verified' AFTER gateway_signature;
    `);

    // 5. Create hostel_inventory table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS hostel_inventory (
        id INT AUTO_INCREMENT PRIMARY KEY,
        item_name VARCHAR(120) NOT NULL,
        category ENUM('Furniture', 'Electrical', 'Plumbing', 'Cleaning & Hygiene', 'Safety Equipment', 'Bedding & Linen', 'General') NOT NULL DEFAULT 'General',
        quantity DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        unit VARCHAR(25) NOT NULL DEFAULT 'units',
        reorder_level DECIMAL(10, 2) NOT NULL DEFAULT 5.00,
        unit_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        location VARCHAR(120) DEFAULT 'Main Store Room',
        supplier_name VARCHAR(120) DEFAULT NULL,
        last_restocked_at DATE DEFAULT NULL,
        updated_by INT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_hi_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
        UNIQUE KEY uq_hi_name (item_name),
        INDEX idx_hi_category (category)
      ) ENGINE=InnoDB;
    `);

    // 6. Create inventory_transactions table (tracks additions & usage)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS inventory_transactions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        inventory_scope ENUM('hostel', 'mess') NOT NULL DEFAULT 'hostel',
        item_id INT NOT NULL,
        item_name VARCHAR(120) NOT NULL,
        transaction_type ENUM('addition', 'usage') NOT NULL,
        quantity DECIMAL(10, 2) NOT NULL,
        notes VARCHAR(255) DEFAULT NULL,
        recorded_by INT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_it_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_it_scope_item (inventory_scope, item_id),
        INDEX idx_it_type (transaction_type)
      ) ENGINE=InnoDB;
    `);

    // 7. Create visitors table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS visitors (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        visitor_name VARCHAR(120) NOT NULL,
        visitor_phone VARCHAR(25) NOT NULL,
        relationship VARCHAR(60) DEFAULT 'Relative',
        purpose VARCHAR(200) NOT NULL,
        id_proof_type ENUM('Aadhaar', 'PAN', 'Driving License', 'Passport', 'Other') NOT NULL DEFAULT 'Aadhaar',
        id_proof_number VARCHAR(60) DEFAULT NULL,
        status ENUM('checked_in', 'checked_out') NOT NULL DEFAULT 'checked_in',
        check_in_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        check_out_time DATETIME DEFAULT NULL,
        recorded_by INT DEFAULT NULL,
        notes VARCHAR(255) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_vis_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
        CONSTRAINT fk_vis_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_vis_student (student_id),
        INDEX idx_vis_status (status),
        INDEX idx_vis_checkin (check_in_time)
      ) ENGINE=InnoDB;
    `);

    // 8. Create mess_menus table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS mess_menus (
        id INT AUTO_INCREMENT PRIMARY KEY,
        day_of_week ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday') NOT NULL,
        meal_type ENUM('Breakfast', 'Lunch', 'Snacks', 'Dinner') NOT NULL,
        menu_items TEXT NOT NULL,
        updated_by INT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_mm_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
        UNIQUE KEY uq_day_meal (day_of_week, meal_type)
      ) ENGINE=InnoDB;
    `);

    // 9. Create mess_feedback table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS mess_feedback (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        menu_id INT DEFAULT NULL,
        meal_date DATE NOT NULL DEFAULT (CURRENT_DATE),
        meal_type ENUM('Breakfast', 'Lunch', 'Snacks', 'Dinner') NOT NULL DEFAULT 'Lunch',
        rating TINYINT NOT NULL,
        comments VARCHAR(255) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_mf_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
        CONSTRAINT fk_mf_menu FOREIGN KEY (menu_id) REFERENCES mess_menus(id) ON DELETE SET NULL,
        CONSTRAINT chk_mf_rating CHECK (rating BETWEEN 1 AND 5),
        INDEX idx_mf_date (meal_date)
      ) ENGINE=InnoDB;
    `);

    // 10. Create sos_alerts table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS sos_alerts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        triggered_by INT NOT NULL,
        student_id INT DEFAULT NULL,
        location VARCHAR(150) NOT NULL DEFAULT 'Hostel Campus',
        message VARCHAR(255) NOT NULL,
        severity ENUM('high', 'critical') NOT NULL DEFAULT 'critical',
        status ENUM('active', 'acknowledged', 'resolved') NOT NULL DEFAULT 'active',
        acknowledged_by INT DEFAULT NULL,
        acknowledged_at DATETIME DEFAULT NULL,
        resolved_by INT DEFAULT NULL,
        resolved_at DATETIME DEFAULT NULL,
        resolution_notes VARCHAR(255) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_sos_trigger FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_sos_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE SET NULL,
        CONSTRAINT fk_sos_ack FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL,
        CONSTRAINT fk_sos_res FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_sos_status (status),
        INDEX idx_sos_student (student_id)
      ) ENGINE=InnoDB;
    `);

    // --- IDEMPOTENT STARTER SEED FOR NEW TABLES ---
    const [uRows] = await conn.query('SELECT id, email, role FROM users');
    const uMap = {};
    uRows.forEach((u) => { uMap[u.email] = u.id; });
    const [sRows] = await conn.query('SELECT id, roll_number FROM student_profiles');
    const sMap = {};
    sRows.forEach((s) => { sMap[s.roll_number] = s.id; });

    const adminId = uMap['admin@hosteltqm.edu'];
    const wardenId = uMap['warden@hosteltqm.edu'];
    const securityId = uMap['security@hosteltqm.edu'];

    // Seed hostel_inventory
    const hiSeed = [
      ['LED Tube Lights (20W)', 'Electrical', 42, 'units', 15, 220, 'Block A Store', 'BrightSpark Electricals'],
      ['Ceiling Fans (1200mm)', 'Electrical', 6, 'units', 4, 1850, 'Main Store Room', 'BrightSpark Electricals'],
      ['Single Foam Mattresses', 'Bedding & Linen', 18, 'units', 5, 3200, 'Main Store Room', 'ComfortBed Co.'],
      ['Study Chairs', 'Furniture', 14, 'units', 5, 1400, 'Block B Store', 'CampusFurnish Ltd.'],
      ['Washbasin Angle Valves', 'Plumbing', 9, 'units', 10, 380, 'Plumbing Room', 'AquaFlow Hardware'],
      ['ABC Fire Extinguishers (4kg)', 'Safety Equipment', 12, 'units', 8, 1650, 'All Floors', 'SafeGuard Fire Systems'],
      ['Floor Disinfectant (5L Can)', 'Cleaning & Hygiene', 8, 'cans', 6, 480, 'Housekeeping Room', 'HygienePro Distributors'],
      ['Door Locks & Padlocks', 'General', 4, 'units', 6, 420, 'Main Store Room', 'SecureLock Traders']
    ];
    for (const [name, cat, qty, unit, reorder, cost, loc, sup] of hiSeed) {
      await conn.query(
        'INSERT IGNORE INTO hostel_inventory (item_name, category, quantity, unit, reorder_level, unit_cost, location, supplier_name, last_restocked_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_DATE, ?)',
        [name, cat, qty, unit, reorder, cost, loc, sup, adminId]
      );
    }

    const [[itCount]] = await conn.query('SELECT COUNT(*) AS cnt FROM inventory_transactions');
    if (itCount.cnt === 0) {
      const [hiItems] = await conn.query('SELECT id, item_name FROM hostel_inventory LIMIT 3');
      for (const item of hiItems) {
        await conn.query(
          "INSERT INTO inventory_transactions (inventory_scope, item_id, item_name, transaction_type, quantity, notes, recorded_by) VALUES ('hostel', ?, ?, 'addition', 10, 'Initial stock audit', ?)",
          [item.id, item.item_name, adminId]
        );
      }
      if (hiItems[0]) {
        await conn.query(
          "INSERT INTO inventory_transactions (inventory_scope, item_id, item_name, transaction_type, quantity, notes, recorded_by) VALUES ('hostel', ?, ?, 'usage', 2, 'Replaced in Block B corridor', ?)",
          [hiItems[0].id, hiItems[0].item_name, wardenId]
        );
      }
    }

    // Seed visitors
    const [[visCount]] = await conn.query('SELECT COUNT(*) AS cnt FROM visitors');
    if (visCount.cnt === 0 && sMap['TQM2026-001'] && sMap['TQM2026-002']) {
      await conn.query(
        `INSERT INTO visitors (student_id, visitor_name, visitor_phone, relationship, purpose, id_proof_type, id_proof_number, status, check_in_time, check_out_time, recorded_by, notes)
         VALUES
         (?, 'Mr. Mahesh Sharma', '9810044001', 'Father', 'Dropping winter clothes & books', 'Aadhaar', 'XXXX-XXXX-4521', 'checked_out', '2026-12-10 10:30:00', '2026-12-10 12:15:00', ?, 'Verified at Main Gate'),
         (?, 'Mrs. Kavita Patel', '9810044002', 'Mother', 'Weekend student visit', 'Aadhaar', 'XXXX-XXXX-8812', 'checked_in', NOW(), NULL, ?, 'Waiting in visitor lounge'),
         (?, 'Arjun Malhotra', '9810099887', 'Brother', 'Delivering laptop charger', 'Driving License', 'DL-04-2021-8891', 'checked_out', '2026-12-11 16:00:00', '2026-12-11 16:40:00', ?, 'Entry pass returned')`,
        [sMap['TQM2026-001'], securityId, sMap['TQM2026-002'], securityId, sMap['TQM2026-007'] || sMap['TQM2026-001'], securityId]
      );
    }

    // Seed weekly mess_menus
    const menuSeed = [
      ['Monday', 'Breakfast', 'Poha, Boiled Eggs / Banana, Tea & Coffee'],
      ['Monday', 'Lunch', 'Rajma Chawal, Chapati, Jeera Aloo, Curd, Salad'],
      ['Monday', 'Dinner', 'Dal Tadka, Paneer Butter Masala, Rice, Roti'],
      ['Tuesday', 'Breakfast', 'Idli Sambhar, Coconut Chutney, Milk & Tea'],
      ['Tuesday', 'Lunch', 'Chole, Pulao, Puri, Boondi Raita, Onion Salad'],
      ['Tuesday', 'Dinner', 'Mix Veg Curry, Dal Fry, Steamed Rice, Chapati'],
      ['Wednesday', 'Breakfast', 'Aloo Paratha, Curd, Pickle, Tea & Coffee'],
      ['Wednesday', 'Lunch', 'Kadhi Pakora, Jeera Rice, Aloo Gobhi, Roti'],
      ['Wednesday', 'Dinner', 'Shahi Paneer / Egg Curry, Dal, Rice, Roti, Gulab Jamun'],
      ['Thursday', 'Breakfast', 'Upma, Sprouts Chaat, Milk & Tea'],
      ['Thursday', 'Lunch', 'Dal Makhani, Veg Biryani, Raita, Papad'],
      ['Thursday', 'Dinner', 'Bhindi Masala, Yellow Dal, Rice, Chapati'],
      ['Friday', 'Breakfast', 'Masala Dosa, Sambhar, Chutney, Coffee'],
      ['Friday', 'Lunch', 'Soya Matar, Dal Fry, Rice, Chapati, Salad'],
      ['Friday', 'Dinner', 'Palak Paneer, Jeera Rice, Roti, Kheer'],
      ['Saturday', 'Breakfast', 'Bread Toast, Omelette / Jam, Cornflakes, Milk'],
      ['Saturday', 'Lunch', 'Chana Dal, Veg Pulao, Aloo Matar, Curd'],
      ['Saturday', 'Dinner', 'Special Khichdi, Kadhi, Begun Bhaja, Pickle'],
      ['Sunday', 'Breakfast', 'Chole Bhature, Lassi / Tea'],
      ['Sunday', 'Lunch', 'Festive Thali: Paneer Tikka, Dal Makhani, Pulao, Naan, Sweet'],
      ['Sunday', 'Dinner', 'Light Veg Soup, Pulao, Dal Tadka, Chapati']
    ];
    for (const [day, meal, items] of menuSeed) {
      await conn.query(
        'INSERT IGNORE INTO mess_menus (day_of_week, meal_type, menu_items, updated_by) VALUES (?, ?, ?, ?)',
        [day, meal, items, wardenId]
      );
    }

    // Seed mess_feedback
    const [[mfCount]] = await conn.query('SELECT COUNT(*) AS cnt FROM mess_feedback');
    if (mfCount.cnt === 0 && sMap['TQM2026-001']) {
      await conn.query(
        `INSERT INTO mess_feedback (student_id, meal_date, meal_type, rating, comments) VALUES
         (?, CURRENT_DATE, 'Breakfast', 5, 'Hot poha and fresh tea today!'),
         (?, CURRENT_DATE, 'Lunch', 4, 'Good portion size and tasty dal.'),
         (?, CURRENT_DATE, 'Dinner', 4, 'Chapati quality has improved significantly.')`,
        [sMap['TQM2026-001'], sMap['TQM2026-002'] || sMap['TQM2026-001'], sMap['TQM2026-005'] || sMap['TQM2026-001']]
      );
    }

    // Seed 2 maintenance requests in complaints table if none exist
    const [[maintCount]] = await conn.query("SELECT COUNT(*) AS cnt FROM complaints WHERE request_kind = 'maintenance'");
    if (maintCount.cnt === 0 && sMap['TQM2026-001']) {
      await conn.query(
        `INSERT INTO complaints (student_id, category, request_kind, asset_location, title, description, priority, status, assigned_to)
         VALUES
         (?, 'Electrical', 'maintenance', 'Block A - Room A-101', 'AC Filter Cleaning & Servicing', 'Scheduled cooling efficiency check needed before midterms.', 'medium', 'in_progress', ?),
         (?, 'Plumbing', 'maintenance', 'Block B - 1st Floor Washroom', 'Water Heater Thermostat Inspection', 'Geyser takes longer than usual to heat water in the morning.', 'high', 'open', ?)`,
        [sMap['TQM2026-001'], wardenId, sMap['TQM2026-002'] || sMap['TQM2026-001'], wardenId]
      );
    }

    // Seed 1 historical resolved SOS alert
    const [[sosCount]] = await conn.query('SELECT COUNT(*) AS cnt FROM sos_alerts');
    if (sosCount.cnt === 0 && uMap['student@hosteltqm.edu']) {
      await conn.query(
        `INSERT INTO sos_alerts (triggered_by, student_id, location, message, severity, status, acknowledged_by, acknowledged_at, resolved_by, resolved_at, resolution_notes)
         VALUES (?, ?, 'Block A - 1st Floor Corridor', 'Test medical assistance drill (Resolved)', 'high', 'resolved', ?, NOW(), ?, NOW(), 'Drill completed; first-aid kit verified.')`,
        [uMap['student@hosteltqm.edu'], sMap['TQM2026-001'], securityId, wardenId]
      );
    }

    console.log('v2 migration completed successfully!');
  } finally {
    await conn.end();
  }
}

migrateV2().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
