import { useState, useEffect } from 'react';
import { Plus } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function ComplaintsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [complaints, setComplaints] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  const [submitModal, setSubmitModal] = useState(false);
  const [resolveModal, setResolveModal] = useState(null);

  const [form, setForm] = useState({ category: 'Electrical', title: '', description: '', priority: 'medium' });
  const [resForm, setResForm] = useState({ status: 'in_progress', resolution_notes: '' });

  const isStaff = ['admin', 'warden'].includes(user?.role);

  const loadComplaints = async () => {
    setLoading(true);
    try {
      const reqs = [api.get('/complaints', { params: { status: statusFilter } })];
      if (user?.role === 'student') reqs.push(api.get('/requests'));
      const [cRes, rRes] = await Promise.all(reqs);
      setComplaints(cRes.data.data);
      if (rRes) setRequests(rRes.data.data);
    } catch (err) {
      showToast('Failed to load complaints', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComplaints();
  }, [statusFilter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/complaints', form);
      showToast('Complaint submitted successfully');
      setSubmitModal(false);
      setForm({ category: 'Electrical', title: '', description: '', priority: 'medium' });
      loadComplaints();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit complaint', 'error');
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/complaints/${resolveModal.id}/status`, resForm);
      showToast('Complaint status updated');
      setResolveModal(null);
      loadComplaints();
    } catch (err) {
      showToast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Student Complaint Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isStaff ? 'Track and resolve hostel maintenance and service complaints' : 'Report hostel issues and monitor resolution progress'}
          </p>
        </div>
        {user?.role === 'student' && (
          <button onClick={() => setSubmitModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Submit Complaint
          </button>
        )}
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-44">
            <option value="all">All Status</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        {loading ? <LoadingSpinner /> : complaints.length === 0 ? <EmptyState /> : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {complaints.map((c) => (
              <div key={c.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {c.category}
                    </span>
                    <StatusBadge status={c.priority} />
                    <StatusBadge status={c.status} />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">{c.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{c.description}</p>
                  {c.resolution_notes && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-lg mt-2">
                      <strong>Resolution Note:</strong> {c.resolution_notes}
                    </p>
                  )}
                  <p className="text-xs text-slate-400 pt-1">
                    {isStaff ? `${c.student_name} (${c.roll_number}) • ` : ''}Submitted {c.created_at}
                  </p>
                </div>

                {isStaff && (
                  <button
                    onClick={() => {
                      setResolveModal(c);
                      setResForm({ status: c.status, resolution_notes: c.resolution_notes || '' });
                    }}
                    className="btn-secondary shrink-0"
                  >
                    Update Status
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {user?.role === 'student' && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">My Leave & Outpass Requests (Type & Status)</h3>
          {requests.length === 0 ? <EmptyState title="No leave/outpass requests" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Request Type</th>
                    <th className="px-4 py-2.5">Destination</th>
                    <th className="px-4 py-2.5">Duration</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-medium">{r.request_type}</td>
                      <td className="px-4 py-2.5">{r.destination}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{r.from_datetime} → {r.to_datetime}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Submit Complaint Modal */}
      <Modal open={submitModal} onClose={() => setSubmitModal(false)} title="Submit Hostel Complaint">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="Electrical">Electrical</option>
                <option value="Plumbing">Plumbing</option>
                <option value="Cleanliness">Cleanliness</option>
                <option value="Mess Quality">Mess Quality</option>
                <option value="Wi-Fi & Internet">Wi-Fi & Internet</option>
                <option value="Security">Security</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Priority</label>
              <select className="input-field" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Title</label>
            <input required className="input-field" placeholder="Brief summary of the issue" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea required rows="3" className="input-field" placeholder="Provide location and details..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubmitModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Submit Complaint</button>
          </div>
        </form>
      </Modal>

      {/* Update Status Modal */}
      <Modal open={!!resolveModal} onClose={() => setResolveModal(null)} title="Update Complaint Resolution">
        <form onSubmit={handleUpdateStatus} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Resolution Status</label>
            <select className="input-field" value={resForm.status} onChange={(e) => setResForm({ ...resForm, status: e.target.value })}>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Resolution Notes</label>
            <textarea rows="3" className="input-field" placeholder="Describe action taken..." value={resForm.resolution_notes} onChange={(e) => setResForm({ ...resForm, resolution_notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setResolveModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Update</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
