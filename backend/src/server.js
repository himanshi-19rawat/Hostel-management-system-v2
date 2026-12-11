const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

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
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:9999',
  credentials: true
}));
app.use(express.json());
app.use(morgan('dev'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'OK', project: 'Hostel Management System - TQM Q03' });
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

app.use(notFoundHandler);
app.use(errorHandler);

const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : null;
const PORT = cliPort || Number(process.env.PORT) || 8888;
app.listen(PORT, () => {
  console.log(`TQM Q03 Hostel API Server running on http://localhost:${PORT}`);
});
