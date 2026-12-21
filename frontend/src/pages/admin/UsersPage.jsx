import { useState, useEffect } from 'react';
import { UserPlus, Search, Power } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal, Pagination } from '../../components/UI';

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({ full_name: '', email: '', password: 'Password@123', role: 'warden', designation: 'Normal Warden', phone: '' });
  const [phoneError, setPhoneError] = useState('');

  const sanitizeTenDigits = (val) => val.replace(/\D/g, '').slice(0, 10);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users', { params: { role: roleFilter, search } });
      setUsers(res.data.data);
      setPage(1);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load users', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [roleFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!/^\d{10}$/.test(form.phone)) {
      const msg = 'Phone number must be exactly 10 digits.';
      setPhoneError(msg);
      showToast(msg, 'error');
      return;
    }
    setPhoneError('');
    try {
      await api.post('/admin/users', form);
      showToast('User account created successfully');
      setModalOpen(false);
      setForm({ full_name: '', email: '', password: 'Password@123', role: 'warden', designation: 'Normal Warden', phone: '' });
      fetchUsers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create user', 'error');
    }
  };

  const toggleStatus = async (id) => {
    try {
      const res = await api.patch(`/admin/users/${id}/toggle`);
      showToast(res.data.message);
      fetchUsers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    }
  };

  const updateDesignation = async (id, designation) => {
    try {
      const res = await api.patch(`/admin/users/${id}/designation`, { designation });
      showToast(res.data.message);
      fetchUsers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update designation', 'error');
    }
  };

  const perPage = 8;
  const filtered = users.filter((u) =>
    `${u.full_name} ${u.email}`.toLowerCase().includes(search.toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = filtered.slice((page - 1) * perPage, page * perPage);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">User Account Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Create, filter, and activate/deactivate stakeholder accounts</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="btn-primary">
          <UserPlus className="w-4 h-4" /> Add User Account
        </button>
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name or email..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="input-field pl-10"
            />
          </div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="input-field sm:w-48">
            <option value="all">All Roles</option>
            <option value="super_admin">College Admin</option>
            <option value="admin">Hostel Admin</option>
            <option value="warden">Warden</option>
            <option value="accountant">Accountant</option>
            <option value="mess_manager">Mess Manager</option>
            <option value="maintenance_staff">Maintenance Staff</option>
            <option value="student">Student</option>
            <option value="parent">Parent</option>
            <option value="security">Security Staff</option>
            <option value="vendor">Vendor / Supplier</option>
          </select>
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : paginated.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginated.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{u.full_name}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="px-4 py-3">
                        <span className="capitalize">{u.role}</span>
                        {u.role === 'warden' && (
                          <select
                            value={u.designation || 'Normal Warden'}
                            onChange={(e) => updateDesignation(u.id, e.target.value)}
                            className="ml-2 input-field w-40 py-0.5 px-2 text-xs inline-block"
                          >
                            <option value="Normal Warden">Normal Warden</option>
                            <option value="Assistant Warden">Assistant Warden</option>
                            <option value="Head Warden">Head Warden</option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{u.phone || '—'}</td>
                      <td className="px-4 py-3"><StatusBadge status={u.is_active ? 'active' : 'closed'} /></td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => toggleStatus(u.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Stakeholder Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
            <input required className="input-field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Email</label>
            <input type="email" required className="input-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Role</label>
              <select className="input-field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {isSuperAdmin && <option value="super_admin">College Admin</option>}
                {isSuperAdmin && <option value="admin">Hostel Admin</option>}
                <option value="warden">Warden</option>
                <option value="accountant">Accountant</option>
                <option value="mess_manager">Mess Manager</option>
                <option value="maintenance_staff">Maintenance Staff</option>
                <option value="parent">Parent</option>
                <option value="security">Security Staff</option>
                <option value="vendor">Vendor / Supplier</option>
                <option value="student">Student</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Phone (10 digits)</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                required
                placeholder="9876543210"
                className="input-field"
                value={form.phone}
                onChange={(e) => {
                  const cleaned = sanitizeTenDigits(e.target.value);
                  setForm({ ...form, phone: cleaned });
                  if (phoneError && /^\d{10}$/.test(cleaned)) setPhoneError('');
                }}
              />
              {phoneError && <p className="text-xs text-rose-600 mt-1">{phoneError}</p>}
            </div>
          </div>
          {form.role === 'warden' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Warden Designation</label>
              <select className="input-field" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })}>
                <option value="Normal Warden">Normal Warden</option>
                <option value="Assistant Warden">Assistant Warden</option>
                <option value="Head Warden">Head Warden</option>
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Initial Password</label>
            <input type="password" required className="input-field" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create User</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
