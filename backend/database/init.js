const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function initDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });

  try {
    console.log('Connected to MySQL server. Running schema.sql...');
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await connection.query(schemaSql);
    console.log('Schema created successfully.');

    const dbName = process.env.DB_NAME || 'hostel_tqm_db';
    await connection.query(`USE \`${dbName}\``);

    const passwordHash = await bcrypt.hash('Password@123', 10);

    // 1. Insert Users for all 5 roles
    const usersData = [
      ['Dr. Rajesh Verma', 'admin@hosteltqm.edu', passwordHash, 'admin', '+91-9810011001', 1],
      ['Prof. Sunita Nair', 'warden@hosteltqm.edu', passwordHash, 'warden', '+91-9810022002', 1],
      ['Aarav Sharma', 'student@hosteltqm.edu', passwordHash, 'student', '+91-9810033001', 1],
      ['Priya Patel', 'priya.student@hosteltqm.edu', passwordHash, 'student', '+91-9810033002', 1],
      ['Rohan Kulkarni', 'rohan.student@hosteltqm.edu', passwordHash, 'student', '+91-9810033003', 1],
      ['Sneha Reddy', 'sneha.student@hosteltqm.edu', passwordHash, 'student', '+91-9810033004', 1],
      ['Vikram Singh', 'vikram.student@hosteltqm.edu', passwordHash, 'student', '+91-9810033005', 1],
      ['Ananya Iyer', 'ananya.student@hosteltqm.edu', passwordHash, 'student', '+91-9810033006', 1],
      ['Mr. Mahesh Sharma', 'parent@hosteltqm.edu', passwordHash, 'parent', '+91-9810044001', 1],
      ['Mrs. Kavita Patel', 'kavita.parent@hosteltqm.edu', passwordHash, 'parent', '+91-9810044002', 1],
      ['Ramesh Yadav', 'security@hosteltqm.edu', passwordHash, 'security', '+91-9810055001', 1],
      ['Suresh Rana', 'suresh.security@hosteltqm.edu', passwordHash, 'security', '+91-9810055002', 1]
    ];

    for (const u of usersData) {
      await connection.query(
        'INSERT INTO users (full_name, email, password_hash, role, phone, is_active) VALUES (?, ?, ?, ?, ?, ?)',
        u
      );
    }

    const [userRows] = await connection.query('SELECT id, email, role FROM users');
    const userMap = {};
    userRows.forEach(r => { userMap[r.email] = r.id; });

    // 2. Insert Student Profiles
    const studentsData = [
      [userMap['student@hosteltqm.edu'], 'TQM2026-001', 'Computer Science', 3, '2004-05-14', 'Male', 'O+', '+91-9810044001', '42 MG Road, Jaipur, Rajasthan', 'inside', '2024-08-01'],
      [userMap['priya.student@hosteltqm.edu'], 'TQM2026-002', 'Electronics & Comm.', 2, '2005-09-21', 'Female', 'A+', '+91-9810044002', '18 Satellite Rd, Ahmedabad, Gujarat', 'inside', '2025-08-01'],
      [userMap['rohan.student@hosteltqm.edu'], 'TQM2026-003', 'Mechanical Engg.', 4, '2003-11-03', 'Male', 'B+', '+91-9822011223', '9 FC Road, Pune, Maharashtra', 'outside', '2023-08-01'],
      [userMap['sneha.student@hosteltqm.edu'], 'TQM2026-004', 'Information Tech.', 2, '2005-03-17', 'Female', 'AB+', '+91-9849011224', '14 Banjara Hills, Hyderabad', 'on_leave', '2025-08-01'],
      [userMap['vikram.student@hosteltqm.edu'], 'TQM2026-005', 'Civil Engineering', 1, '2006-07-08', 'Male', 'O-', '+91-9811011225', '77 Sector 15, Chandigarh', 'inside', '2026-08-01'],
      [userMap['ananya.student@hosteltqm.edu'], 'TQM2026-006', 'Computer Science', 3, '2004-12-29', 'Female', 'B-', '+91-9840011226', '25 Adyar, Chennai, Tamil Nadu', 'inside', '2024-08-01']
    ];

    for (const s of studentsData) {
      await connection.query(
        `INSERT INTO student_profiles (user_id, roll_number, department, year_of_study, date_of_birth, gender, blood_group, emergency_contact, home_address, presence_status, admission_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        s
      );
    }

    const [studentRows] = await connection.query('SELECT id, roll_number FROM student_profiles');
    const studentMap = {};
    studentRows.forEach(s => { studentMap[s.roll_number] = s.id; });

    // 3. Parent-Student Links
    await connection.query(
      'INSERT INTO parent_student_links (parent_user_id, student_id, relationship, is_primary) VALUES (?, ?, ?, ?)',
      [userMap['parent@hosteltqm.edu'], studentMap['TQM2026-001'], 'Father', 1]
    );
    await connection.query(
      'INSERT INTO parent_student_links (parent_user_id, student_id, relationship, is_primary) VALUES (?, ?, ?, ?)',
      [userMap['kavita.parent@hosteltqm.edu'], studentMap['TQM2026-002'], 'Mother', 1]
    );

    // 4. Rooms
    const roomsData = [
      ['A-101', 'Block A', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Fan, Wi-Fi', 'full'],
      ['A-102', 'Block A', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Fan, Wi-Fi', 'available'],
      ['A-201', 'Block A', 2, 'Single', 1, 7500.00, 'Bed, Study Table, AC, Attached Bath, Wi-Fi', 'full'],
      ['B-101', 'Block B', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Fan, Wi-Fi', 'full'],
      ['B-102', 'Block B', 1, 'Triple', 3, 4500.00, 'Bed, Study Table, Locker, Fan, Wi-Fi', 'available'],
      ['B-202', 'Block B', 2, 'Double', 2, 6000.00, 'Bed, Study Table, Cooler, Wi-Fi', 'maintenance']
    ];

    for (const r of roomsData) {
      await connection.query(
        'INSERT INTO rooms (room_number, block_name, floor_number, room_type, capacity, monthly_fee, amenities, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        r
      );
    }

    const [roomRows] = await connection.query('SELECT id, room_number FROM rooms');
    const roomMap = {};
    roomRows.forEach(r => { roomMap[r.room_number] = r.id; });

    // 5. Room Allocations
    const allocations = [
      [roomMap['A-101'], studentMap['TQM2026-001'], 'A-101-B1', '2026-08-01', 'active', userMap['admin@hosteltqm.edu']],
      [roomMap['A-101'], studentMap['TQM2026-003'], 'A-101-B2', '2026-08-01', 'active', userMap['admin@hosteltqm.edu']],
      [roomMap['A-201'], studentMap['TQM2026-005'], 'A-201-B1', '2026-08-01', 'active', userMap['admin@hosteltqm.edu']],
      [roomMap['B-101'], studentMap['TQM2026-002'], 'B-101-B1', '2026-08-01', 'active', userMap['admin@hosteltqm.edu']],
      [roomMap['B-101'], studentMap['TQM2026-004'], 'B-101-B2', '2026-08-01', 'active', userMap['admin@hosteltqm.edu']],
      [roomMap['B-102'], studentMap['TQM2026-006'], 'B-102-B1', '2026-08-01', 'active', userMap['admin@hosteltqm.edu']]
    ];

    for (const a of allocations) {
      await connection.query(
        'INSERT INTO room_allocations (room_id, student_id, bed_number, allocated_date, status, allocated_by) VALUES (?, ?, ?, ?, ?, ?)',
        a
      );
    }

    // 6. Attendance (last 5 days)
    const today = new Date();
    const formatDate = (d) => d.toISOString().split('T')[0];
    for (let offset = 4; offset >= 0; offset--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - offset);
      const dateStr = formatDate(dt);
      const statuses = [
        ['TQM2026-001', offset === 2 ? 'late' : 'present'],
        ['TQM2026-002', 'present'],
        ['TQM2026-003', offset === 0 ? 'absent' : 'present'],
        ['TQM2026-004', 'on_leave'],
        ['TQM2026-005', 'present'],
        ['TQM2026-006', offset === 3 ? 'absent' : 'present']
      ];
      for (const [roll, st] of statuses) {
        await connection.query(
          'INSERT INTO student_attendance (student_id, attendance_date, status, marked_by) VALUES (?, ?, ?, ?)',
          [studentMap[roll], dateStr, st, userMap['warden@hosteltqm.edu']]
        );
      }
    }

    // 7. Fee Records & Payments
    const feesData = [
      [studentMap['TQM2026-001'], 'INV-2026-1001', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Monthly room rent for Block A-101', userMap['warden@hosteltqm.edu']],
      [studentMap['TQM2026-001'], 'INV-2026-1002', 'Mess Fee', 'December 2026', 3200.00, 1500.00, '2026-12-15', 'partial', 'Monthly mess charges (part payment received)', userMap['warden@hosteltqm.edu']],
      [studentMap['TQM2026-002'], 'INV-2026-1003', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Monthly room rent for Block B-101', userMap['warden@hosteltqm.edu']],
      [studentMap['TQM2026-003'], 'INV-2026-1004', 'Hostel Rent', 'December 2026', 5500.00, 0.00, '2026-12-05', 'overdue', 'Monthly room rent - payment overdue', userMap['warden@hosteltqm.edu']],
      [studentMap['TQM2026-004'], 'INV-2026-1005', 'Mess Fee', 'December 2026', 3200.00, 0.00, '2026-12-20', 'pending', 'Monthly mess charges', userMap['warden@hosteltqm.edu']],
      [studentMap['TQM2026-005'], 'INV-2026-1006', 'Hostel Rent', 'December 2026', 7500.00, 7500.00, '2026-12-05', 'paid', 'Single AC room rent', userMap['warden@hosteltqm.edu']]
    ];

    for (const f of feesData) {
      await connection.query(
        `INSERT INTO fee_records (student_id, invoice_number, fee_type, billing_month, amount_due, amount_paid, due_date, status, description, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        f
      );
    }

    const [feeRows] = await connection.query('SELECT id, invoice_number, student_id, amount_paid FROM fee_records WHERE amount_paid > 0');
    for (const fr of feeRows) {
      await connection.query(
        'INSERT INTO fee_payments (fee_record_id, student_id, amount, payment_method, transaction_ref, recorded_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [fr.id, fr.student_id, fr.amount_paid, 'UPI', `TXN-${fr.invoice_number}`, userMap['warden@hosteltqm.edu'], 'Initial seeded payment']
      );
    }

    // 8. Leave / Outpass Requests
    const requestsData = [
      [studentMap['TQM2026-001'], 'Outpass', 'Project hardware purchase at Electronics Market', 'City Center Market', '2026-12-12 14:00:00', '2026-12-12 19:00:00', 'approved', userMap['warden@hosteltqm.edu'], 'Approved. Return before 7 PM.', '2026-12-11 10:00:00'],
      [studentMap['TQM2026-001'], 'Home Leave', 'Attending sister wedding ceremony', 'Jaipur, Rajasthan', '2026-12-18 08:00:00', '2026-12-21 20:00:00', 'pending', null, null, null],
      [studentMap['TQM2026-004'], 'Medical Leave', 'Dental checkup and recovery at home', 'Hyderabad', '2026-12-10 09:00:00', '2026-12-13 18:00:00', 'approved', userMap['warden@hosteltqm.edu'], 'Approved on medical grounds.', '2026-12-09 16:30:00'],
      [studentMap['TQM2026-002'], 'Outpass', 'University tech fest rehearsal', 'Main Auditorium', '2026-12-11 16:00:00', '2026-12-11 21:00:00', 'pending', null, null, null]
    ];

    for (const req of requestsData) {
      await connection.query(
        `INSERT INTO student_requests (student_id, request_type, reason, destination, from_datetime, to_datetime, status, reviewed_by, review_notes, reviewed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        req
      );
    }

    // 9. Gate Logs
    const gateData = [
      [studentMap['TQM2026-001'], 'exit', 'Main Gate', 'Morning Library Visit', null, userMap['security@hosteltqm.edu'], '2026-12-11 08:45:00', 'ID verified'],
      [studentMap['TQM2026-001'], 'entry', 'Main Gate', 'Returned from Library', null, userMap['security@hosteltqm.edu'], '2026-12-11 12:30:00', 'Checked in on time'],
      [studentMap['TQM2026-003'], 'exit', 'Main Gate', 'Local market errand', null, userMap['security@hosteltqm.edu'], '2026-12-11 13:15:00', 'Student outside campus'],
      [studentMap['TQM2026-002'], 'entry', 'North Gate', 'Returned from Lab', null, userMap['suresh.security@hosteltqm.edu'], '2026-12-11 14:10:00', 'ID card scanned']
    ];

    for (const g of gateData) {
      await connection.query(
        'INSERT INTO gate_logs (student_id, action_type, checkpoint_name, purpose, outpass_id, recorded_by, log_time, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        g
      );
    }

    // 10. Mess Inventory
    const messData = [
      ['Basmati Rice', 'Grains & Pulses', 145.00, 'kg', 50.00, 75.00, 'AgroFresh Traders', '2026-12-05', userMap['warden@hosteltqm.edu']],
      ['Toor Dal', 'Grains & Pulses', 22.00, 'kg', 30.00, 120.00, 'AgroFresh Traders', '2026-12-01', userMap['warden@hosteltqm.edu']],
      ['Fresh Milk', 'Dairy', 45.00, 'liters', 25.00, 58.00, 'Amul Dairy Depot', '2026-12-11', userMap['warden@hosteltqm.edu']],
      ['Cooking Oil (Sunflower)', 'Spices & Oil', 14.00, 'liters', 20.00, 145.00, 'Metro Wholesale', '2026-12-02', userMap['warden@hosteltqm.edu']],
      ['Potatoes & Onions', 'Vegetables & Fruits', 85.00, 'kg', 30.00, 35.00, 'Local Mandi Co-op', '2026-12-10', userMap['warden@hosteltqm.edu']],
      ['LPG Commercial Cylinders', 'Fuel & Supplies', 4.00, 'units', 5.00, 1850.00, 'Bharat Gas Agency', '2026-12-04', userMap['warden@hosteltqm.edu']]
    ];

    for (const m of messData) {
      await connection.query(
        'INSERT INTO mess_inventory (item_name, category, quantity, unit, reorder_level, unit_cost, supplier_name, last_restocked_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        m
      );
    }

    // 11. Complaints
    const complaintsData = [
      [studentMap['TQM2026-001'], 'Wi-Fi & Internet', 'Slow Wi-Fi on Block A 1st Floor', 'Bandwidth drops below 2 Mbps after 8 PM in room A-101.', 'high', 'in_progress', 'Router firmware update scheduled by IT team.', userMap['warden@hosteltqm.edu'], null],
      [studentMap['TQM2026-002'], 'Plumbing', 'Leaking tap in B-101 washroom', 'The cold water tap drips continuously.', 'medium', 'open', null, userMap['warden@hosteltqm.edu'], null],
      [studentMap['TQM2026-005'], 'Electrical', 'Study lamp socket loose', 'Power socket near study desk sparks occasionally.', 'urgent', 'resolved', 'Socket replaced and tested by hostel electrician.', userMap['warden@hosteltqm.edu'], '2026-12-10 15:20:00'],
      [studentMap['TQM2026-006'], 'Mess Quality', 'Dinner chapatis served cold', 'Chapati warmer was not working during second batch.', 'low', 'closed', 'Warmer thermostat repaired; quality check added.', userMap['warden@hosteltqm.edu'], '2026-12-09 11:00:00']
    ];

    for (const c of complaintsData) {
      await connection.query(
        'INSERT INTO complaints (student_id, category, title, description, priority, status, resolution_notes, assigned_to, resolved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        c
      );
    }

    // 12. Notices & Calendar Events
    const noticesData = [
      ['TQM Hostel Quality Audit & Student Survey', 'All residents are requested to submit their monthly service quality ratings in the TQM Feedback module before Dec 20.', 'General', 'all', '2026-12-20', 1, userMap['admin@hosteltqm.edu']],
      ['Winter Curfew Timing Reminder', 'Main gate closes strictly at 10:00 PM. Students returning late must have an approved Late Entry outpass.', 'Urgent', 'students', '2026-12-12', 1, userMap['warden@hosteltqm.edu']],
      ['Annual Hostel Cultural & Sports Evening', 'Join us at the Central Lawn for inter-block badminton, chess, and dinner.', 'Event', 'all', '2026-12-19', 0, userMap['warden@hosteltqm.edu']],
      ['December Fee Payment Deadline', 'Kindly clear pending December hostel and mess dues by Dec 15 to avoid late fee charges.', 'Fee', 'students', '2026-12-15', 0, userMap['warden@hosteltqm.edu']]
    ];

    for (const n of noticesData) {
      await connection.query(
        'INSERT INTO notices (title, content, category, target_audience, event_date, is_pinned, posted_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        n
      );
    }

    // 13. Hostel Settings
    const settingsData = [
      ['hostel_name', 'TQM Q03 Scholars Residency', 'Official name of the hostel'],
      ['curfew_time', '22:00', 'Daily gate closing / curfew time (24h format)'],
      ['mess_breakfast_time', '07:30', 'Morning breakfast start time (24h format)'],
      ['mess_lunch_time', '12:30 - 14:00', 'Afternoon lunch timings'],
      ['mess_dinner_time', '19:30 - 21:00', 'Evening dinner timings'],
      ['late_fee_per_day', '50', 'Late fee penalty in INR per day after due date'],
      ['emergency_helpline', '9876500112', '24x7 Hostel Emergency Helpline (10 digits)'],
      ['tqm_target_satisfaction', '4.5', 'TQM Target Quality Score out of 5.0']
    ];

    for (const st of settingsData) {
      await connection.query(
        'INSERT INTO hostel_settings (setting_key, setting_value, description, updated_by) VALUES (?, ?, ?, ?)',
        [...st, userMap['admin@hosteltqm.edu']]
      );
    }

    // 14. TQM Feedback
    const feedbackData = [
      [userMap['student@hosteltqm.edu'], 'Room & Facilities', 5, 'Clean rooms and prompt maintenance support.', 'Add extra study chairs in common room.'],
      [userMap['priya.student@hosteltqm.edu'], 'Mess & Dining', 4, 'Hygienic kitchen and good breakfast variety.', 'Include more seasonal fruits at dinner.'],
      [userMap['parent@hosteltqm.edu'], 'Security & Gate', 5, 'Real-time gate entry/exit visibility gives great peace of mind.', 'Keep SMS/portal alerts active.'],
      [userMap['vikram.student@hosteltqm.edu'], 'Maintenance & Hygiene', 5, 'Electrical complaint was resolved within 4 hours!', 'Continue fast SLA tracking.'],
      [userMap['ananya.student@hosteltqm.edu'], 'Administration & Support', 4, 'Online outpass approval is very smooth and transparent.', 'Add weekend shuttle schedule to notices.']
    ];

    for (const fb of feedbackData) {
      await connection.query(
        'INSERT INTO tqm_feedback (user_id, service_area, rating, comments, improvement_suggestion) VALUES (?, ?, ?, ?, ?)',
        fb
      );
    }

    console.log('Seed data inserted successfully!');
  } finally {
    await connection.end();
  }
}

initDatabase().catch((err) => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});
