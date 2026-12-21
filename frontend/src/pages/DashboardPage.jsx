import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, BedDouble, DoorOpen, CheckCircle2, AlertTriangle, ClipboardList,
  Receipt, MessageSquareWarning, ShieldCheck, LogIn, LogOut, Search, CalendarCheck, Star
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatCard, StatusBadge, LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [wardenModalType, setWardenModalType] = useState(null); // 'inside' | 'on_leave' | null
  const [roomModalOpen, setRoomModalOpen] = useState(false);

  // Security Gate Console state
  const [secStudents, setSecStudents] = useState([]);
  const [secSearch, setSecSearch] = useState('');
  const [secCheckpoint, setSecCheckpoint] = useState('Main Gate');
  const [secPurpose, setSecPurpose] = useState('');
  const [secSubmitting, setSecSubmitting] = useState(null);

  const loadDashboard = async () => {
    try {
      const res = await api.get('/dashboard/summary');
      setData(res.data);
      if (user?.role === 'security') {
        const sRes = await api.get('/gate/students');
        setSecStudents(sRes.data.data);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [user?.role]);

  const handleGateAction = async (studentId, actionType) => {
    setSecSubmitting(studentId);
    try {
      const res = await api.post('/gate/logs', {
        student_id: studentId,
        action_type: actionType,
        checkpoint_name: secCheckpoint,
        purpose: secPurpose || (actionType === 'entry' ? 'Campus Entry' : 'Campus Exit')
      });
      showToast(res.data.message);
      setSecPurpose('');
      await loadDashboard();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record gate log', 'error');
    } finally {
      setSecSubmitting(null);
    }
  };

  if (loading) return <LoadingSpinner text="Loading your dashboard..." />;
  if (!data) return <EmptyState title="Dashboard unavailable" />;

  // 0. COLLEGE ADMIN DASHBOARD
  if (user.role === 'super_admin') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">College Admin Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            System-wide administration, Hostel Admin management, global configuration, and monitoring
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard title="Total Users" value={s.total_users} subtitle={`${s.active_users} active accounts`} icon={Users} accent="navy" onClick={() => navigate('/admin/users')} />
          <StatCard title="Hostel Admins" value={s.hostel_admins} subtitle="Manage admin accounts" icon={ShieldCheck} accent="sky" onClick={() => navigate('/admin/users')} />
          <StatCard title="Total Students" value={s.total_students} subtitle="Active residents" icon={Users} accent="emerald" onClick={() => navigate('/admin/students')} />
          <StatCard title="Occupied Rooms" value={`${s.occupied_rooms}/${s.total_rooms}`} subtitle={`${s.available_beds} beds available`} icon={BedDouble} accent="amber" onClick={() => navigate('/admin/rooms')} />
          <StatCard title="TQM Avg Score" value={`${s.tqm_avg_rating}/5`} subtitle={`${s.open_complaints} open issues`} icon={Star} accent="navy" onClick={() => navigate('/tqm')} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Registered Users by Stakeholder Role</h3>
            <div className="space-y-2.5">
              {data.roleBreakdown.map((r) => (
                <div key={r.role} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-sm font-medium capitalize text-slate-700 dark:text-slate-200">{r.role.replace('_', ' ')}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-navy-100 text-navy-800 dark:bg-blue-900/50 dark:text-blue-300">{r.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Recent System Accounts</h3>
            <div className="space-y-2.5">
              {data.recentUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-2 border-b last:border-0 border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{u.full_name}</p>
                    <p className="text-xs text-slate-500">{u.email} • {u.designation || u.role}</p>
                  </div>
                  <StatusBadge status={u.is_active ? 'active' : 'closed'} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 0b. ACCOUNTANT DASHBOARD (University ERP Coordination)
  if (user.role === 'accountant') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Accountant Fee Coordination Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Hostel fee status monitoring, payment verification, and pending dues tracking
          </p>
        </div>

        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-200">
          <strong>University ERP Scope Notice:</strong> {data.erp_note}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Total Billed" value={`₹${s.total_billed.toLocaleString()}`} subtitle={`${s.total_invoices} invoices`} icon={Receipt} accent="navy" onClick={() => navigate('/fees')} />
          <StatCard title="Total Collected" value={`₹${s.total_collected.toLocaleString()}`} subtitle={`${s.paid_count} paid invoices`} icon={CheckCircle2} accent="emerald" onClick={() => navigate('/fees')} />
          <StatCard title="Pending Dues" value={`₹${s.total_pending.toLocaleString()}`} subtitle="View unpaid dues" icon={AlertTriangle} accent="amber" onClick={() => navigate('/fees')} />
          <StatCard title="Overdue Invoices" value={s.overdue_count} subtitle="Past due date" icon={AlertTriangle} accent="rose" onClick={() => navigate('/fees')} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Recent Payments</h3>
            {data.recentPayments.length === 0 ? <EmptyState title="No payments recorded yet" /> : (
              <div className="space-y-2.5">
                {data.recentPayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2 border-b last:border-0 border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{p.student_name} ({p.roll_number})</p>
                      <p className="text-xs text-slate-500">{p.invoice_number} • {p.payment_method} • {p.reference_number || 'Manual'}</p>
                    </div>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">₹{Number(p.amount).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Top Pending Dues</h3>
            {data.pendingDues.length === 0 ? <EmptyState title="All fees cleared" /> : (
              <div className="space-y-2.5">
                {data.pendingDues.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2 border-b last:border-0 border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{d.student_name} ({d.roll_number})</p>
                      <p className="text-xs text-slate-500">{d.invoice_number} • Due {d.due_date}</p>
                    </div>
                    <span className="text-sm font-bold text-rose-600 dark:text-rose-400">₹{Number(d.balance).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 0c. MESS MANAGER DASHBOARD
  if (user.role === 'mess_manager') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Mess Manager Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Mess menu planning, food feedback monitoring, inventory stock, and food complaints</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Inventory Items" value={s.total_items} subtitle="Manage mess stock" icon={ClipboardList} accent="navy" onClick={() => navigate('/mess')} />
          <StatCard title="Low Stock Alerts" value={s.low_stock_count} subtitle="Needs restock" icon={AlertTriangle} accent="rose" onClick={() => navigate('/mess')} />
          <StatCard title="Food Quality Rating" value={`${s.avg_rating}/5`} subtitle={`${s.total_feedback} reviews`} icon={Star} accent="emerald" onClick={() => navigate('/mess-menu')} />
          <StatCard title="Open Food Complaints" value={s.open_food_complaints} subtitle="Mess Quality tickets" icon={MessageSquareWarning} accent="amber" onClick={() => navigate('/complaints')} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Low Stock Items & Suppliers</h3>
            {data.lowStockItems.length === 0 ? <EmptyState title="All mess stock levels healthy" /> : (
              <div className="space-y-2.5">
                {data.lowStockItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2 border-b last:border-0 border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{item.item_name}</p>
                      <p className="text-xs text-slate-500">{item.category} • Supplier: {item.supplier_name || 'External Vendor'}</p>
                    </div>
                    <span className="text-xs font-bold text-rose-600">{item.quantity} / {item.reorder_level} {item.unit}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Recent Mess Food Feedback</h3>
            {data.recentFeedback.length === 0 ? <EmptyState title="No food feedback yet" /> : (
              <div className="space-y-2.5">
                {data.recentFeedback.map((fb) => (
                  <div key={fb.id} className="py-2 border-b last:border-0 border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-900 dark:text-white capitalize">{fb.meal_type} — {fb.student_name}</span>
                      <span className="text-xs font-bold text-amber-600">{fb.rating}/5 ★</span>
                    </div>
                    {fb.comment && <p className="text-xs text-slate-500 mt-0.5">{fb.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 0d. MAINTENANCE STAFF DASHBOARD
  if (user.role === 'maintenance_staff') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Maintenance Staff Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Assigned hostel maintenance tickets, repair progress, and resolution history</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Total Requests" value={s.total_requests} subtitle="Maintenance tickets" icon={ClipboardList} accent="navy" onClick={() => navigate('/complaints')} />
          <StatCard title="Open Tickets" value={s.open_count} subtitle="Awaiting repair" icon={AlertTriangle} accent="rose" onClick={() => navigate('/complaints')} />
          <StatCard title="In Progress" value={s.in_progress_count} subtitle="Work underway" icon={MessageSquareWarning} accent="amber" onClick={() => navigate('/complaints')} />
          <StatCard title="Resolved" value={s.resolved_count} subtitle="Completed repairs" icon={CheckCircle2} accent="emerald" onClick={() => navigate('/complaints')} />
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Active & Recent Maintenance Requests</h3>
          {data.activeRequests.length === 0 ? <EmptyState title="No maintenance requests" /> : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.activeRequests.map((req) => (
                <div key={req.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={req.status} />
                      <StatusBadge status={req.priority} />
                      <span className="text-xs text-slate-500">{req.category} • Age: {req.age_hours}h</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">{req.title}</p>
                    <p className="text-xs text-slate-500">{req.asset_location || req.room_number || 'Hostel Campus'} • Reported by {req.student_name}</p>
                  </div>
                  <button onClick={() => navigate('/complaints')} className="btn-secondary text-xs shrink-0">Update Status</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 0e. VENDOR / SUPPLIER DASHBOARD
  if (user.role === 'vendor') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Vendor / Supplier Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track approved hostel supply orders, dispatch progress, and supplied item catalog
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Total Supply Orders" value={s.total_orders} subtitle="Warden approved" icon={ClipboardList} accent="navy" onClick={() => navigate('/vendor-orders')} />
          <StatCard title="Awaiting Dispatch" value={s.awaiting_dispatch} subtitle="Ready to ship" icon={AlertTriangle} accent="amber" onClick={() => navigate('/vendor-orders')} />
          <StatCard title="Dispatched" value={s.dispatched} subtitle="In transit" icon={CalendarCheck} accent="sky" onClick={() => navigate('/vendor-orders')} />
          <StatCard title="Delivered" value={s.delivered} subtitle="Completed supplies" icon={CheckCircle2} accent="emerald" onClick={() => navigate('/vendor-orders')} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Active & Recent Supply Orders</h3>
              <button onClick={() => navigate('/vendor-orders')} className="text-xs font-semibold text-blue-600 hover:underline">Manage All</button>
            </div>
            {data.orders.length === 0 ? <EmptyState title="No supply orders yet" /> : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.orders.map((o) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{o.item_name} ({o.requested_units} {o.unit})</p>
                      <p className="text-xs text-slate-500">Approved by {o.approved_by_name || 'Warden'}</p>
                    </div>
                    <StatusBadge status={o.delivery_status === 'delivered' ? 'resolved' : o.delivery_status === 'dispatched' ? 'in_progress' : 'pending'} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Hostel Mess Supply Catalog</h3>
            {data.suppliedItems.length === 0 ? <EmptyState title="No catalog items" /> : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.suppliedItems.map((it, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{it.item_name}</p>
                      <p className="text-xs text-slate-500">{it.category} • Unit: {it.unit}</p>
                    </div>
                    <span className="text-xs text-slate-400">{it.supplier_name || 'Vendor'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 1. ADMINISTRATOR DASHBOARD
  if (user.role === 'admin') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Administrator Overview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Hostel capacity, user accounts, and TQM quality indicators</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard title="Total Students" value={s.total_students} subtitle="View all students" icon={Users} accent="navy" onClick={() => navigate('/admin/students')} />
          <StatCard title="Total Rooms" value={s.total_rooms} subtitle="View all rooms" icon={BedDouble} accent="sky" onClick={() => navigate('/admin/rooms')} />
          <StatCard title="Occupied Rooms" value={s.occupied_rooms} subtitle="View occupied rooms" icon={DoorOpen} accent="amber" onClick={() => navigate('/admin/rooms?filter=occupied')} />
          <StatCard title="Available Beds" value={s.available_beds} subtitle={`${s.occupied_beds}/${s.total_beds} occupied`} icon={CheckCircle2} accent="emerald" onClick={() => navigate('/admin/rooms?filter=available')} />
          <StatCard title="Registered Users" value={s.total_users} subtitle={`TQM Score: ${s.tqm_avg_rating}/5`} icon={Star} accent="navy" onClick={() => navigate('/admin/users')} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Users by Stakeholder Role</h3>
            <div className="space-y-3">
              {data.roleBreakdown.map((r) => (
                <div key={r.role} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-sm font-medium capitalize text-slate-700 dark:text-slate-200">{r.role}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-navy-100 text-navy-800 dark:bg-blue-900/50 dark:text-blue-300">
                    {r.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Recently Registered Accounts</h3>
            <div className="space-y-3">
              {data.recentUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-2 border-b last:border-0 border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{u.full_name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs capitalize px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">{u.role}</span>
                    <StatusBadge status={u.is_active ? 'active' : 'closed'} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. WARDEN DASHBOARD
  if (user.role === 'warden') {
    const s = data.stats;
    const modalStudents = wardenModalType === 'inside'
      ? (data.presentStudents || [])
      : wardenModalType === 'on_leave'
        ? (data.onLeaveStudents || [])
        : [];
    const modalTitle = wardenModalType === 'inside'
      ? `Students Inside Hostel (${s.present_students})`
      : `Students on Approved Leave (${s.on_leave_students})`;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Warden Operations Dashboard</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Daily student presence, fee collections, mess alerts, and service requests</p>
          </div>
          <span className="inline-flex items-center self-start px-3 py-1 rounded-full text-xs font-semibold bg-navy-100 text-navy-800 dark:bg-blue-900/50 dark:text-blue-300">
            {user.designation || 'Warden'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <StatCard
            title="Students Inside Hostel"
            value={s.present_students}
            subtitle="Click to view student details"
            icon={CheckCircle2}
            accent="emerald"
            onClick={() => setWardenModalType('inside')}
          />
          <StatCard
            title="Students on Approved Leave"
            value={s.on_leave_students}
            subtitle="Click to view leave details"
            icon={CalendarCheck}
            accent="sky"
            onClick={() => setWardenModalType('on_leave')}
          />
          <StatCard title="Pending Outpass Requests" value={s.pending_outpass} subtitle="Review pending leaves" icon={ClipboardList} accent="amber" onClick={() => navigate('/requests?status=pending')} />
          <StatCard title="Pending Complaints" value={s.pending_complaints} subtitle="View open complaints" icon={MessageSquareWarning} accent="rose" onClick={() => navigate('/complaints?status=open')} />
          <StatCard title="Fee Collected" value={`₹${s.fee_collected.toLocaleString()}`} subtitle={`Pending: ₹${s.fee_pending.toLocaleString()}`} icon={Receipt} accent="emerald" onClick={() => navigate('/fees')} />
          <StatCard title="Mess Low-Stock Alerts" value={s.mess_alerts_count} subtitle="View low stock items" icon={AlertTriangle} accent={s.mess_alerts_count > 0 ? 'rose' : 'navy'} onClick={() => navigate('/mess?low_stock=true')} />
        </div>

        <Modal open={!!wardenModalType} onClose={() => setWardenModalType(null)} title={modalTitle} maxWidth="max-w-4xl">
          {modalStudents.length === 0 ? (
            <EmptyState title="No students in this category" subtitle="No matching active student records found." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Student</th>
                    <th className="px-3 py-2.5">Room / Bed</th>
                    <th className="px-3 py-2.5">{wardenModalType === 'on_leave' ? 'Approved Leave Dates' : 'Presence'}</th>
                    <th className="px-3 py-2.5">Latest Gate Activity</th>
                    <th className="px-3 py-2.5">Linked Parent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {modalStudents.map((st) => (
                    <tr key={st.id}>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{st.full_name}</p>
                        <p className="text-xs text-slate-500">{st.roll_number} • {st.department}</p>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {st.room_number ? (
                          <>
                            <p className="font-medium text-slate-800 dark:text-slate-200">{st.room_number} ({st.block_name})</p>
                            <p className="text-slate-500">Bed {st.bed_number}</p>
                          </>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {wardenModalType === 'on_leave' && st.leave_from ? (
                          <div>
                            <p className="font-medium text-sky-700 dark:text-sky-300">{st.leave_type} • {st.leave_destination}</p>
                            <p className="text-slate-500">{st.leave_from} → {st.leave_to}</p>
                          </div>
                        ) : (
                          <StatusBadge status={st.presence_status} />
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {st.last_gate_time ? (
                          <div>
                            <StatusBadge status={st.last_gate_action} />
                            <p className="text-slate-500 mt-1">{st.last_gate_checkpoint} • {st.last_gate_time}</p>
                          </div>
                        ) : (
                          <span className="text-slate-400">No gate logs</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {st.parent_name ? (
                          <div>
                            <p className="font-medium text-slate-800 dark:text-slate-200">{st.parent_name}</p>
                            <p className="text-slate-500">{st.parent_relationship}</p>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not linked</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Pending Leave / Outpass Requests</h3>
            {data.recentLeaves.length === 0 ? (
              <EmptyState title="No pending requests" subtitle="All leave requests have been reviewed." />
            ) : (
              <div className="space-y-3">
                {data.recentLeaves.map((req) => (
                  <div key={req.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {req.student_name} <span className="text-xs font-normal text-slate-500">({req.roll_number})</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">{req.request_type} • {req.destination}</p>
                    </div>
                    <StatusBadge status={req.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Mess Inventory Low-Stock Alerts</h3>
            {data.messAlerts.length === 0 ? (
              <EmptyState title="Inventory healthy" subtitle="All mess items are above reorder levels." />
            ) : (
              <div className="space-y-3">
                {data.messAlerts.map((item) => (
                  <div key={item.id} className="p-3 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">{item.item_name}</p>
                      <p className="text-xs text-rose-700 dark:text-rose-300">{item.category} • Reorder at {item.reorder_level} {item.unit}</p>
                    </div>
                    <span className="text-sm font-bold text-rose-700 dark:text-rose-300">{item.quantity} {item.unit}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. STUDENT DASHBOARD
  if (user.role === 'student') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Welcome, {user.full_name}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Roll No: {user.roll_number} • Personal Hostel Overview</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="My Room"
            value={data.room ? data.room.room_number : 'Unassigned'}
            subtitle={data.room ? `${data.room.block_name} • Bed ${data.room.bed_number}` : 'Contact Admin'}
            icon={BedDouble}
            accent="navy"
            onClick={() => setRoomModalOpen(true)}
          />
          <StatCard
            title="Attendance Rate"
            value={`${s.attendance_percentage}%`}
            subtitle={`${s.total_attendance_days} recorded days`}
            icon={CalendarCheck}
            accent="emerald"
            onClick={() => navigate('/attendance')}
          />
          <StatCard
            title="Pending Fee Dues"
            value={`₹${s.pending_fee_dues.toLocaleString()}`}
            subtitle={`Paid: ₹${s.total_fee_paid.toLocaleString()}`}
            icon={Receipt}
            accent={s.pending_fee_dues > 0 ? 'amber' : 'emerald'}
            onClick={() => navigate('/fees')}
          />
          <StatCard
            title="Open Requests / Issues"
            value={`${s.active_leaves} / ${s.open_complaints}`}
            subtitle="Pending Leaves / Open Complaints"
            icon={ClipboardList}
            accent="sky"
            onClick={() => navigate('/complaints')}
          />
        </div>

        <Modal open={roomModalOpen} onClose={() => setRoomModalOpen(false)} title="My Allocated Room Details">
          {!data.room ? (
            <EmptyState title="No room assigned" subtitle="Please contact the hostel administrator for room allocation." />
          ) : (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                <div>
                  <p className="text-xs text-slate-500">Room Number</p>
                  <p className="font-bold text-slate-900 dark:text-white">{data.room.room_number}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Block & Floor</p>
                  <p className="font-semibold">{data.room.block_name} • Floor {data.room.floor_number}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Room Type</p>
                  <p className="font-semibold">{data.room.room_type}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Bed Number</p>
                  <p className="font-semibold text-navy-800 dark:text-blue-300">{data.room.bed_number}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Allocated Date</p>
                  <p className="font-medium">{data.room.allocated_date}</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1">Amenities</p>
                <p className="text-slate-700 dark:text-slate-300">{data.room.amenities || 'Standard Hostel Amenities'}</p>
              </div>
            </div>
          )}
        </Modal>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Recent Leave & Outpass Status</h3>
            {data.latestRequests.length === 0 ? (
              <EmptyState title="No leave requests" />
            ) : (
              <div className="space-y-3">
                {data.latestRequests.map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{r.request_type} – {r.destination}</p>
                      <p className="text-xs text-slate-500">{r.from_datetime} → {r.to_datetime}</p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Latest Hostel Notices</h3>
            {data.latestNotices.length === 0 ? (
              <EmptyState title="No notices" />
            ) : (
              <div className="space-y-3">
                {data.latestNotices.map((n) => (
                  <div key={n.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-navy-100 text-navy-800 dark:bg-blue-900/40 dark:text-blue-300">
                        {n.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{n.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. PARENT DASHBOARD (STRICTLY READ-ONLY)
  if (user.role === 'parent') {
    const st = data.linkedStudent;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Parent Monitoring Portal</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Real-time presence, gate entry/exit updates, and approved leaves for your ward</p>
        </div>

        {!st ? (
          <div className="card p-8">
            <EmptyState title="No linked student found" subtitle="Please contact the hostel administrator to link your parent account to your student." />
          </div>
        ) : (
          <>
            <div className="card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Linked Student Profile</p>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">{st.full_name}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  Roll No: {st.roll_number} • {st.department} (Year {st.year_of_study})
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Room: {st.room_number ? `${st.room_number} (${st.block_name}, Bed ${st.bed_number})` : 'Unassigned'}
                </p>
              </div>
              <div className="flex flex-col sm:items-end gap-1.5">
                <span className="text-xs text-slate-500">Current Presence Status</span>
                <StatusBadge status={st.presence_status} />
              </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              <div className="card p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Latest Gate Entry / Exit Logs</h3>
                {data.gateLogs.length === 0 ? (
                  <EmptyState title="No gate logs recorded" />
                ) : (
                  <div className="space-y-3">
                    {data.gateLogs.map((g) => (
                      <div key={g.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{g.checkpoint_name}</p>
                          <p className="text-xs text-slate-500">{g.purpose || 'Standard checkpoint'} • {g.log_time}</p>
                        </div>
                        <StatusBadge status={g.action_type} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Approved Leave Requests</h3>
                {data.approvedLeaves.length === 0 ? (
                  <EmptyState title="No approved leaves" />
                ) : (
                  <div className="space-y-3">
                    {data.approvedLeaves.map((l) => (
                      <div key={l.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{l.request_type} – {l.destination}</p>
                          <StatusBadge status="approved" />
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{l.from_datetime} → {l.to_datetime}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // 5. SECURITY STAFF DASHBOARD (GATE CONSOLE)
  if (user.role === 'security') {
    const s = data.stats;
    const filtered = secStudents.filter((st) =>
      `${st.full_name} ${st.roll_number} ${st.room_number || ''}`.toLowerCase().includes(secSearch.toLowerCase())
    );

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Security Gate Console</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Search students, record gate entry/exit, and monitor live campus presence</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Students Inside" value={s.students_inside} icon={ShieldCheck} accent="emerald" />
          <StatCard title="Students Outside / Leave" value={s.students_outside} icon={LogOut} accent="amber" />
          <StatCard title="Recent Entries" value={s.recent_entries_count} subtitle="View checkpoint logs" icon={LogIn} accent="sky" onClick={() => navigate('/gate-logs')} />
          <StatCard title="Recent Exits" value={s.recent_exits_count} subtitle="View checkpoint logs" icon={LogOut} accent="rose" onClick={() => navigate('/gate-logs')} />
        </div>

        <div className="card p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search student by name, roll number, or room..."
                value={secSearch}
                onChange={(e) => setSecSearch(e.target.value)}
                className="input-field pl-10"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={secCheckpoint}
                onChange={(e) => setSecCheckpoint(e.target.value)}
                className="input-field w-40"
              >
                <option value="Main Gate">Main Gate</option>
                <option value="North Gate">North Gate</option>
                <option value="Hostel Block A">Hostel Block A</option>
              </select>
              <input
                type="text"
                placeholder="Purpose / Notes (optional)"
                value={secPurpose}
                onChange={(e) => setSecPurpose(e.target.value)}
                className="input-field w-52"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Presence</th>
                  <th className="px-4 py-3 text-right">Gate Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium">{st.roll_number}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{st.full_name}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{st.room_number || '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={st.presence_status} /></td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {st.presence_status === 'inside' ? (
                        <button
                          disabled={secSubmitting === st.id}
                          onClick={() => handleGateAction(st.id, 'exit')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Exit
                        </button>
                      ) : (
                        <button
                          disabled={secSubmitting === st.id}
                          onClick={() => handleGateAction(st.id, 'entry')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <LogIn className="w-3.5 h-3.5" /> Entry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
