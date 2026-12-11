import { useState, useEffect } from 'react';
import { CalendarCheck, Plus } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function AttendancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];
  const [form, setForm] = useState({ student_id: '', attendance_date: todayStr, status: 'present', remarks: '' });

  const isStaff = ['admin', 'warden'].includes(user?.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const reqs = [api.get('/attendance', { params: dateFilter ? { date: dateFilter } : {} })];
      if (isStaff) reqs.push(api.get('/admin/students'));
      const [attRes, stRes] = await Promise.all(reqs);
      setRecords(attRes.data.data);
      if (stRes) setStudents(stRes.data.data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load attendance', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [dateFilter]);

  const handleMark = async (e) => {
    e.preventDefault();
    try {
      await api.post('/attendance', form);
      showToast('Attendance recorded successfully');
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to mark attendance', 'error');
    }
  };

  const handleQuickUpdate = async (id, newStatus) => {
    try {
      await api.put(`/attendance/${id}`, { status: newStatus });
      showToast('Attendance updated');
      loadData();
    } catch (err) {
      showToast('Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Digital Attendance Register</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isStaff ? 'Mark daily student attendance (duplicate date entries prevented)' : 'View your personal attendance history'}
          </p>
        </div>
        {isStaff && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Mark Attendance
          </button>
        )}
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <CalendarCheck className="w-4 h-4 text-slate-400" />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="input-field w-48"
          />
          {dateFilter && (
            <button onClick={() => setDateFilter('')} className="btn-secondary py-1.5 px-3 text-xs">
              Clear Filter
            </button>
          )}
        </div>

        {loading ? <LoadingSpinner /> : records.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Status</th>
                  {isStaff && <th className="px-4 py-3 text-right">Quick Update</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">{r.attendance_date}</td>
                    <td className="px-4 py-3">{r.roll_number}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{r.student_name}</td>
                    <td className="px-4 py-3">{r.room_number || '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    {isStaff && (
                      <td className="px-4 py-3 text-right">
                        <select
                          value={r.status}
                          onChange={(e) => handleQuickUpdate(r.id, e.target.value)}
                          className="input-field w-32 py-1 text-xs inline-block"
                        >
                          <option value="present">Present</option>
                          <option value="absent">Absent</option>
                          <option value="late">Late</option>
                          <option value="on_leave">On Leave</option>
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Mark Student Attendance">
        <form onSubmit={handleMark} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Student</label>
            <select required className="input-field" value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
              <option value="">-- Select Student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.roll_number})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Date</label>
              <input type="date" required className="input-field" value={form.attendance_date} onChange={(e) => setForm({ ...form, attendance_date: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <select className="input-field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="late">Late</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Remarks</label>
            <input className="input-field" placeholder="Optional notes" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Attendance</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
