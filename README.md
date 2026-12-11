# Hostel Management System – TQM Q03

A complete, full-stack **Hostel Management System** built for a **Total Quality Management (TQM)** academic project. It demonstrates TQM principles—Customer Focus, Employee Involvement, Process Approach, Continuous Improvement (Kaizen), Data-Based Decisions, and Quality Monitoring—across five role-based stakeholder portals.

## Technology Stack

- **Frontend:** React.js (Vite), Tailwind CSS, Lucide React, Recharts, React Router, Axios
- **Backend:** Node.js, Express.js, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS
- **Database:** MySQL / MariaDB (`mysql2`)

## Project Structure

```text
Hostel_management_sytem_TQM1/
├── backend/
│   ├── database/
│   │   ├── schema.sql        # Complete MySQL relational schema (15 tables)
│   │   ├── seed.sql          # Settings reference seed
│   │   └── init.js           # Automated schema & bcrypt-hashed seed runner
│   ├── src/
│   │   ├── config/db.js      # MySQL connection pool
│   │   ├── middleware/       # JWT auth, RBAC authorize, error handling
│   │   ├── routes/           # Modular REST APIs (12 route modules)
│   │   └── server.js         # Express entry point
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/
    │   ├── api/client.js     # Axios instance with JWT interceptor
    │   ├── components/       # Layout (Sidebar, Navbar, Theme), UI primitives
    │   ├── context/          # AuthContext, ThemeContext, ToastContext
    │   └── pages/            # Login, Role Dashboards, Admin & Operational Modules
    └── package.json
```

## Installation & Setup

### 1. Prerequisites
- Node.js v18+ (tested on v22.23.1)
- MySQL or MariaDB running on `localhost:3306`

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit .env if your MySQL user/password differs from root / empty
npm install
npm run db:init
npm start
```
The backend REST API runs on `http://localhost:5000`.

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
The React frontend runs on `http://localhost:5173` (proxying `/api` to `http://localhost:5000`).

## Demo Accounts (Password: `Password@123`)

| Role | Email | Portal Capabilities |
| :--- | :--- | :--- |
| **Administrator** | `admin@hosteltqm.edu` | User accounts, students, parent links, rooms & bed allocations, hostel settings, TQM analytics |
| **Warden** | `warden@hosteltqm.edu` | Attendance register, fee invoices & payments, leave approvals, mess inventory, complaints, notices, TQM reports |
| **Student** | `student@hosteltqm.edu` | Room details, attendance, fee dues, leave/outpass requests, complaints, notices, TQM feedback |
| **Parent** | `parent@hosteltqm.edu` | Strictly read-only: linked student profile, presence status, gate entry/exit logs, approved leaves, TQM feedback |
| **Security Staff** | `security@hosteltqm.edu` | Restricted Gate Console: student search, record entry/exit, checkpoint logs, presence monitor |
