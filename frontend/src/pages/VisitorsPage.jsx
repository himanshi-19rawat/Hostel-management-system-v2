import { useState, useEffect } from 'react';
import { UserPlus, LogOut, Search } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { LoadingSpinner, EmptyState, Modal, StatusBadge } from '../components/UI';

export default function VisitorsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { lastEvent } = useSocket();
  const [visitors, setVisitors] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);

  const canManage = ['super_admin', 'security', 'warden', 'admin'].includes(user?.role);

  const emptyForm = {
    student_id: '', visitor_name: '', visitor_phone: '', relationship: 'Relative', purpose: '', id_proof_type: 'Aadhaar', id_proof_number: '', notes: ''
  };
  const [form, setForm] = useState(emptyForm);

  const loadData = async () => {
    setLoading(true);
    try {
      const reqs = [api.get('/visitors', { params: { status: statusFilter } })];
      if (canManage) reqs.push(api.get('/gate/students'));
      const [vRes, sRes] = await Promise.all(reqs);
      setVisitors(vRes.data.data);
      if (sRes) setStudents(sRes.data.data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load visitors', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  useEffect(() => {
    if (lastEvent?.type === 'visitor:update') {
      loadData();
    }
  }, [lastEvent]);

  const handleCheckIn = async (e) => {
    e.preventDefault();
    if (!/^\d{10}$/.test(form.visitor_phone)) {
      showToast('Visitor phone must be exactly 10 digits.', 'error');
      return;
    }
    try {
      const res = await api.post('/visitors/check-in', form);
      showToast(res.data.message);
      setModalOpen(false);
      setForm(emptyForm);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Check-in failed', 'error');
    }
  };

  const handleCheckOut = async (id) => {
    try {
      const res = await api.patch(`/visitors/${id}/check-out`);
      showToast(res.data.message);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Check-out failed', 'error');
    }
  };

  const filtered = visitors.filter((v) =>
    `${v.visitor_name} ${v.visitor_phone} ${v.student_name} ${v.roll_number}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {user?.role === 'parent' ? 'Authorized Visitor Updates (Read-Only)' : 'Real-Time Visitor Management'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Live visitor check-in/check-out records synchronized in real time</p>
        </div>
        {canManage && (
          <button onClick={() => { setForm(emptyForm); setModalOpen(true); }} className="btn-primary">
            <UserPlus className="w-4 h-4" /> Visitor Check-In
          </button>
        )}
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="text" placeholder="Search visitor or student..." value={search} onChange={(e) => setSearch(e.target.value)} className="input-field pl-10" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field sm:w-44">
            <option value="all">All Visitors</option>
            <option value="checked_in">Checked In</option>
            <option value="checked_out">Checked Out</option>
          </select>
        </div>

        {loading ? <LoadingSpinner /> : filtered.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3">Visitor</th>
                  <th className="px-4 py-3">Visiting Student</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3">Check-In / Out</th>
                  <th className="px-4 py-3">Status</th>
                  {canManage && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{v.visitor_name}</p>
                      <p className="text-xs text-slate-500">{v.relationship} • {v.visitor_phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{v.student_name}</p>
                      <p className="text-xs text-slate-500">{v.roll_number} {v.room_number ? `• ${v.room_number}` : ''}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{v.purpose}</td>
                    <td className="px-4 py-3 text-xs font-mono">
                      <div>In: {v.check_in_time}</div>
                      {v.check_out_time && <div className="text-slate-500">Out: {v.check_out_time}</div>}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={v.status === 'checked_in' ? 'inside' : 'closed'} /></td>
                    {canManage && (
                      <td className="px-4 py-3 text-right">
                        {v.status === 'checked_in' && (
                          <button onClick={() => handleCheckOut(v.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold">
                            <LogOut className="w-3.5 h-3.5" /> Check Out
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log Visitor Check-In">
        <form onSubmit={handleCheckIn} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Student Being Visited</label>
            <select required className="input-field" value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
              <option value="">-- Select Student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.roll_number})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Visitor Name</label>
              <input required className="input-field" value={form.visitor_name} onChange={(e) => setForm({ ...form, visitor_name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone (10 digits)</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                required
                placeholder="9876543210"
                className="input-field"
                value={form.visitor_phone}
                onChange={(e) => setForm({ ...form, visitor_phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Relationship</label>
              <input className="input-field" value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ID Proof Type</label>
              <select className="input-field" value={form.id_proof_type} onChange={(e) => setForm({ ...form, id_proof_type: e.target.value })}>
                <option value="Aadhaar">Aadhaar</option>
                <option value="PAN">PAN</option>
                <option value="Driving License">Driving License</option>
                <option value="Passport">Passport</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Purpose of Visit</label>
            <input required className="input-field" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Check In Visitor</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
