# Hostel Management System – TQM Q03

A complete, full-stack **Hostel Management System** built for a **Total Quality Management (TQM)** academic project. It demonstrates TQM principles—Customer Focus, Employee Involvement, Process Approach, Continuous Improvement (PDCA / Kaizen), Pareto Analysis (80/20 Rule), Data-Based Decisions, and Quality Monitoring—across five role-based stakeholder portals.

## Technology Stack

- **Frontend:** React.js (Vite), Tailwind CSS, Lucide React, Recharts, React Router, Axios, Socket.IO Client
- **Backend:** Node.js, Express.js, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, PDFKit, ExcelJS, QRCode
- **Database:** MySQL / MariaDB (`mysql2`)

## Key Features & Recent TQM Enhancements

- **Role-Based Portals (5 Stakeholders):** Administrator, Warden (`Head Warden` / `Normal Warden`), Student, Parent (read-only linked student), and Security Staff (restricted Gate Console).
- **TQM Quality Feedback Privacy:** Students and Parents have a dedicated **Quality Feedback** sidebar link (`/tqm`) to submit ratings/Kaizen suggestions and view *only* their own feedback. Analytics, Pareto, and PDCA remain strictly restricted to Admin and Warden.
- **Pareto Analysis (80/20 Rule):** Dual-axis chart (complaint counts + cumulative %) calculated live from MySQL `complaints` by category, with date filters and **Vital Few (~80%)** highlighting.
- **PDCA Improvement Tracker:** Full **Plan → Do → Check → Act → Standardized** lifecycle stored in `pdca_improvements`, with automatic improvement percentage calculation, progress bars, and historical tracking.
- **Enhanced Complaints & Maintenance:** Unified module with ageing tracker, resolution time (`resolution_hours`), strict priority validation (`low`, `medium`, `high`, `urgent`), student satisfaction rating (1–5), reopening workflow, and real-time Socket.IO status notifications.
- **Transparent Performance Score:** `Quality Score = (Attendance % × 60%) + (Fee Compliance % × 40%)` with honest missing-data handling (`complete` / `provisional` / `unavailable`, never defaulting missing records to 100%).
- **Additional Integrated Modules:** QR Code Attendance & Gate Scanning, Digital Hostel ID Cards with unique QR codes, Real-Time Visitor Management, Hostel & Mess Inventory (with stock additions/usage & searchable suppliers), Online Fee Payment Gateway with server-side HMAC-SHA256 verification, Emergency SOS Alerts (Socket.IO), and Downloadable PDF/Excel Reports.

## Ports

- **React Frontend:** `http://localhost:9999`
- **Node.js Backend + Socket.IO:** `http://localhost:8888`
- **MySQL / MariaDB:** `localhost:3306` (`hostel_tqm_db`)

## Installation & Setup

```powershell
# 1. Start MySQL (port 3306) via XAMPP or mysqld

# 2. Backend Setup
cd backend
cp .env.example .env
npm install
# Fresh database only:
npm run db:init
# Non-destructive upgrades & demo data:
npm run db:seed
npm run db:migrate
npm run db:migrate:v3
npm start

# 3. Frontend Setup
cd frontend
npm install
npm run dev
```

## Role-Wise Access & Key New API Endpoints

| Endpoint | Method | Allowed Roles | Description |
| :--- | :--- | :--- | :--- |
| `/api/tqm/feedback` | `GET`, `POST` | Admin, Warden (all); Student, Parent (own only) | Private feedback submission & listing |
| `/api/tqm/analytics` | `GET` | Admin, Warden | Overall TQM analytics & KPIs |
| `/api/tqm/pareto` | `GET` | Admin, Warden | Live 80/20 Pareto analysis (`?from=&to=`) |
| `/api/tqm/pdca` | `GET`, `POST` | Admin, Warden | List / create PDCA improvement cycles |
| `/api/tqm/pdca/:id` | `PUT` | Admin, Warden | Update Plan/Do/Check/Act/Standardized phases |
| `/api/performance` | `GET` | Admin, Warden (all); Student (own); Parent (linked) | Missing-data-aware quality score |
| `/api/complaints/:id/rating` | `POST` | Student (own resolved/closed) | Rate complaint resolution (1–5) |
| `/api/complaints/:id/reopen` | `PATCH` | Student (own), Warden, Admin | Reopen resolved/closed complaint |

## Demo Accounts (Password: `Password@123`)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin@hosteltqm.edu` | `Password@123` |
| **Warden** (`Head Warden`) | `warden@hosteltqm.edu` | `Password@123` |
| **Student** | `student@hosteltqm.edu` | `Password@123` |
| **Parent** (Read-Only) | `parent@hosteltqm.edu` | `Password@123` |
| **Security Staff** | `security@hosteltqm.edu` | `Password@123` |

## Testing

```powershell
# Frontend production build check
cd frontend
npm run build
```
Run the backend on port `8888` and test all five demo roles via `http://localhost:9999`.
