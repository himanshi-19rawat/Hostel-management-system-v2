const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function seedDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hostel_tqm_db'
  });

  try {
    console.log('Connected to MySQL. Running idempotent demo seed...');
    const passwordHash = await bcrypt.hash('Password@123', 10);

    // 1. Users (Preserves all 5 core demo accounts & existing users via INSERT IGNORE)
    const usersData = [
      ['Dr. Rajesh Verma', 'admin@hosteltqm.edu', passwordHash, 'admin', '9810011001', 1],
      ['Prof. Sunita Nair', 'warden@hosteltqm.edu', passwordHash, 'warden', '9810022002', 1],
      ['Dr. Arvind Menon', 'warden2@hosteltqm.edu', passwordHash, 'warden', '9810022003', 1],
      ['Aarav Sharma', 'student@hosteltqm.edu', passwordHash, 'student', '9810033001', 1],
      ['Priya Patel', 'priya.student@hosteltqm.edu', passwordHash, 'student', '9810033002', 1],
      ['Rohan Kulkarni', 'rohan.student@hosteltqm.edu', passwordHash, 'student', '9810033003', 1],
      ['Sneha Reddy', 'sneha.student@hosteltqm.edu', passwordHash, 'student', '9810033004', 1],
      ['Vikram Singh', 'vikram.student@hosteltqm.edu', passwordHash, 'student', '9810033005', 1],
      ['Ananya Iyer', 'ananya.student@hosteltqm.edu', passwordHash, 'student', '9810033006', 1],
      ['Kabir Malhotra', 'kabir.student@hosteltqm.edu', passwordHash, 'student', '9810033007', 1],
      ['Meera Deshmukh', 'meera.student@hosteltqm.edu', passwordHash, 'student', '9810033008', 1],
      ['Aditya Joshi', 'aditya.student@hosteltqm.edu', passwordHash, 'student', '9810033009', 1],
      ['Diya Chatterjee', 'diya.student@hosteltqm.edu', passwordHash, 'student', '9810033010', 1],
      ['Siddharth Nair', 'siddharth.student@hosteltqm.edu', passwordHash, 'student', '9810033011', 1],
      ['Neha Gupta', 'neha.student@hosteltqm.edu', passwordHash, 'student', '9810033012', 1],
      ['Karan Bansal', 'karan.student@hosteltqm.edu', passwordHash, 'student', '9810033013', 1],
      ['Pooja Krishnan', 'pooja.student@hosteltqm.edu', passwordHash, 'student', '9810033014', 1],
      ['Rahul Verma', 'rahul.student@hosteltqm.edu', passwordHash, 'student', '9810033015', 1],
      ['Ishita Bose', 'ishita.student@hosteltqm.edu', passwordHash, 'student', '9810033016', 1],
      ['Mr. Mahesh Sharma', 'parent@hosteltqm.edu', passwordHash, 'parent', '9810044001', 1],
      ['Mrs. Kavita Patel', 'kavita.parent@hosteltqm.edu', passwordHash, 'parent', '9810044002', 1],
      ['Mr. Vivek Kulkarni', 'vivek.parent@hosteltqm.edu', passwordHash, 'parent', '9810044003', 1],
      ['Mrs. Lakshmi Reddy', 'lakshmi.parent@hosteltqm.edu', passwordHash, 'parent', '9810044004', 1],
      ['Mr. Harpreet Singh', 'harpreet.parent@hosteltqm.edu', passwordHash, 'parent', '9810044005', 1],
      ['Mrs. Padma Iyer', 'padma.parent@hosteltqm.edu', passwordHash, 'parent', '9810044006', 1],
      ['Mr. Deepak Malhotra', 'deepak.parent@hosteltqm.edu', passwordHash, 'parent', '9810044007', 1],
      ['Mrs. Sunanda Deshmukh', 'sunanda.parent@hosteltqm.edu', passwordHash, 'parent', '9810044008', 1],
      ['Mr. Prakash Joshi', 'prakash.parent@hosteltqm.edu', passwordHash, 'parent', '9810044009', 1],
      ['Mrs. Anjali Chatterjee', 'anjali.parent@hosteltqm.edu', passwordHash, 'parent', '9810044010', 1],
      ['Ramesh Yadav', 'security@hosteltqm.edu', passwordHash, 'security', '9810055001', 1],
      ['Suresh Rana', 'suresh.security@hosteltqm.edu', passwordHash, 'security', '9810055002', 1],
      ['Mahendra Chauhan', 'mahendra.security@hosteltqm.edu', passwordHash, 'security', '9810055003', 1]
    ];

    for (const u of usersData) {
      await connection.query(
        'INSERT IGNORE INTO users (full_name, email, password_hash, role, phone, is_active) VALUES (?, ?, ?, ?, ?, ?)',
        u
      );
    }

    const [userRows] = await connection.query('SELECT id, email FROM users');
    const userMap = {};
    userRows.forEach((r) => { userMap[r.email] = r.id; });

    // 2. Student Profiles (16 students)
    const studentsData = [
      ['student@hosteltqm.edu', 'TQM2026-001', 'Computer Science', 3, '2004-05-14', 'Male', 'O+', '9810044001', '42 MG Road, Jaipur, Rajasthan', 'inside', '2024-08-01'],
      ['priya.student@hosteltqm.edu', 'TQM2026-002', 'Electronics & Comm.', 2, '2005-09-21', 'Female', 'A+', '9810044002', '18 Satellite Rd, Ahmedabad, Gujarat', 'inside', '2025-08-01'],
      ['rohan.student@hosteltqm.edu', 'TQM2026-003', 'Mechanical Engg.', 4, '2003-11-03', 'Male', 'B+', '9810044003', '9 FC Road, Pune, Maharashtra', 'outside', '2023-08-01'],
      ['sneha.student@hosteltqm.edu', 'TQM2026-004', 'Information Tech.', 2, '2005-03-17', 'Female', 'AB+', '9810044004', '14 Banjara Hills, Hyderabad', 'on_leave', '2025-08-01'],
      ['vikram.student@hosteltqm.edu', 'TQM2026-005', 'Civil Engineering', 1, '2006-07-08', 'Male', 'O-', '9810044005', '77 Sector 15, Chandigarh', 'inside', '2026-08-01'],
      ['ananya.student@hosteltqm.edu', 'TQM2026-006', 'Computer Science', 3, '2004-12-29', 'Female', 'B-', '9810044006', '25 Adyar, Chennai, Tamil Nadu', 'inside', '2024-08-01'],
      ['kabir.student@hosteltqm.edu', 'TQM2026-007', 'Computer Science', 2, '2005-04-11', 'Male', 'A+', '9810044007', '12 Civil Lines, Delhi', 'inside', '2025-08-01'],
      ['meera.student@hosteltqm.edu', 'TQM2026-008', 'Biotechnology', 3, '2004-08-19', 'Female', 'O+', '9810044008', '55 Kothrud, Pune, Maharashtra', 'outside', '2024-08-01'],
      ['aditya.student@hosteltqm.edu', 'TQM2026-009', 'Electrical Engg.', 1, '2006-01-25', 'Male', 'B+', '9810044009', '33 Alkapuri, Vadodara, Gujarat', 'inside', '2026-08-01'],
      ['diya.student@hosteltqm.edu', 'TQM2026-010', 'Data Science', 2, '2005-06-30', 'Female', 'AB-', '9810044010', '88 Salt Lake, Kolkata, West Bengal', 'inside', '2025-08-01'],
      ['siddharth.student@hosteltqm.edu', 'TQM2026-011', 'Mechanical Engg.', 3, '2004-02-14', 'Male', 'A-', '9822011231', '19 Edappally, Kochi, Kerala', 'on_leave', '2024-08-01'],
      ['neha.student@hosteltqm.edu', 'TQM2026-012', 'Information Tech.', 4, '2003-10-05', 'Female', 'O+', '9822011232', '61 Gomti Nagar, Lucknow, UP', 'inside', '2023-08-01'],
      ['karan.student@hosteltqm.edu', 'TQM2026-013', 'Civil Engineering', 2, '2005-07-22', 'Male', 'B+', '9822011233', '44 Model Town, Ludhiana, Punjab', 'outside', '2025-08-01'],
      ['pooja.student@hosteltqm.edu', 'TQM2026-014', 'Electronics & Comm.', 1, '2006-03-09', 'Female', 'A+', '9822011234', '10 Indiranagar, Bengaluru', 'inside', '2026-08-01'],
      ['rahul.student@hosteltqm.edu', 'TQM2026-015', 'Data Science', 3, '2004-09-12', 'Male', 'O-', '9822011235', '28 Arera Colony, Bhopal, MP', 'inside', '2024-08-01'],
      ['ishita.student@hosteltqm.edu', 'TQM2026-016', 'Computer Science', 4, '2003-12-01', 'Female', 'AB+', '9822011236', '72 Boring Road, Patna, Bihar', 'inside', '2023-08-01']
    ];

    for (const s of studentsData) {
      const [email, ...rest] = s;
      await connection.query(
        `INSERT IGNORE INTO student_profiles (user_id, roll_number, department, year_of_study, date_of_birth, gender, blood_group, emergency_contact, home_address, presence_status, admission_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userMap[email], ...rest]
      );
    }

    const [studentRows] = await connection.query('SELECT id, roll_number, presence_status FROM student_profiles');
    const studentMap = {};
    studentRows.forEach((s) => { studentMap[s.roll_number] = s.id; });

    // 3. Parent-Student Links (10 distinct students linked; 15 total link records)
    const parentLinksData = [
      ['parent@hosteltqm.edu', 'TQM2026-001', 'Father', 1],
      ['kavita.parent@hosteltqm.edu', 'TQM2026-002', 'Mother', 1],
      ['vivek.parent@hosteltqm.edu', 'TQM2026-003', 'Father', 1],
      ['lakshmi.parent@hosteltqm.edu', 'TQM2026-004', 'Mother', 1],
      ['harpreet.parent@hosteltqm.edu', 'TQM2026-005', 'Father', 1],
      ['padma.parent@hosteltqm.edu', 'TQM2026-006', 'Mother', 1],
      ['deepak.parent@hosteltqm.edu', 'TQM2026-007', 'Father', 1],
      ['sunanda.parent@hosteltqm.edu', 'TQM2026-008', 'Mother', 1],
      ['prakash.parent@hosteltqm.edu', 'TQM2026-009', 'Father', 1],
      ['anjali.parent@hosteltqm.edu', 'TQM2026-010', 'Mother', 1],
      // Secondary guardian links (preserving 10 distinct students while giving 15 link records)
      ['kavita.parent@hosteltqm.edu', 'TQM2026-001', 'Guardian', 0],
      ['parent@hosteltqm.edu', 'TQM2026-003', 'Guardian', 0],
      ['vivek.parent@hosteltqm.edu', 'TQM2026-005', 'Guardian', 0],
      ['lakshmi.parent@hosteltqm.edu', 'TQM2026-006', 'Guardian', 0],
      ['padma.parent@hosteltqm.edu', 'TQM2026-004', 'Guardian', 0]
    ];

    for (const [pEmail, roll, rel, isPrimary] of parentLinksData) {
      await connection.query(
        'INSERT IGNORE INTO parent_student_links (parent_user_id, student_id, relationship, is_primary) VALUES (?, ?, ?, ?)',
        [userMap[pEmail], studentMap[roll], rel, isPrimary]
      );
    }

    // 4. Rooms (15 rooms)
    const roomsData = [
      ['A-101', 'Block A', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Fan, Wi-Fi', 'available'],
      ['A-102', 'Block A', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Fan, Wi-Fi', 'available'],
      ['A-103', 'Block A', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Fan, Wi-Fi', 'available'],
      ['A-104', 'Block A', 1, 'Triple', 3, 4500.00, 'Bed, Study Table, Locker, Fan, Wi-Fi', 'available'],
      ['A-105', 'Block A', 1, 'Single', 1, 7500.00, 'Bed, Study Table, AC, Attached Bath, Wi-Fi', 'available'],
      ['A-201', 'Block A', 2, 'Single', 1, 7500.00, 'Bed, Study Table, AC, Attached Bath, Wi-Fi', 'available'],
      ['A-202', 'Block A', 2, 'Double', 2, 6000.00, 'Bed, Study Table, Cooler, Wi-Fi', 'available'],
      ['A-203', 'Block A', 2, 'Double', 2, 6000.00, 'Bed, Study Table, Cooler, Wi-Fi', 'available'],
      ['B-101', 'Block B', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Fan, Wi-Fi', 'available'],
      ['B-102', 'Block B', 1, 'Triple', 3, 4500.00, 'Bed, Study Table, Locker, Fan, Wi-Fi', 'available'],
      ['B-103', 'Block B', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Wi-Fi', 'available'],
      ['B-104', 'Block B', 1, 'Double', 2, 5500.00, 'Bed, Study Table, Wardrobe, Wi-Fi', 'available'],
      ['B-201', 'Block B', 2, 'Triple', 3, 4800.00, 'Bed, Study Table, Locker, Wi-Fi', 'available'],
      ['B-202', 'Block B', 2, 'Double', 2, 6000.00, 'Bed, Study Table, Cooler, Wi-Fi', 'maintenance'],
      ['C-101', 'Block C', 1, 'Dormitory', 4, 3800.00, 'Bunk Bed, Locker, Study Desk, Wi-Fi', 'available']
    ];

    for (const r of roomsData) {
      await connection.query(
        'INSERT IGNORE INTO rooms (room_number, block_name, floor_number, room_type, capacity, monthly_fee, amenities, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        r
      );
    }

    const [roomRows] = await connection.query('SELECT id, room_number, capacity, status FROM rooms');
    const roomMap = {};
    roomRows.forEach((r) => { roomMap[r.room_number] = r; });

    // 5. Room Allocations (16 active allocations matching room capacity)
    const allocPlan = [
      ['A-101', 'TQM2026-001', 'A-101-B1'],
      ['A-101', 'TQM2026-003', 'A-101-B2'],
      ['A-201', 'TQM2026-005', 'A-201-B1'],
      ['B-101', 'TQM2026-002', 'B-101-B1'],
      ['B-101', 'TQM2026-004', 'B-101-B2'],
      ['B-102', 'TQM2026-006', 'B-102-B1'],
      ['A-102', 'TQM2026-007', 'A-102-B1'],
      ['A-102', 'TQM2026-009', 'A-102-B2'],
      ['A-103', 'TQM2026-011', 'A-103-B1'],
      ['A-103', 'TQM2026-013', 'A-103-B2'],
      ['A-104', 'TQM2026-015', 'A-104-B1'],
      ['B-102', 'TQM2026-008', 'B-102-B2'],
      ['B-102', 'TQM2026-010', 'B-102-B3'],
      ['B-103', 'TQM2026-012', 'B-103-B1'],
      ['B-103', 'TQM2026-014', 'B-103-B2'],
      ['B-104', 'TQM2026-016', 'B-104-B1']
    ];

    for (const [roomNum, roll, bedNum] of allocPlan) {
      const studentId = studentMap[roll];
      const room = roomMap[roomNum];
      const [existing] = await connection.query(
        "SELECT id FROM room_allocations WHERE student_id = ? AND status = 'active'",
        [studentId]
      );
      if (!existing.length && room) {
        const [[occ]] = await connection.query(
          "SELECT COUNT(*) AS cnt FROM room_allocations WHERE room_id = ? AND status = 'active'",
          [room.id]
        );
        if (occ.cnt < room.capacity) {
          await connection.query(
            "INSERT INTO room_allocations (room_id, student_id, bed_number, allocated_date, status, allocated_by) VALUES (?, ?, ?, '2026-08-01', 'active', ?)",
            [room.id, studentId, bedNum, userMap['admin@hosteltqm.edu']]
          );
        }
      }
    }

    // Sync room statuses with active occupancy
    for (const room of roomRows) {
      if (room.status === 'maintenance') continue;
      const [[occ]] = await connection.query(
        "SELECT COUNT(*) AS cnt FROM room_allocations WHERE room_id = ? AND status = 'active'",
        [room.id]
      );
      const nextStatus = occ.cnt >= room.capacity ? 'full' : 'available';
      await connection.query('UPDATE rooms SET status = ? WHERE id = ?', [nextStatus, room.id]);
    }

    // 6. Attendance (16 students x 3 dates = 48 records, idempotent via UNIQUE (student_id, attendance_date))
    const today = new Date();
    const fmtDate = (d) => d.toISOString().split('T')[0];
    for (let offset = 2; offset >= 0; offset--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - offset);
      const dateStr = fmtDate(dt);
      for (const s of studentRows) {
        let st = 'present';
        if (s.presence_status === 'on_leave') st = 'on_leave';
        else if (s.roll_number === 'TQM2026-003' && offset === 0) st = 'absent';
        else if (s.roll_number === 'TQM2026-007' && offset === 1) st = 'late';
        await connection.query(
          'INSERT IGNORE INTO student_attendance (student_id, attendance_date, status, marked_by) VALUES (?, ?, ?, ?)',
          [s.id, dateStr, st, userMap['warden@hosteltqm.edu']]
        );
      }
    }

    // 7. Fee Records (16 invoices) & Fee Payments (15+ payments)
    const feeInvoices = [
      ['TQM2026-001', 'INV-2026-1001', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Monthly room rent Block A-101'],
      ['TQM2026-001', 'INV-2026-1002', 'Mess Fee', 'December 2026', 3200.00, 1500.00, '2026-12-15', 'partial', 'Monthly mess charges (part payment)'],
      ['TQM2026-002', 'INV-2026-1003', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Monthly room rent Block B-101'],
      ['TQM2026-003', 'INV-2026-1004', 'Hostel Rent', 'December 2026', 5500.00, 0.00, '2026-12-05', 'overdue', 'Monthly room rent overdue'],
      ['TQM2026-004', 'INV-2026-1005', 'Mess Fee', 'December 2026', 3200.00, 0.00, '2026-12-20', 'pending', 'Monthly mess charges'],
      ['TQM2026-005', 'INV-2026-1006', 'Hostel Rent', 'December 2026', 7500.00, 7500.00, '2026-12-05', 'paid', 'Single AC room rent'],
      ['TQM2026-006', 'INV-2026-1007', 'Hostel Rent', 'December 2026', 4500.00, 4500.00, '2026-12-05', 'paid', 'Triple room rent Block B-102'],
      ['TQM2026-007', 'INV-2026-1008', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Double room rent Block A-102'],
      ['TQM2026-008', 'INV-2026-1009', 'Mess Fee', 'December 2026', 3200.00, 3200.00, '2026-12-10', 'paid', 'Monthly mess fee'],
      ['TQM2026-009', 'INV-2026-1010', 'Hostel Rent', 'December 2026', 5500.00, 3000.00, '2026-12-15', 'partial', 'Partial hostel rent paid'],
      ['TQM2026-010', 'INV-2026-1011', 'Hostel Rent', 'December 2026', 4500.00, 4500.00, '2026-12-05', 'paid', 'Triple room rent'],
      ['TQM2026-011', 'INV-2026-1012', 'Mess Fee', 'December 2026', 3200.00, 3200.00, '2026-12-10', 'paid', 'Monthly mess fee'],
      ['TQM2026-012', 'INV-2026-1013', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Double room rent'],
      ['TQM2026-013', 'INV-2026-1014', 'Maintenance', 'December 2026', 1200.00, 0.00, '2026-12-08', 'overdue', 'Annual maintenance charge'],
      ['TQM2026-014', 'INV-2026-1015', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Double room rent'],
      ['TQM2026-015', 'INV-2026-1016', 'Mess Fee', 'December 2026', 3200.00, 1600.00, '2026-12-18', 'partial', 'Half mess fee paid'],
      ['TQM2026-016', 'INV-2026-1017', 'Hostel Rent', 'December 2026', 5500.00, 5500.00, '2026-12-05', 'paid', 'Double room rent'],
      ['TQM2026-002', 'INV-2026-1018', 'Mess Fee', 'December 2026', 3200.00, 3200.00, '2026-12-10', 'paid', 'Monthly mess fee'],
      ['TQM2026-005', 'INV-2026-1019', 'Mess Fee', 'December 2026', 3200.00, 3200.00, '2026-12-10', 'paid', 'Monthly mess fee']
    ];

    for (const f of feeInvoices) {
      const [roll, inv, type, month, due, paid, dueDate, st, desc] = f;
      await connection.query(
        `INSERT IGNORE INTO fee_records (student_id, invoice_number, fee_type, billing_month, amount_due, amount_paid, due_date, status, description, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [studentMap[roll], inv, type, month, due, paid, dueDate, st, desc, userMap['warden@hosteltqm.edu']]
      );
    }

    const [paidFees] = await connection.query('SELECT id, invoice_number, student_id, amount_paid FROM fee_records WHERE amount_paid > 0');
    for (const fr of paidFees) {
      const txnRef = `TXN-${fr.invoice_number}`;
      const [existingPay] = await connection.query('SELECT id FROM fee_payments WHERE transaction_ref = ?', [txnRef]);
      if (!existingPay.length) {
        await connection.query(
          'INSERT INTO fee_payments (fee_record_id, student_id, amount, payment_method, transaction_ref, recorded_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [fr.id, fr.student_id, fr.amount_paid, 'UPI', txnRef, userMap['warden@hosteltqm.edu'], 'Seeded payment record']
        );
      }
    }

    // 8. Leave / Outpass Requests (16 records)
    const requestsData = [
      ['TQM2026-001', 'Outpass', 'Project hardware purchase at Electronics Market', 'City Center Market', '2026-12-12 14:00:00', '2026-12-12 19:00:00', 'approved', 'Approved. Return before 7 PM.'],
      ['TQM2026-001', 'Home Leave', 'Attending sister wedding ceremony', 'Jaipur, Rajasthan', '2026-12-18 08:00:00', '2026-12-21 20:00:00', 'pending', null],
      ['TQM2026-004', 'Medical Leave', 'Dental checkup and recovery at home', 'Hyderabad', '2026-12-10 09:00:00', '2026-12-13 18:00:00', 'approved', 'Approved on medical grounds.'],
      ['TQM2026-002', 'Outpass', 'University tech fest rehearsal', 'Main Auditorium', '2026-12-11 16:00:00', '2026-12-11 21:00:00', 'pending', null],
      ['TQM2026-003', 'Outpass', 'Internship interview downtown', 'Tech Park Phase 2', '2026-12-11 10:00:00', '2026-12-11 18:00:00', 'approved', 'Approved for placement interview.'],
      ['TQM2026-005', 'Late Entry', 'Robotics club workshop', 'Innovation Lab', '2026-12-12 19:00:00', '2026-12-12 23:00:00', 'approved', 'Late entry permitted till 11 PM.'],
      ['TQM2026-006', 'Home Leave', 'Weekend family visit', 'Chennai', '2026-12-19 07:00:00', '2026-12-21 20:00:00', 'pending', null],
      ['TQM2026-007', 'Outpass', 'Bank account KYC update', 'SBI University Branch', '2026-12-13 11:00:00', '2026-12-13 15:00:00', 'approved', 'Approved.'],
      ['TQM2026-008', 'Outpass', 'Bookstore & stationery purchase', 'MG Road Market', '2026-12-11 12:00:00', '2026-12-11 17:30:00', 'approved', 'Approved.'],
      ['TQM2026-009', 'Home Leave', 'Festival celebration', 'Vadodara', '2026-12-24 06:00:00', '2026-12-27 21:00:00', 'pending', null],
      ['TQM2026-010', 'Outpass', 'Concert at city stadium', 'City Stadium', '2026-12-14 18:00:00', '2026-12-15 01:00:00', 'rejected', 'Rejected due to late night curfew policy.'],
      ['TQM2026-011', 'Home Leave', 'Family function at home', 'Kochi, Kerala', '2026-12-09 08:00:00', '2026-12-13 20:00:00', 'approved', 'Approved by Warden.'],
      ['TQM2026-012', 'Medical Leave', 'Eye clinic appointment', 'City Eye Hospital', '2026-12-13 09:30:00', '2026-12-13 14:00:00', 'approved', 'Approved.'],
      ['TQM2026-013', 'Outpass', 'Sports equipment shopping', 'Sports Complex Mall', '2026-12-11 14:00:00', '2026-12-11 19:00:00', 'approved', 'Approved.'],
      ['TQM2026-014', 'Late Entry', 'Hackathon finals', 'CS Auditorium', '2026-12-15 20:00:00', '2026-12-15 23:30:00', 'pending', null],
      ['TQM2026-015', 'Outpass', 'Passport office appointment', 'PSK Center', '2026-12-16 09:00:00', '2026-12-16 15:00:00', 'rejected', 'Reschedule outside exam prep hours.']
    ];

    for (const [roll, type, reason, dest, fromDt, toDt, st, notes] of requestsData) {
      const sId = studentMap[roll];
      const [exists] = await connection.query(
        'SELECT id FROM student_requests WHERE student_id = ? AND from_datetime = ? AND request_type = ?',
        [sId, fromDt, type]
      );
      if (!exists.length) {
        await connection.query(
          `INSERT INTO student_requests (student_id, request_type, reason, destination, from_datetime, to_datetime, status, reviewed_by, review_notes, reviewed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [sId, type, reason, dest, fromDt, toDt, st, st === 'pending' ? null : userMap['warden@hosteltqm.edu'], notes, st === 'pending' ? null : '2026-12-11 10:00:00']
        );
      }
    }

    // 9. Gate Logs (18 logs, strictly agreeing with each student's current presence_status)
    const gateData = [
      ['TQM2026-001', 'exit', 'Main Gate', 'Morning Library Visit', '2026-12-11 08:45:00'],
      ['TQM2026-001', 'entry', 'Main Gate', 'Returned from Library', '2026-12-11 12:30:00'],
      ['TQM2026-002', 'exit', 'North Gate', 'Electronics Lab', '2026-12-11 09:00:00'],
      ['TQM2026-002', 'entry', 'North Gate', 'Returned from Lab', '2026-12-11 14:10:00'],
      ['TQM2026-003', 'exit', 'Main Gate', 'Internship interview downtown', '2026-12-11 13:15:00'],
      ['TQM2026-004', 'exit', 'Main Gate', 'Departed on Medical Leave', '2026-12-10 09:15:00'],
      ['TQM2026-005', 'entry', 'Main Gate', 'Returned from Workshop', '2026-12-11 11:20:00'],
      ['TQM2026-006', 'entry', 'Hostel Block A', 'Morning Walk Check-in', '2026-12-11 07:45:00'],
      ['TQM2026-007', 'exit', 'Main Gate', 'Bank visit', '2026-12-11 10:00:00'],
      ['TQM2026-007', 'entry', 'Main Gate', 'Returned from Bank', '2026-12-11 13:45:00'],
      ['TQM2026-008', 'exit', 'Main Gate', 'Bookstore & stationery purchase', '2026-12-11 12:15:00'],
      ['TQM2026-009', 'entry', 'North Gate', 'Returned from Lecture Hall', '2026-12-11 15:00:00'],
      ['TQM2026-010', 'entry', 'Main Gate', 'Returned from Campus Cafe', '2026-12-11 14:30:00'],
      ['TQM2026-011', 'exit', 'Main Gate', 'Departed on Home Leave', '2026-12-09 08:30:00'],
      ['TQM2026-012', 'entry', 'North Gate', 'Returned from Library', '2026-12-11 15:20:00'],
      ['TQM2026-013', 'exit', 'Main Gate', 'Sports equipment shopping', '2026-12-11 14:05:00'],
      ['TQM2026-014', 'entry', 'Main Gate', 'Returned from Lab', '2026-12-11 15:10:00'],
      ['TQM2026-015', 'entry', 'North Gate', 'Returned from Sports Ground', '2026-12-11 15:30:00']
    ];

    for (const [roll, action, checkpoint, purpose, logTime] of gateData) {
      const sId = studentMap[roll];
      const [exists] = await connection.query(
        'SELECT id FROM gate_logs WHERE student_id = ? AND log_time = ?',
        [sId, logTime]
      );
      if (!exists.length) {
        await connection.query(
          'INSERT INTO gate_logs (student_id, action_type, checkpoint_name, purpose, recorded_by, log_time, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [sId, action, checkpoint, purpose, userMap['security@hosteltqm.edu'], logTime, 'Verified ID card']
        );
      }
    }

    // 10. Mess Inventory (15 items)
    const messData = [
      ['Basmati Rice', 'Grains & Pulses', 145.00, 'kg', 50.00, 75.00, 'AgroFresh Traders'],
      ['Toor Dal', 'Grains & Pulses', 22.00, 'kg', 30.00, 120.00, 'AgroFresh Traders'],
      ['Fresh Milk', 'Dairy', 45.00, 'liters', 25.00, 58.00, 'Amul Dairy Depot'],
      ['Cooking Oil (Sunflower)', 'Spices & Oil', 14.00, 'liters', 20.00, 145.00, 'Metro Wholesale'],
      ['Potatoes & Onions', 'Vegetables & Fruits', 85.00, 'kg', 30.00, 35.00, 'Local Mandi Co-op'],
      ['LPG Commercial Cylinders', 'Fuel & Supplies', 4.00, 'units', 5.00, 1850.00, 'Bharat Gas Agency'],
      ['Wheat Flour (Atta)', 'Grains & Pulses', 180.00, 'kg', 60.00, 42.00, 'AgroFresh Traders'],
      ['Paneer (Cottage Cheese)', 'Dairy', 18.00, 'kg', 10.00, 340.00, 'Amul Dairy Depot'],
      ['Curd / Yogurt', 'Dairy', 30.00, 'kg', 15.00, 65.00, 'Amul Dairy Depot'],
      ['Seasonal Fruits (Bananas/Apples)', 'Vegetables & Fruits', 40.00, 'kg', 20.00, 80.00, 'Local Mandi Co-op'],
      ['Turmeric & Garam Masala', 'Spices & Oil', 12.00, 'kg', 5.00, 260.00, 'SpiceHouse Suppliers'],
      ['Tea Leaves & Coffee', 'Beverages', 8.00, 'kg', 10.00, 420.00, 'Metro Wholesale'],
      ['Sugar', 'Grains & Pulses', 65.00, 'kg', 25.00, 44.00, 'AgroFresh Traders'],
      ['Tomatoes', 'Vegetables & Fruits', 38.00, 'kg', 20.00, 40.00, 'Local Mandi Co-op'],
      ['Dishwashing Liquid & Sanitizer', 'Fuel & Supplies', 25.00, 'liters', 10.00, 110.00, 'HygienePro Distributors']
    ];

    for (const [name, cat, qty, unit, reorder, cost, supplier] of messData) {
      const [exists] = await connection.query('SELECT id FROM mess_inventory WHERE item_name = ?', [name]);
      if (!exists.length) {
        await connection.query(
          'INSERT INTO mess_inventory (item_name, category, quantity, unit, reorder_level, unit_cost, supplier_name, last_restocked_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_DATE, ?)',
          [name, cat, qty, unit, reorder, cost, supplier, userMap['warden@hosteltqm.edu']]
        );
      }
    }

    // 11. Complaints (15 records)
    const complaintsData = [
      ['TQM2026-001', 'Wi-Fi & Internet', 'Slow Wi-Fi on Block A 1st Floor', 'Bandwidth drops below 2 Mbps after 8 PM in room A-101.', 'high', 'in_progress', 'Router firmware update scheduled by IT team.'],
      ['TQM2026-002', 'Plumbing', 'Leaking tap in B-101 washroom', 'The cold water tap drips continuously.', 'medium', 'open', null],
      ['TQM2026-005', 'Electrical', 'Study lamp socket loose', 'Power socket near study desk sparks occasionally.', 'urgent', 'resolved', 'Socket replaced and tested by hostel electrician.'],
      ['TQM2026-006', 'Mess Quality', 'Dinner chapatis served cold', 'Chapati warmer was not working during second batch.', 'low', 'closed', 'Warmer thermostat repaired; quality check added.'],
      ['TQM2026-007', 'Cleanliness', 'Corridor floor needs mopping', 'Block A 1st floor corridor near stairs is dusty.', 'low', 'resolved', 'Housekeeping schedule updated to twice daily.'],
      ['TQM2026-008', 'Wi-Fi & Internet', 'Intermittent LAN drop in B-102', 'Ethernet port disconnects every 30 minutes.', 'medium', 'open', null],
      ['TQM2026-009', 'Electrical', 'Ceiling fan regulator noisy', 'Fan makes humming sound at speed 2 and 3.', 'low', 'in_progress', 'Electrician assigned for regulator replacement.'],
      ['TQM2026-010', 'Plumbing', 'Low water pressure in Block B shower', 'Morning water pressure is low on 1st floor.', 'high', 'open', null],
      ['TQM2026-011', 'Security', 'North Gate sensor light flickering', 'Floodlight near North Gate flickers at night.', 'medium', 'resolved', 'LED floodlight replaced.'],
      ['TQM2026-012', 'Mess Quality', 'Need sugar-free tea option', 'Requesting separate sugar-free tea dispenser at breakfast.', 'low', 'closed', 'Added separate sugar-free tea flask at counter.'],
      ['TQM2026-013', 'Cleanliness', 'Common room dustbin overflow', 'Dustbin near TV lounge needs larger liner.', 'medium', 'resolved', 'Replaced with 60L covered bin.'],
      ['TQM2026-014', 'Electrical', 'Corridor tube light fused', 'Light outside B-103 is not turning on.', 'medium', 'open', null],
      ['TQM2026-015', 'Wi-Fi & Internet', 'Weak Wi-Fi signal in A-104', 'Corner room A-104 gets only 1 bar signal.', 'high', 'in_progress', 'Mesh repeater installation approved.'],
      ['TQM2026-016', 'Plumbing', 'Washbasin drain clogged in B-104', 'Water drains slowly in B-104 washbasin.', 'medium', 'resolved', 'Trap cleaned by plumber.'],
      ['TQM2026-003', 'Other', 'Broken wardrobe latch in A-101', 'Wardrobe door latch does not lock properly.', 'low', 'open', null]
    ];

    for (const [roll, cat, title, desc, prio, st, notes] of complaintsData) {
      const sId = studentMap[roll];
      const [exists] = await connection.query('SELECT id FROM complaints WHERE student_id = ? AND title = ?', [sId, title]);
      if (!exists.length) {
        await connection.query(
          'INSERT INTO complaints (student_id, category, title, description, priority, status, resolution_notes, assigned_to, resolved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [sId, cat, title, desc, prio, st, notes, userMap['warden@hosteltqm.edu'], ['resolved', 'closed'].includes(st) ? '2026-12-10 15:00:00' : null]
        );
      }
    }

    // 12. Notices & Activities (15 records)
    const noticesData = [
      ['TQM Hostel Quality Audit & Student Survey', 'All residents are requested to submit monthly service quality ratings in TQM Feedback.', 'General', 'all', '2026-12-20', 1],
      ['Winter Curfew Timing Reminder', 'Main gate closes strictly at 10:00 PM. Late entry requires an approved Late Entry outpass.', 'Urgent', 'students', '2026-12-12', 1],
      ['Annual Hostel Cultural & Sports Evening', 'Join us at the Central Lawn for inter-block badminton, chess, and dinner.', 'Event', 'all', '2026-12-19', 0],
      ['December Fee Payment Deadline', 'Kindly clear pending December hostel and mess dues by Dec 15 to avoid late fees.', 'Fee', 'students', '2026-12-15', 0],
      ['Parent-Warden Virtual Quality Meet', 'Quarterly TQM review call with parents on hostel safety and dining standards.', 'Event', 'parents', '2026-12-22', 0],
      ['Block B Water Tank Cleaning', 'Water supply in Block B will be paused from 11:00 AM to 1:00 PM for sanitization.', 'Maintenance', 'students', '2026-12-14', 0],
      ['Special Sunday Mess Menu', 'Sunday lunch will feature festive thali and seasonal fruit salad.', 'Mess', 'all', '2026-12-13', 0],
      ['Security Checkpoint Night Drill', 'All security staff must verify student ID cards at both Main and North Gates.', 'Urgent', 'staff', '2026-12-12', 0],
      ['Inter-Hostel Badminton Tournament', 'Registrations open for singles and doubles at the Warden office.', 'Event', 'students', '2026-12-21', 0],
      ['Wi-Fi Router Upgrade Schedule', 'IT team will upgrade Block A access points between 2 PM and 4 PM.', 'Maintenance', 'students', '2026-12-16', 0],
      ['Winter Jacket Donation Drive', 'Collection box placed at the Hostel Reception for community outreach.', 'General', 'all', '2026-12-23', 0],
      ['Mess Committee Monthly Review', 'Student mess representatives meet the Warden on Dec 17 at 5 PM.', 'Mess', 'students', '2026-12-17', 0],
      ['Gate Pass Digital Verification Update', 'Parents can view real-time gate entry/exit logs on the Parent Portal.', 'General', 'parents', '2026-12-11', 0],
      ['Fire Safety & Extinguisher Inspection', 'Annual fire safety audit across all blocks and kitchen areas.', 'Maintenance', 'staff', '2026-12-18', 0],
      ['New Year Eve Campus Gala', 'Cultural performances and bonfire at the Central Lawn from 7 PM.', 'Event', 'all', '2026-12-31', 0]
    ];

    for (const [title, content, cat, aud, evDate, pinned] of noticesData) {
      const [exists] = await connection.query('SELECT id FROM notices WHERE title = ?', [title]);
      if (!exists.length) {
        await connection.query(
          'INSERT INTO notices (title, content, category, target_audience, event_date, is_pinned, posted_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [title, content, cat, aud, evDate, pinned, userMap['warden@hosteltqm.edu']]
        );
      }
    }

    // 13. Hostel Settings (ensure normalized values)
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

    for (const [k, v, desc] of settingsData) {
      await connection.query(
        'INSERT IGNORE INTO hostel_settings (setting_key, setting_value, description, updated_by) VALUES (?, ?, ?, ?)',
        [k, v, desc, userMap['admin@hosteltqm.edu']]
      );
    }

    // 14. TQM Feedback (15 records)
    const feedbackData = [
      ['student@hosteltqm.edu', 'Room & Facilities', 5, 'Clean rooms and prompt maintenance support.', 'Add extra study chairs in common room.'],
      ['priya.student@hosteltqm.edu', 'Mess & Dining', 4, 'Hygienic kitchen and good breakfast variety.', 'Include more seasonal fruits at dinner.'],
      ['parent@hosteltqm.edu', 'Security & Gate', 5, 'Real-time gate entry/exit visibility gives great peace of mind.', 'Keep portal alerts active.'],
      ['vikram.student@hosteltqm.edu', 'Maintenance & Hygiene', 5, 'Electrical complaint was resolved within 4 hours!', 'Continue fast SLA tracking.'],
      ['ananya.student@hosteltqm.edu', 'Administration & Support', 4, 'Online outpass approval is very smooth and transparent.', 'Add weekend shuttle schedule to notices.'],
      ['kabir.student@hosteltqm.edu', 'Room & Facilities', 4, 'Quiet study environment in Block A.', 'Add reading lamps on desks.'],
      ['meera.student@hosteltqm.edu', 'Mess & Dining', 5, 'Sunday special lunch quality is excellent.', 'Publish weekly menu on Notice Board.'],
      ['aditya.student@hosteltqm.edu', 'Security & Gate', 5, 'Gate staff are polite and check IDs consistently.', 'Add barcode scanner at North Gate.'],
      ['diya.student@hosteltqm.edu', 'Maintenance & Hygiene', 4, 'Corridors and washrooms are cleaned regularly.', 'Add hand dryers in common washrooms.'],
      ['neha.student@hosteltqm.edu', 'Administration & Support', 5, 'Fee receipts and invoices are crystal clear.', 'Add UPI QR code on invoice view.'],
      ['kavita.parent@hosteltqm.edu', 'Security & Gate', 5, 'Very reassuring to see approved leaves and gate logs.', 'Keep read-only parent dashboard simple.'],
      ['vivek.parent@hosteltqm.edu', 'Administration & Support', 4, 'Quick communication from warden office.', 'Share exam week schedule in notices.'],
      ['pooja.student@hosteltqm.edu', 'Room & Facilities', 5, 'Comfortable beds and reliable Wi-Fi in Block B.', 'Install water cooler on 2nd floor.'],
      ['rahul.student@hosteltqm.edu', 'Mess & Dining', 4, 'Fresh milk and hot chapatis every morning.', 'Add more South Indian breakfast items.'],
      ['ishita.student@hosteltqm.edu', 'Maintenance & Hygiene', 5, 'Plumbing issue fixed the same day.', 'Keep tracking resolution times.']
    ];

    for (const [email, area, rating, comments, suggestion] of feedbackData) {
      const uId = userMap[email];
      const [exists] = await connection.query(
        'SELECT id FROM tqm_feedback WHERE user_id = ? AND service_area = ? AND comments = ?',
        [uId, area, comments]
      );
      if (!exists.length) {
        await connection.query(
          'INSERT INTO tqm_feedback (user_id, service_area, rating, comments, improvement_suggestion) VALUES (?, ?, ?, ?, ?)',
          [uId, area, rating, comments, suggestion]
        );
      }
    }

    console.log('Idempotent seed completed successfully!');
  } finally {
    await connection.end();
  }
}

seedDatabase().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
