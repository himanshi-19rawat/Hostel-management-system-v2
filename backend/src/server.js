const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
require('dotenv').config();

const pool = require('./config/db');
const authRoutes = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const adminRoutes = require('./routes/admin.routes');
const roomsRoutes = require('./routes/rooms.routes');
const attendanceRoutes = require('./routes/attendance.routes');
const feesRoutes = require('./routes/fees.routes');
const requestsRoutes = require('./routes/requests.routes');
const gateRoutes = require('./routes/gate.routes');
const messRoutes = require('./routes/mess.routes');
const complaintsRoutes = require('./routes/complaints.routes');
const noticesRoutes = require('./routes/notices.routes');
const tqmRoutes = require('./routes/tqm.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const visitorsRoutes = require('./routes/visitors.routes');
const sosRoutes = require('./routes/sos.routes');
const qrRoutes = require('./routes/qr.routes');
const idcardRoutes = require('./routes/idcard.routes');
const performanceRoutes = require('./routes/performance.routes');
const reportsRoutes = require('./routes/reports.routes');
const searchRoutes = require('./routes/search.routes');
const commonRoutes = require('./routes/common.routes');
const hostelsRoutes = require('./routes/hostels.routes');
const operationsRoutes = require('./routes/operations.routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();
const server = http.createServer(app);

const CLIENT_ORIGINS = [
  ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((u) => u.trim()) : []),
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  'http://localhost:9999',
  'http://127.0.0.1:9999'
].filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: CLIENT_ORIGINS,
    credentials: true
  }
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorized'));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query('SELECT id, role, full_name FROM users WHERE id = ? AND is_active = 1', [decoded.id]);
    if (!rows.length) return next(new Error('Unauthorized'));
    socket.user = rows[0];
    if (socket.user.role === 'student') {
      const [s] = await pool.query('SELECT id FROM student_profiles WHERE user_id = ?', [socket.user.id]);
      if (s.length) socket.user.student_id = s[0].id;
    } else if (socket.user.role === 'parent') {
      const [p] = await pool.query('SELECT student_id FROM parent_student_links WHERE parent_user_id = ?', [socket.user.id]);
      socket.user.linked_student_ids = p.map((r) => r.student_id);
    }
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const u = socket.user;
  socket.join(`role:${u.role}`);
  socket.join(`user:${u.id}`);
  if (u.student_id) socket.join(`student:${u.student_id}`);
  if (u.linked_student_ids?.length) {
    u.linked_student_ids.forEach((sid) => socket.join(`student:${sid}`));
  }
});

app.set('io', io);

app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    // Allow same-origin / server-to-server requests or configured origins
    if (!origin || CLIENT_ORIGINS.includes(origin) || origin.endsWith('.vercel.app')) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true
}));
app.use(express.json());
app.use(morgan('dev'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'OK', project: 'Hostel Management System - TQM Q03', realtime: 'Socket.IO enabled' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/rooms', roomsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/fees', feesRoutes);
app.use('/api/requests', requestsRoutes);
app.use('/api/gate', gateRoutes);
app.use('/api/mess', messRoutes);
app.use('/api/complaints', complaintsRoutes);
app.use('/api/notices', noticesRoutes);
app.use('/api/tqm', tqmRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/visitors', visitorsRoutes);
app.use('/api/sos', sosRoutes);
app.use('/api/qr', qrRoutes);
app.use('/api/idcard', idcardRoutes);
app.use('/api/performance', performanceRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/common', commonRoutes);
app.use('/api/hostels', hostelsRoutes);
app.use('/api/operations', operationsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : null;
const PORT = cliPort || Number(process.env.PORT) || 8888;

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`TQM Q03 Hostel API + Socket.IO Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
