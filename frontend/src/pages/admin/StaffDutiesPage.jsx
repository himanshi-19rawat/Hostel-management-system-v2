import { useState, useEffect } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, EmptyState, Modal, StatusBadge } from '../../components/UI';

export default function StaffDutiesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { showToast } = useToast();

  const [duties, setDuties] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const emptyForm = {
    staff_user_id: '',
    duty_title: '',
    shift: 'Morning',
    duty_date: new Date().toISOString().split('T')[0],
    notes: ''
  };
  const [form, setForm] = useState(emptyForm);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/operations/duties');
      setDuties(Array.isArray(res.data?.data) ? res.data.data : []);
      setStaff(Array.isArray(res.data?.staff) ? res.data.staff : []);
    } catch {
      showToast('Failed to load staff duties', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAssign = async (e) => {
    e.preventDefault();
    try {
      await api.post('/operations/duties', form);
      showToast('Staff duty assigned');
      setModalOpen(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to assign duty', 'error');
    }
  };

  const handleStatus = async (id, status) => {
    try {
      await api.patch(`/operations/duties/${id}/status`, { status });
      showToast('Duty status updated');
      load();
    } catch {
      showToast('Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-5 h-5" /> Staff Duty & Shift Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Schedule shifts, assign responsibilities, and track duty completion across hostel staff
          </p>
        </div>
        {isAdmin && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Assign Duty
          </button>
        )}
      </div>

      <div className="card">
        {loading ? <LoadingSpinner /> : duties.length === 0 ? <EmptyState title="No duty shifts assigned yet" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Duty</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {duties.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{d.duty_date}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{d.staff_name}</td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-600 dark:text-slate-300">{(d.staff_role || '').replace('_', ' ')}</td>
                    <td className="px-4 py-3">{d.duty_title}</td>
                    <td className="px-4 py-3 text-xs font-medium">{d.shift}</td>
                    <td className="px-4 py-3"><StatusBadge status={d.status === 'completed' ? 'resolved' : d.status === 'absent' ? 'rejected' : 'pending'} /></td>
                    <td className="px-4 py-3 text-right">
                      <select
                        value={d.status}
                        onChange={(e) => handleStatus(d.id, e.target.value)}
                        className="input-field w-32 py-1 text-xs inline-block"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="absent">Absent</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Assign Staff Duty & Shift">
        <form onSubmit={handleAssign} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Staff Member</label>
            <select required className="input-field" value={form.staff_user_id} onChange={(e) => setForm({ ...form, staff_user_id: e.target.value })}>
              <option value="">-- Select Staff --</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.designation || s.role.replace('_', ' ')})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Duty Title</label>
            <input required placeholder="e.g., Main Gate Night Watch" className="input-field" value={form.duty_title} onChange={(e) => setForm({ ...form, duty_title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Shift</label>
              <select className="input-field" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })}>
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
                <option value="Night">Night</option>
                <option value="Full Day">Full Day</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Date</label>
              <input type="date" required className="input-field" value={form.duty_date} onChange={(e) => setForm({ ...form, duty_date: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Notes</label>
            <textarea rows={2} className="input-field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Assign Duty</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
