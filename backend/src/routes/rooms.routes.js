const express = require('express');
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/rooms
router.get('/', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const [rooms] = await pool.query(`
      SELECT r.*,
             COUNT(ra.id) AS occupied_beds
      FROM rooms r
      LEFT JOIN room_allocations ra ON ra.room_id = r.id AND ra.status = 'active'
      GROUP BY r.id
      ORDER BY r.block_name ASC, r.room_number ASC
    `);
    res.json({ success: true, data: rooms });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms - Warden owns room & bed creation
router.post('/', authorize('admin', 'warden'), async (req, res, next) => {
  try {
    const { room_number, block_name, floor_number, room_type, capacity, monthly_fee, amenities, status } = req.body;
    if (!room_number || !capacity || Number(capacity) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid room number and positive capacity are required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO rooms (room_number, block_name, floor_number, room_type, capacity, monthly_fee, amenities, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [room_number.trim().toUpperCase(), block_name || 'Block A', Number(floor_number) || 1, room_type || 'Double', Number(capacity), Number(monthly_fee) || 5000, amenities || 'Bed, Study Table, Wardrobe, Wi-Fi', status || 'available']
    );
    res.status(201).json({ success: true, message: 'Room created successfully.', data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/rooms/:id - Warden owns room & bed updates
router.put('/:id', authorize('admin', 'warden'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { block_name, floor_number, room_type, capacity, monthly_fee, amenities, status } = req.body;

    const [[occ]] = await pool.query("SELECT COUNT(*) AS cnt FROM room_allocations WHERE room_id = ? AND status = 'active'", [id]);
    if (capacity !== undefined && Number(capacity) < occ.cnt) {
      return res.status(400).json({
        success: false,
        message: `Cannot reduce capacity below current active occupants (${occ.cnt}).`
      });
    }

    await pool.query(
      `UPDATE rooms SET
        block_name = COALESCE(?, block_name),
        floor_number = COALESCE(?, floor_number),
        room_type = COALESCE(?, room_type),
        capacity = COALESCE(?, capacity),
        monthly_fee = COALESCE(?, monthly_fee),
        amenities = COALESCE(?, amenities),
        status = COALESCE(?, status)
      WHERE id = ?`,
      [block_name, floor_number, room_type, capacity, monthly_fee, amenities, status, id]
    );
    res.json({ success: true, message: 'Room updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/rooms/allocations
router.get('/allocations', authorize('super_admin', 'admin', 'warden'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT ra.*, r.room_number, r.block_name, r.room_type,
             sp.roll_number, sp.department, u.full_name AS student_name
      FROM room_allocations ra
      JOIN rooms r ON ra.room_id = r.id
      JOIN student_profiles sp ON ra.student_id = sp.id
      JOIN users u ON sp.user_id = u.id
      ORDER BY ra.status ASC, ra.allocated_date DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/allocate
router.post('/allocate', authorize('admin', 'warden'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { room_id, student_id, bed_number } = req.body;
    if (!room_id || !student_id || !bed_number) {
      return res.status(400).json({ success: false, message: 'Room, student, and bed number are required.' });
    }

    await conn.beginTransaction();

    const [[room]] = await conn.query('SELECT * FROM rooms WHERE id = ? FOR UPDATE', [room_id]);
    if (!room) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Room not found.' });
    }
    if (room.status === 'maintenance') {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Room is currently under maintenance.' });
    }

    const [[occ]] = await conn.query("SELECT COUNT(*) AS cnt FROM room_allocations WHERE room_id = ? AND status = 'active'", [room_id]);
    if (occ.cnt >= room.capacity) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Room ${room.room_number} is already at full capacity (${room.capacity}/${room.capacity}).` });
    }

    const [existingStudent] = await conn.query("SELECT id FROM room_allocations WHERE student_id = ? AND status = 'active'", [student_id]);
    if (existingStudent.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Student already has an active room allocation. Vacate existing bed first.' });
    }

    const [result] = await conn.query(
      "INSERT INTO room_allocations (room_id, student_id, bed_number, status, allocated_by) VALUES (?, ?, ?, 'active', ?)",
      [room_id, student_id, bed_number.trim(), req.user.id]
    );

    const newOcc = occ.cnt + 1;
    const newStatus = newOcc >= room.capacity ? 'full' : 'available';
    await conn.query('UPDATE rooms SET status = ? WHERE id = ?', [newStatus, room_id]);

    await conn.commit();
    res.status(201).json({ success: true, message: 'Bed allocated successfully.', data: { id: result.insertId } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// POST /api/rooms/vacate/:allocationId
router.post('/vacate/:allocationId', authorize('admin', 'warden'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { allocationId } = req.params;
    await conn.beginTransaction();

    const [[alloc]] = await conn.query("SELECT * FROM room_allocations WHERE id = ? AND status = 'active'", [allocationId]);
    if (!alloc) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Active allocation not found.' });
    }

    await conn.query("UPDATE room_allocations SET status = 'vacated', vacated_date = CURRENT_DATE WHERE id = ?", [allocationId]);
    await conn.query("UPDATE rooms SET status = 'available' WHERE id = ? AND status = 'full'", [alloc.room_id]);

    await conn.commit();
    res.json({ success: true, message: 'Room allocation vacated successfully.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
