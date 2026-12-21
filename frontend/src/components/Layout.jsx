import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Building2, LayoutDashboard, Users, BedDouble, CalendarCheck, Receipt,
  ClipboardList, ShieldCheck, UtensilsCrossed, MessageSquareWarning,
  Bell, BarChart3, Settings, LogOut, Sun, Moon, Menu, X, UserCheck,
  Package, Search, IdCard, Activity, QrCode, UserPlus, Star, User, HelpCircle,
  Wallet, CalendarClock, Truck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const COMMON_LINKS = [
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'My Profile', icon: User },
  { to: '/support', label: 'Help & Support', icon: HelpCircle }
];

const ROLE_NAV = {
  super_admin: [
    { to: '/dashboard', label: 'College Admin Dashboard', icon: LayoutDashboard },
    { to: '/admin/hostels', label: 'Hostels (Boys/Girls)', icon: Building2 },
    { to: '/admin/users', label: 'Hostel Admins & Users', icon: Users },
    { to: '/admin/audit-logs', label: 'Global Audit Logs', icon: ShieldCheck },
    { to: '/search', label: 'Global System Search', icon: Search },
    { to: '/tqm', label: 'Global Reports & TQM', icon: BarChart3 },
    { to: '/notices', label: 'Global System Notices', icon: Bell },
    { to: '/admin/settings', label: 'Global Settings', icon: Settings },
    ...COMMON_LINKS
  ],
  admin: [
    { to: '/dashboard', label: 'Hostel Dashboard', icon: LayoutDashboard },
    { to: '/search', label: 'Advanced Search', icon: Search },
    { to: '/admin/students', label: 'Student Management', icon: UserCheck },
    { to: '/admin/users', label: 'Staff & User Accounts', icon: Users },
    { to: '/admin/staff-duties', label: 'Staff Duty & Shifts', icon: CalendarClock },
    { to: '/admin/rooms', label: 'Rooms & Bed Allocation', icon: BedDouble },
    { to: '/attendance', label: 'Attendance Monitoring', icon: CalendarCheck },
    { to: '/requests', label: 'Leaves & Outpass', icon: ClipboardList },
    { to: '/complaints', label: 'Complaints & Maint.', icon: MessageSquareWarning },
    { to: '/inventory', label: 'Hostel Inventory', icon: Package },
    { to: '/visitors', label: 'Visitor Monitoring', icon: UserPlus },
    { to: '/fees', label: 'Fee Monitoring', icon: Receipt },
    { to: '/admin/expenses', label: 'Budget & Expenses', icon: Wallet },
    { to: '/mess', label: 'Mess Inventory', icon: UtensilsCrossed },
    { to: '/mess-menu', label: 'Mess Menu & Feedback', icon: UtensilsCrossed },
    { to: '/performance', label: 'Performance & Activity', icon: Activity },
    { to: '/notices', label: 'Notices & Events', icon: Bell },
    { to: '/id-card', label: 'ID Card Generator', icon: IdCard },
    { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldCheck },
    { to: '/tqm', label: 'Hostel Reports & TQM', icon: BarChart3 },
    { to: '/admin/settings', label: 'Hostel Settings', icon: Settings },
    ...COMMON_LINKS
  ],
  warden: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/students', label: 'Students & Parents', icon: UserCheck },
    { to: '/admin/rooms', label: 'Rooms & Allocations', icon: BedDouble },
    { to: '/qr-scanner', label: 'QR Attendance / Gate', icon: QrCode },
    { to: '/attendance', label: 'Attendance Register', icon: CalendarCheck },
    { to: '/fees', label: 'Fees & Monitoring', icon: Receipt },
    { to: '/requests', label: 'Leave & Outpass', icon: ClipboardList },
    { to: '/visitors', label: 'Visitor Management', icon: UserPlus },
    { to: '/mess', label: 'Mess Inventory', icon: UtensilsCrossed },
    { to: '/mess-menu', label: 'Mess Menu & Feedback', icon: UtensilsCrossed },
    { to: '/complaints', label: 'Complaints & Maint.', icon: MessageSquareWarning },
    { to: '/notices', label: 'Notices & Events', icon: Bell },
    { to: '/tqm', label: 'Reports & Analytics', icon: BarChart3 },
    ...COMMON_LINKS
  ],
  accountant: [
    { to: '/dashboard', label: 'Fee Dashboard', icon: LayoutDashboard },
    { to: '/fees', label: 'Fee Status & Payments', icon: Receipt },
    { to: '/notices', label: 'Hostel Notices', icon: Bell },
    ...COMMON_LINKS
  ],
  mess_manager: [
    { to: '/dashboard', label: 'Mess Dashboard', icon: LayoutDashboard },
    { to: '/mess-menu', label: 'Mess Menu & Feedback', icon: UtensilsCrossed },
    { to: '/mess', label: 'Mess Inventory', icon: Package },
    { to: '/complaints', label: 'Food Complaints', icon: MessageSquareWarning },
    { to: '/notices', label: 'Staff Notices', icon: Bell },
    ...COMMON_LINKS
  ],
  maintenance_staff: [
    { to: '/dashboard', label: 'Maintenance Dashboard', icon: LayoutDashboard },
    { to: '/complaints', label: 'Maintenance Requests', icon: MessageSquareWarning },
    { to: '/notices', label: 'Staff Notices', icon: Bell },
    ...COMMON_LINKS
  ],
  student: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/id-card', label: 'My Hostel ID Card', icon: IdCard },
    { to: '/attendance', label: 'My Attendance', icon: CalendarCheck },
    { to: '/fees', label: 'Online Fee Payment', icon: Receipt },
    { to: '/requests', label: 'Leave & Outpass', icon: ClipboardList },
    { to: '/mess-menu', label: 'Mess Menu & Feedback', icon: UtensilsCrossed },
    { to: '/complaints', label: 'Complaints & Maint.', icon: MessageSquareWarning },
    { to: '/tqm', label: 'Quality Feedback', icon: Star },
    { to: '/notices', label: 'Notices & Calendar', icon: Bell },
    ...COMMON_LINKS
  ],
  parent: [
    { to: '/dashboard', label: 'Student Overview', icon: LayoutDashboard },
    { to: '/attendance', label: 'Attendance Monitor', icon: CalendarCheck },
    { to: '/fees', label: 'Fee Payment Status', icon: Receipt },
    { to: '/visitors', label: 'Visitor Updates', icon: UserPlus },
    { to: '/gate-logs', label: 'Gate Entry / Exit', icon: ShieldCheck },
    { to: '/requests', label: 'Approved Leaves', icon: ClipboardList },
    { to: '/tqm', label: 'Quality Feedback', icon: Star },
    { to: '/notices', label: 'Hostel Notices', icon: Bell },
    ...COMMON_LINKS
  ],
  security: [
    { to: '/dashboard', label: 'Gate Console', icon: ShieldCheck },
    { to: '/qr-scanner', label: 'QR Code Scanner', icon: QrCode },
    { to: '/requests', label: 'Outpass Verification', icon: ClipboardList },
    { to: '/visitors', label: 'Visitor Check-In/Out', icon: UserPlus },
    { to: '/gate-logs', label: 'Entry / Exit Logs', icon: ClipboardList },
    { to: '/search', label: 'Student Search', icon: Search },
    { to: '/notices', label: 'Staff Notices', icon: Bell },
    ...COMMON_LINKS
  ],
  vendor: [
    { to: '/dashboard', label: 'Vendor Dashboard', icon: LayoutDashboard },
    { to: '/vendor-orders', label: 'Supply Orders & Deliveries', icon: Truck },
    { to: '/notices', label: 'Hostel Notices', icon: Bell },
    ...COMMON_LINKS
  ]
};

const ROLE_LABELS = {
  super_admin: 'College Admin',
  admin: 'Hostel Admin Portal',
  warden: 'Warden Portal',
  accountant: 'Accountant (ERP Liaison)',
  mess_manager: 'Mess Manager Portal',
  maintenance_staff: 'Maintenance Staff Portal',
  student: 'Student Portal',
  parent: 'Parent Portal',
  security: 'Security Gate Console',
  vendor: 'Vendor / Supplier Portal'
};

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = ROLE_NAV[user?.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 h-screen overflow-hidden bg-navy-900 text-slate-100 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 shrink-0 print:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-navy-700/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-600 text-white">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white leading-tight">TQM Q03 Hostel</h1>
              <p className="text-[11px] text-slate-300">{user?.designation || ROLE_LABELS[user?.role]}</p>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 min-h-0 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-navy-700/70 shrink-0 bg-navy-900">
          <div className="px-3 py-2 rounded-lg bg-navy-800/80 mb-3">
            <p className="text-xs font-semibold text-white truncate">{user?.full_name}</p>
            <p className="text-[11px] text-blue-300 font-medium truncate">
              {user?.designation || (user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : '')}
            </p>
            <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 text-sm font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Hostel Management System – TQM Q03
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                Total Quality Management Academic Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-navy-50 text-navy-800 dark:bg-slate-800 dark:text-blue-300 capitalize">
              {user?.designation || user?.role}
            </span>
            <button
              onClick={toggleTheme}
              title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-semibold transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
