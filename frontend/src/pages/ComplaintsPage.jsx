import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Star, RotateCcw, Clock } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../components/UI';

const formatAge = (hours) => {
  if (hours === null || hours === undefined) return '—';
  const h = Number(hours);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
};

export default function ComplaintsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { lastEvent } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const statusFilter = searchParams.get('status') || 'all';
  const kindFilter = searchParams.get('kind') || 'all';

  const [submitModal, setSubmitModal] = useState(false);
  const [resolveModal, setResolveModal] = useState(null);
  const [rateModal, setRateModal] = useState(null);
  const [reopenModal, setReopenModal] = useState(null);

  const [form, setForm] = useState({ category: 'Electrical', request_kind: 'complaint', asset_location: '', title: '', description: '', priority: 'medium' });
  const [resForm, setResForm] = useState({ status: 'in_progress', resolution_notes: '' });
  const [rateForm, setRateForm] = useState({ rating: 5, comment: '' });
  const [reopenReason, setReopenReason] = useState('');

  const isStaff = ['super_admin', 'admin', 'warden', 'mess_manager', 'maintenance_staff'].includes(user?.role);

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

  useEffect(() => {
    if (lastEvent?.type === 'complaint:update') {
      loadComplaints();
    }
  }, [lastEvent]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/complaints', form);
      showToast(res.data.message);
      setSubmitModal(false);
      setForm({ category: 'Electrical', request_kind: 'complaint', asset_location: '', title: '', description: '', priority: 'medium' });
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

  const handleRate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post(`/complaints/${rateModal.id}/rating`, rateForm);
      showToast(res.data.message);
      setRateModal(null);
      setRateForm({ rating: 5, comment: '' });
      loadComplaints();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit rating', 'error');
    }
  };

  const handleReopen = async (e) => {
    e.preventDefault();
    try {
      const res = await api.patch(`/complaints/${reopenModal.id}/reopen`, { reason: reopenReason });
      showToast(res.data.message);
      setReopenModal(null);
      setReopenReason('');
      loadComplaints();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to reopen complaint', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Complaints & Maintenance Requests</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isStaff ? 'Track ageing, resolution times, reopenings, and student satisfaction ratings' : 'Submit issues, track resolution speed, rate service, or reopen unresolved tickets'}
          </p>
        </div>
        {user?.role === 'student' && (
          <button onClick={() => setSubmitModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Submit Complaint / Maint.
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
          <select
            value={statusFilter}
            onChange={(e) => {
              const next = new URLSearchParams(searchParams);
              if (e.target.value === 'all') next.delete('status');
              else next.set('status', e.target.value);
              setSearchParams(next);
            }}
            className="input-field w-40 ml-auto"
          >
            <option value="all">All Status</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        {loading ? <LoadingSpinner /> : complaints.length === 0 ? <EmptyState /> : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {complaints.map((c) => {
              const isDone = ['resolved', 'closed'].includes(c.status);
              return (
                <div key={c.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-navy-50 text-navy-800 dark:bg-blue-900/40 dark:text-blue-300 capitalize">
                        {c.request_kind || 'complaint'}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {c.category}
                      </span>
                      <StatusBadge status={c.priority} />
                      <StatusBadge status={c.status} />
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        <Clock className="w-3 h-3" />
                        {isDone && c.resolution_hours !== null
                          ? `Resolved in ${c.resolution_hours}h`
                          : `Age: ${formatAge(c.age_hours)}`}
                      </span>
                      {c.reopened_count > 0 && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                          Reopened ×{c.reopened_count}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{c.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{c.description}</p>
                    {c.asset_location && <p className="text-xs text-slate-500">Location: {c.asset_location}</p>}
                    {c.resolution_notes && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-lg">
                        <strong>Resolution Note:</strong> {c.resolution_notes}
                      </p>
                    )}
                    {c.satisfaction_rating && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 font-semibold">
                        <Star className="w-3.5 h-3.5 fill-amber-500" /> Student Rating: {c.satisfaction_rating}/5
                        {c.satisfaction_comment ? ` — "${c.satisfaction_comment}"` : ''}
                      </p>
                    )}
                    <p className="text-xs text-slate-400">
                      {isStaff ? `${c.student_name} (${c.roll_number}) • ` : ''}Submitted {c.created_at}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    {isStaff && (
                      <button
                        onClick={() => {
                          setResolveModal(c);
                          setResForm({ status: c.status, resolution_notes: c.resolution_notes || '' });
                        }}
                        className="btn-secondary text-xs"
                      >
                        Update Status
                      </button>
                    )}
                    {user?.role === 'student' && isDone && !c.satisfaction_rating && (
                      <button
                        onClick={() => {
                          setRateModal(c);
                          setRateForm({ rating: 5, comment: '' });
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-xs font-semibold"
                      >
                        <Star className="w-3.5 h-3.5" /> Rate Resolution
                      </button>
                    )}
                    {isDone && (
                      <button
                        onClick={() => {
                          setReopenModal(c);
                          setReopenReason('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/40 text-xs font-semibold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Submit Complaint / Maintenance Modal */}
      <Modal open={submitModal} onClose={() => setSubmitModal(false)} title="Submit Complaint or Maintenance Request">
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
            <button type="submit" className="btn-primary">Submit</button>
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

      {/* Rate Satisfaction Modal */}
      <Modal open={!!rateModal} onClose={() => setRateModal(null)} title={`Rate Resolution — ${rateModal?.title}`}>
        <form onSubmit={handleRate} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Satisfaction Rating (1–5)</label>
            <select className="input-field" value={rateForm.rating} onChange={(e) => setRateForm({ ...rateForm, rating: Number(e.target.value) })}>
              <option value={5}>5 - Very Satisfied</option>
              <option value={4}>4 - Satisfied</option>
              <option value={3}>3 - Neutral</option>
              <option value={2}>2 - Unsatisfied</option>
              <option value={1}>1 - Very Unsatisfied</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Comment (optional)</label>
            <textarea rows="2" className="input-field" value={rateForm.comment} onChange={(e) => setRateForm({ ...rateForm, comment: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRateModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Submit Rating</button>
          </div>
        </form>
      </Modal>

      {/* Reopen Modal */}
      <Modal open={!!reopenModal} onClose={() => setReopenModal(null)} title={`Reopen Ticket — ${reopenModal?.title}`}>
        <form onSubmit={handleReopen} className="space-y-3">
          <p className="text-xs text-slate-500">Provide a reason why this resolved ticket needs further attention.</p>
          <textarea required rows="3" placeholder="e.g., Issue recurred after 2 days..." className="input-field" value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReopenModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary bg-rose-600 hover:bg-rose-500">Confirm Reopen</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
