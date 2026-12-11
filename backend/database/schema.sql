-- Hostel Management System - TQM Q03
-- MySQL Database Schema

CREATE DATABASE IF NOT EXISTS hostel_tqm_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hostel_tqm_db;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS tqm_feedback;
DROP TABLE IF EXISTS hostel_settings;
DROP TABLE IF EXISTS notices;
DROP TABLE IF EXISTS complaints;
DROP TABLE IF EXISTS mess_inventory;
DROP TABLE IF EXISTS gate_logs;
DROP TABLE IF EXISTS student_requests;
DROP TABLE IF EXISTS fee_payments;
DROP TABLE IF EXISTS fee_records;
DROP TABLE IF EXISTS student_attendance;
DROP TABLE IF EXISTS room_allocations;
DROP TABLE IF EXISTS rooms;
DROP TABLE IF EXISTS parent_student_links;
DROP TABLE IF EXISTS student_profiles;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Users Table (All 5 Stakeholders)
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin', 'warden', 'student', 'parent', 'security') NOT NULL,
    designation VARCHAR(60) DEFAULT NULL,
    phone VARCHAR(25) DEFAULT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_role (role),
    INDEX idx_users_active (is_active)
) ENGINE=InnoDB;

-- 2. Student Profiles Table
CREATE TABLE student_profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    roll_number VARCHAR(40) NOT NULL UNIQUE,
    department VARCHAR(100) NOT NULL,
    year_of_study TINYINT NOT NULL DEFAULT 1,
    date_of_birth DATE DEFAULT NULL,
    gender ENUM('Male', 'Female', 'Other') DEFAULT 'Male',
    blood_group VARCHAR(10) DEFAULT NULL,
    emergency_contact VARCHAR(25) DEFAULT NULL,
    home_address TEXT DEFAULT NULL,
    presence_status ENUM('inside', 'outside', 'on_leave') NOT NULL DEFAULT 'inside',
    admission_date DATE NOT NULL DEFAULT (CURRENT_DATE),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_student_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_student_roll (roll_number),
    INDEX idx_student_presence (presence_status)
) ENGINE=InnoDB;

-- 3. Parent-Student Links Table
CREATE TABLE parent_student_links (
    id INT AUTO_INCREMENT PRIMARY KEY,
    parent_user_id INT NOT NULL,
    student_id INT NOT NULL,
    relationship ENUM('Father', 'Mother', 'Guardian') NOT NULL DEFAULT 'Guardian',
    is_primary TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_psl_parent FOREIGN KEY (parent_user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_psl_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    UNIQUE KEY uq_parent_student (parent_user_id, student_id),
    INDEX idx_psl_parent (parent_user_id),
    INDEX idx_psl_student (student_id)
) ENGINE=InnoDB;

-- 4. Rooms Table
CREATE TABLE rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_number VARCHAR(20) NOT NULL UNIQUE,
    block_name VARCHAR(50) NOT NULL DEFAULT 'Block A',
    floor_number INT NOT NULL DEFAULT 1,
    room_type ENUM('Single', 'Double', 'Triple', 'Dormitory') NOT NULL DEFAULT 'Double',
    capacity INT NOT NULL DEFAULT 2,
    monthly_fee DECIMAL(10, 2) NOT NULL DEFAULT 5000.00,
    amenities VARCHAR(255) DEFAULT 'Bed, Study Table, Wardrobe, Fan, Wi-Fi',
    status ENUM('available', 'full', 'maintenance') NOT NULL DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_room_capacity CHECK (capacity > 0),
    INDEX idx_rooms_block (block_name),
    INDEX idx_rooms_status (status)
) ENGINE=InnoDB;

-- 5. Room Allocations Table
CREATE TABLE room_allocations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    student_id INT NOT NULL,
    bed_number VARCHAR(15) NOT NULL,
    allocated_date DATE NOT NULL DEFAULT (CURRENT_DATE),
    vacated_date DATE DEFAULT NULL,
    status ENUM('active', 'vacated') NOT NULL DEFAULT 'active',
    allocated_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_alloc_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_alloc_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_alloc_admin FOREIGN KEY (allocated_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_alloc_room_status (room_id, status),
    INDEX idx_alloc_student_status (student_id, status)
) ENGINE=InnoDB;

-- 6. Student Attendance Table
CREATE TABLE student_attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    status ENUM('present', 'absent', 'late', 'on_leave') NOT NULL DEFAULT 'present',
    remarks VARCHAR(255) DEFAULT NULL,
    marked_by INT DEFAULT NULL,
    challenge_status ENUM('none', 'pending', 'approved', 'rejected') NOT NULL DEFAULT 'none',
    challenge_reason VARCHAR(255) DEFAULT NULL,
    challenged_at DATETIME DEFAULT NULL,
    challenge_reviewed_by INT DEFAULT NULL,
    challenge_review_notes VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_att_marker FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_att_challenger_rev FOREIGN KEY (challenge_reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY uq_attendance_student_date (student_id, attendance_date),
    INDEX idx_att_date (attendance_date),
    INDEX idx_att_status (status)
) ENGINE=InnoDB;

-- 7. Fee Records (Invoices) Table
CREATE TABLE fee_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    invoice_number VARCHAR(40) NOT NULL UNIQUE,
    fee_type ENUM('Hostel Rent', 'Mess Fee', 'Maintenance', 'Security Deposit', 'Other') NOT NULL DEFAULT 'Hostel Rent',
    billing_month VARCHAR(30) NOT NULL,
    amount_due DECIMAL(10, 2) NOT NULL,
    amount_paid DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    due_date DATE NOT NULL,
    status ENUM('pending', 'partial', 'paid', 'overdue') NOT NULL DEFAULT 'pending',
    description VARCHAR(255) DEFAULT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_fee_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_fee_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_fee_amounts CHECK (amount_due >= 0 AND amount_paid >= 0),
    INDEX idx_fee_student (student_id),
    INDEX idx_fee_status (status)
) ENGINE=InnoDB;

-- 8. Fee Payments Table
CREATE TABLE fee_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fee_record_id INT NOT NULL,
    student_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    payment_method ENUM('Cash', 'UPI', 'Bank Transfer', 'Card') NOT NULL DEFAULT 'UPI',
    transaction_ref VARCHAR(80) DEFAULT NULL,
    payment_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    recorded_by INT DEFAULT NULL,
    notes VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pay_fee FOREIGN KEY (fee_record_id) REFERENCES fee_records(id) ON DELETE CASCADE,
    CONSTRAINT fk_pay_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_pay_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_pay_amount CHECK (amount > 0),
    INDEX idx_pay_fee (fee_record_id),
    INDEX idx_pay_student (student_id)
) ENGINE=InnoDB;

-- 9. Student Leave / Outpass Requests Table
CREATE TABLE student_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    request_type ENUM('Outpass', 'Home Leave', 'Medical Leave', 'Late Entry') NOT NULL DEFAULT 'Outpass',
    reason TEXT NOT NULL,
    destination VARCHAR(200) NOT NULL,
    from_datetime DATETIME NOT NULL,
    to_datetime DATETIME NOT NULL,
    status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    reviewed_by INT DEFAULT NULL,
    review_notes VARCHAR(255) DEFAULT NULL,
    reviewed_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_req_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_req_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_req_student (student_id),
    INDEX idx_req_status (status)
) ENGINE=InnoDB;

-- 10. Gate Entry / Exit Logs Table
CREATE TABLE gate_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    action_type ENUM('entry', 'exit') NOT NULL,
    checkpoint_name VARCHAR(80) NOT NULL DEFAULT 'Main Gate',
    purpose VARCHAR(200) DEFAULT NULL,
    outpass_id INT DEFAULT NULL,
    recorded_by INT DEFAULT NULL,
    log_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_gate_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_gate_outpass FOREIGN KEY (outpass_id) REFERENCES student_requests(id) ON DELETE SET NULL,
    CONSTRAINT fk_gate_security FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_gate_student (student_id),
    INDEX idx_gate_time (log_time),
    INDEX idx_gate_action (action_type)
) ENGINE=InnoDB;

-- 11. Mess Inventory Table
CREATE TABLE mess_inventory (
    id INT AUTO_INCREMENT PRIMARY KEY,
    item_name VARCHAR(120) NOT NULL,
    category ENUM('Grains & Pulses', 'Vegetables & Fruits', 'Dairy', 'Spices & Oil', 'Beverages', 'Fuel & Supplies') NOT NULL DEFAULT 'Grains & Pulses',
    quantity DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    unit VARCHAR(25) NOT NULL DEFAULT 'kg',
    reorder_level DECIMAL(10, 2) NOT NULL DEFAULT 10.00,
    unit_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    supplier_name VARCHAR(120) DEFAULT NULL,
    last_restocked_at DATE DEFAULT NULL,
    updated_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_mess_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_mess_category (category)
) ENGINE=InnoDB;

-- 12. Complaints Table
CREATE TABLE complaints (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    category ENUM('Electrical', 'Plumbing', 'Cleanliness', 'Mess Quality', 'Wi-Fi & Internet', 'Security', 'Other') NOT NULL DEFAULT 'Other',
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
    status ENUM('open', 'in_progress', 'resolved', 'closed') NOT NULL DEFAULT 'open',
    resolution_notes TEXT DEFAULT NULL,
    assigned_to INT DEFAULT NULL,
    resolved_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_comp_student FOREIGN KEY (student_id) REFERENCES student_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_comp_assignee FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_comp_student (student_id),
    INDEX idx_comp_status (status),
    INDEX idx_comp_priority (priority)
) ENGINE=InnoDB;

-- 13. Notices & Calendar Events Table
CREATE TABLE notices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    content TEXT NOT NULL,
    category ENUM('General', 'Event', 'Urgent', 'Fee', 'Mess', 'Maintenance') NOT NULL DEFAULT 'General',
    target_audience ENUM('all', 'students', 'parents', 'staff') NOT NULL DEFAULT 'all',
    event_date DATE DEFAULT NULL,
    is_pinned TINYINT(1) NOT NULL DEFAULT 0,
    posted_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_notice_poster FOREIGN KEY (posted_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_notice_category (category),
    INDEX idx_notice_event_date (event_date)
) ENGINE=InnoDB;

-- 14. Hostel Settings Table
CREATE TABLE hostel_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(80) NOT NULL UNIQUE,
    setting_value VARCHAR(255) NOT NULL,
    description VARCHAR(255) DEFAULT NULL,
    updated_by INT DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_setting_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 15. TQM Service Feedback & Quality Monitoring Table
CREATE TABLE tqm_feedback (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    service_area ENUM('Room & Facilities', 'Mess & Dining', 'Security & Gate', 'Maintenance & Hygiene', 'Administration & Support') NOT NULL,
    rating TINYINT NOT NULL,
    comments TEXT DEFAULT NULL,
    improvement_suggestion TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tqm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_tqm_rating CHECK (rating BETWEEN 1 AND 5),
    INDEX idx_tqm_area (service_area)
) ENGINE=InnoDB;
