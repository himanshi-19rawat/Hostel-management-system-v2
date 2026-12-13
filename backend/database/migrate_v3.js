const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function migrateV3() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hostel_tqm_db',
    multipleStatements: true
  });

  try {
    console.log('Connected to MySQL. Running non-destructive v3 TQM migration...');

    // 1. Enhance complaints table for satisfaction rating, reopening, and resolution time tracking
    await conn.query(`
      ALTER TABLE complaints
        ADD COLUMN IF NOT EXISTS satisfaction_rating TINYINT DEFAULT NULL AFTER resolution_notes,
        ADD COLUMN IF NOT EXISTS satisfaction_comment VARCHAR(255) DEFAULT NULL AFTER satisfaction_rating,
        ADD COLUMN IF NOT EXISTS reopened_count INT NOT NULL DEFAULT 0 AFTER satisfaction_comment,
        ADD COLUMN IF NOT EXISTS reopened_at DATETIME DEFAULT NULL AFTER reopened_count,
        ADD COLUMN IF NOT EXISTS reopened_by INT DEFAULT NULL AFTER reopened_at,
        ADD COLUMN IF NOT EXISTS resolution_hours DECIMAL(10, 2) DEFAULT NULL AFTER resolved_at;
    `);

    // Backfill resolution_hours for resolved/closed complaints that have resolved_at
    await conn.query(`
      UPDATE complaints
      SET resolution_hours = GREATEST(0, ROUND(TIMESTAMPDIFF(MINUTE, created_at, resolved_at) / 60, 2))
      WHERE resolved_at IS NOT NULL AND resolution_hours IS NULL
    `);

    // 2. Create PDCA Improvement Tracker table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS pdca_improvements (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(180) NOT NULL,
        category VARCHAR(80) NOT NULL DEFAULT 'General',
        phase ENUM('plan', 'do', 'check', 'act', 'standardized') NOT NULL DEFAULT 'plan',
        -- PLAN
        problem_statement TEXT NOT NULL,
        objective TEXT NOT NULL,
        target_value VARCHAR(120) NOT NULL,
        responsible_person VARCHAR(120) NOT NULL,
        deadline DATE NOT NULL,
        -- DO
        actions_taken TEXT DEFAULT NULL,
        implementation_date DATE DEFAULT NULL,
        progress_pct TINYINT NOT NULL DEFAULT 0,
        -- CHECK
        before_measurement DECIMAL(10, 2) DEFAULT NULL,
        after_measurement DECIMAL(10, 2) DEFAULT NULL,
        measurement_unit VARCHAR(40) DEFAULT NULL,
        improvement_pct DECIMAL(10, 2) DEFAULT NULL,
        target_met TINYINT(1) DEFAULT NULL,
        check_notes TEXT DEFAULT NULL,
        -- ACT
        corrective_actions TEXT DEFAULT NULL,
        is_standardized TINYINT(1) NOT NULL DEFAULT 0,
        standardized_at DATETIME DEFAULT NULL,
        -- Audit
        created_by INT DEFAULT NULL,
        updated_by INT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_pdca_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
        CONSTRAINT fk_pdca_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_pdca_phase (phase),
        INDEX idx_pdca_category (category)
      ) ENGINE=InnoDB;
    `);

    // Seed starter PDCA cycles idempotently (preserving existing rows)
    const [[adminUser]] = await conn.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    const adminId = adminUser?.id || null;

    const [[pdcaCount]] = await conn.query('SELECT COUNT(*) AS cnt FROM pdca_improvements');
    if (pdcaCount.cnt === 0) {
      await conn.query(
        `INSERT INTO pdca_improvements
          (title, category, phase, problem_statement, objective, target_value, responsible_person, deadline,
           actions_taken, implementation_date, progress_pct,
           before_measurement, after_measurement, measurement_unit, improvement_pct, target_met, check_notes,
           corrective_actions, is_standardized, standardized_at, created_by, updated_by)
         VALUES
          ('Reduce Wi-Fi Complaint Resolution Time', 'Wi-Fi & Internet', 'standardized',
           'Average Wi-Fi downtime complaints in Block A took over 36 hours to resolve during evening peak hours.',
           'Upgrade access point firmware and define an SLA escalation workflow for IT support.',
           'Under 8 hours average resolution time', 'Prof. Sunita Nair (Head Warden)', '2026-12-20',
           'Scheduled firmware updates across Block A routers and deployed spare mesh repeater.', '2026-12-08', 100,
           36.00, 6.50, 'hours', 81.94, 1, 'Measured over 2 weeks post-update; evening drops reduced drastically.',
           'Standardized monthly router health check SOP with IT team.', 1, NOW(), ?, ?),
          ('Improve Plumbing Maintenance Turnaround', 'Plumbing', 'do',
           'Leaking taps and low water pressure account for a significant share of open hostel complaints.',
           'Conduct preventive inspection of washrooms on 1st floor of Blocks A and B.',
           'Reduce open plumbing complaints by 50%', 'Dr. Arvind Menon (Normal Warden)', '2026-12-28',
           'Inventory stocked with spare angle valves; Block A inspection completed.', '2026-12-11', 55,
           12.00, NULL, 'complaints/mo', NULL, NULL, NULL,
           NULL, 0, NULL, ?, ?)`,
        [adminId, adminId, adminId, adminId]
      );
    }

    console.log('v3 TQM migration completed successfully!');
  } finally {
    await conn.end();
  }
}

migrateV3().catch((err) => {
  console.error('v3 migration failed:', err);
  process.exit(1);
});
