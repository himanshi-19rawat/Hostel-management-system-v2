const express = require('express');
const ExcelJS = require('exceljs');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

async function fetchReportData(type) {
  switch (type) {
    case 'students': {
      const [rows] = await pool.query(`
        SELECT sp.roll_number AS RollNo, u.full_name AS Name, sp.department AS Department,
               sp.year_of_study AS Year, u.phone AS Phone, sp.presence_status AS Presence,
               COALESCE(r.room_number, 'Unassigned') AS Room
        FROM student_profiles sp
        JOIN users u ON sp.user_id = u.id
        LEFT JOIN room_allocations ra ON ra.student_id = sp.id AND ra.status = 'active'
        LEFT JOIN rooms r ON ra.room_id = r.id
        ORDER BY sp.roll_number ASC
      `);
      return { title: 'Student Directory Report', columns: ['RollNo', 'Name', 'Department', 'Year', 'Phone', 'Presence', 'Room'], rows };
    }
    case 'attendance': {
      const [rows] = await pool.query(`
        SELECT sa.attendance_date AS Date, sp.roll_number AS RollNo, u.full_name AS Student,
               sa.status AS Status, COALESCE(sa.challenge_status, 'none') AS Challenge
        FROM student_attendance sa
        JOIN student_profiles sp ON sa.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        ORDER BY sa.attendance_date DESC, sp.roll_number ASC
        LIMIT 200
      `);
      return { title: 'Attendance Register Report', columns: ['Date', 'RollNo', 'Student', 'Status', 'Challenge'], rows };
    }
    case 'fees': {
      const [rows] = await pool.query(`
        SELECT fr.invoice_number AS Invoice, sp.roll_number AS RollNo, u.full_name AS Student,
               fr.fee_type AS Type, fr.billing_month AS Period, fr.amount_due AS Due,
               fr.amount_paid AS Paid, fr.due_date AS DueDate, fr.status AS Status
        FROM fee_records fr
        JOIN student_profiles sp ON fr.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        ORDER BY fr.created_at DESC
      `);
      return { title: 'Fee & Invoice Report', columns: ['Invoice', 'RollNo', 'Student', 'Type', 'Period', 'Due', 'Paid', 'DueDate', 'Status'], rows };
    }
    case 'visitors': {
      const [rows] = await pool.query(`
        SELECT v.visitor_name AS Visitor, v.visitor_phone AS Phone, v.relationship AS Relation,
               u.full_name AS Student, v.status AS Status, v.check_in_time AS CheckIn,
               COALESCE(v.check_out_time, '-') AS CheckOut
        FROM visitors v
        JOIN student_profiles sp ON v.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        ORDER BY v.check_in_time DESC
      `);
      return { title: 'Visitor Log Report', columns: ['Visitor', 'Phone', 'Relation', 'Student', 'Status', 'CheckIn', 'CheckOut'], rows };
    }
    case 'inventory': {
      const [rows] = await pool.query(`
        SELECT item_name AS Item, category AS Category, quantity AS Qty, unit AS Unit,
               reorder_level AS Reorder, location AS Location, COALESCE(supplier_name, '-') AS Supplier
        FROM hostel_inventory
        ORDER BY item_name ASC
      `);
      return { title: 'Hostel Inventory Report', columns: ['Item', 'Category', 'Qty', 'Unit', 'Reorder', 'Location', 'Supplier'], rows };
    }
    case 'complaints':
    default: {
      const [rows] = await pool.query(`
        SELECT c.request_kind AS Kind, c.category AS Category, c.title AS Title,
               u.full_name AS Student, c.priority AS Priority, c.status AS Status,
               c.created_at AS CreatedAt
        FROM complaints c
        JOIN student_profiles sp ON c.student_id = sp.id
        JOIN users u ON sp.user_id = u.id
        ORDER BY c.created_at DESC
      `);
      return { title: 'Complaints & Maintenance Report', columns: ['Kind', 'Category', 'Title', 'Student', 'Priority', 'Status', 'CreatedAt'], rows };
    }
  }
}

// GET /api/reports/export?type=students&format=pdf|xlsx
router.get('/export', authorize('super_admin', 'admin', 'warden', 'accountant', 'mess_manager'), async (req, res, next) => {
  try {
    const type = req.query.type || 'students';
    if (req.user.role === 'accountant' && type !== 'fees') {
      return res.status(403).json({ success: false, message: 'Accountants can only export fee reports.' });
    }
    if (req.user.role === 'mess_manager' && !['inventory', 'complaints'].includes(type)) {
      return res.status(403).json({ success: false, message: 'Mess Managers can only export inventory or mess-related reports.' });
    }
    const format = (req.query.format || 'pdf').toLowerCase();
    const { title, columns, rows } = await fetchReportData(type);

    if (format === 'xlsx' || format === 'excel') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(type.toUpperCase());
      ws.columns = columns.map((c) => ({ header: c, key: c, width: 18 }));
      rows.forEach((r) => ws.addRow(r));
      ws.getRow(1).font = { bold: true };

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="hostel_${type}_report.xlsx"`);
      await wb.xlsx.write(res);
      return res.end();
    }

    // PDF format
    let PDFDocument;
    try {
      PDFDocument = require('pdfkit');
    } catch (e) {
      if (e.code === 'ERR_REQUIRE_ESM') {
        const mod = await import('pdfkit');
        PDFDocument = mod.default || mod;
      } else {
        throw e;
      }
    }
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="hostel_${type}_report.pdf"`);
    doc.pipe(res);

    doc.fontSize(16).fillColor('#102a43').text(`TQM Q03 Hostel — ${title}`, { align: 'left' });
    doc.fontSize(9).fillColor('#64748b').text(`Generated on: ${new Date().toLocaleString()} | Total Records: ${rows.length}`);
    doc.moveDown(1);

    const colWidth = Math.floor((doc.page.width - 72) / columns.length);
    let y = doc.y;

    // Header row
    doc.fontSize(8.5).fillColor('#ffffff');
    doc.rect(36, y, doc.page.width - 72, 20).fill('#102a43');
    columns.forEach((c, idx) => {
      doc.fillColor('#ffffff').text(c, 40 + idx * colWidth, y + 6, { width: colWidth - 6, ellipsis: true });
    });
    y += 22;

    doc.fontSize(8).fillColor('#1e293b');
    rows.slice(0, 80).forEach((row, rIdx) => {
      if (y > doc.page.height - 50) {
        doc.addPage();
        y = 40;
      }
      if (rIdx % 2 === 1) {
        doc.rect(36, y - 2, doc.page.width - 72, 16).fill('#f1f5f9');
      }
      columns.forEach((c, idx) => {
        doc.fillColor('#1e293b').text(String(row[c] ?? ''), 40 + idx * colWidth, y + 2, { width: colWidth - 6, ellipsis: true });
      });
      y += 16;
    });

    doc.end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
