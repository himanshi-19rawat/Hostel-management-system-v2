-- Seed Data Reference for Hostel Management System - TQM Q03
-- Note: Demo password for all accounts is: Password@123
-- Recommended: Run `npm run db:init` in backend/ to initialize schema and seed data with fresh bcrypt hashes.

USE hostel_tqm_db;

INSERT INTO hostel_settings (setting_key, setting_value, description) VALUES
('hostel_name', 'TQM Q03 Scholars Residency', 'Official name of the hostel'),
('curfew_time', '22:00', 'Daily gate closing / curfew time (24h format)'),
('mess_breakfast_time', '07:30', 'Morning breakfast start time (24h format)'),
('mess_lunch_time', '12:30 - 14:00', 'Afternoon lunch timings'),
('mess_dinner_time', '19:30 - 21:00', 'Evening dinner timings'),
('late_fee_per_day', '50', 'Late fee penalty in INR per day after due date'),
('emergency_helpline', '9876500112', '24x7 Hostel Emergency Helpline (10 digits)'),
('tqm_target_satisfaction', '4.5', 'TQM Target Quality Score out of 5.0')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
