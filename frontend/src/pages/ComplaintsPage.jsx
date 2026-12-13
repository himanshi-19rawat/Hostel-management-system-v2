import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function ComplaintsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const statusFilter = searchParams.get('status') || 'all';
  const kindFilter = searchParams.get('kind') || 'all';

  const [submitModal, setSubmitModal] = useState(false);
  const [resolveModal, setResolveModal] = useState(null);

  const [form, setForm] = useState({ category: 'Electrical', request_kind: 'complaint', asset_location: '', title: '', description: '', priority: 'medium' });
  const [resForm, setResForm] = useState({ status: 'in_progress', resolution_notes: '' });

  const isStaff = ['admin', 'warden'].includes(user?.role);

  const loadComplaints = async () => {
    setLoading(true);
    try {
      const res = await api.get('/complaints', { params: { status: statusFilter, kind: kindFilter !== 'all' ? kindFilter : undefined } });
      setComplaints(res.data.data);
    } catch {
      showToast('Failed to load complaints', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComplaints();
  }, [statusFilter, kindFilter]);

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
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
          {[
            { key: 'all', label: 'All' },
            { key: 'complaint', label: 'Complaints' },
            { key: 'maintenance', label: 'Maintenance Requests' }
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (tab.key === 'all') next.delete('kind');
                else next.set('kind', tab.key);
                setSearchParams(next);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${kindFilter === tab.key ? 'bg-navy-800 text-white dark:bg-blue-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
            >
              {tab.label}
            </button>
          ))}
          <select value={statusFilter} onChange={(e) => {
            const next = new URLSearchParams(searchParams);
            if (e.target.value === 'all') next.delete('status');
            else next.set('status', e.target.value);
            setSearchParams(next);
          }} className="input-field w-40 ml-auto">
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

      {/* Submit Complaint Modal */}
      <Modal open={submitModal} onClose={() => setSubmitModal(false)} title="Submit Hostel Complaint">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Request Type</label>
              <select className="input-field" value={form.request_kind} onChange={(e) => setForm({ ...form, request_kind: e.target.value })}>
                <option value="complaint">Complaint</option>
                <option value="maintenance">Maintenance Request</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Location (Room / Block)</label>
              <input placeholder="e.g., Block A - A-101" className="input-field" value={form.asset_location} onChange={(e) => setForm({ ...form, asset_location: e.target.value })} />
            </div>
          </div>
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
