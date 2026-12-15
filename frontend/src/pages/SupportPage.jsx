import { useState, useEffect } from 'react';
import { HelpCircle, Send } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState, StatusBadge } from '../components/UI';

export default function SupportPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = ['super_admin', 'admin'].includes(user?.role);

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ subject: '', category: 'Technical', message: '' });
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/common/support');
      setTickets(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      showToast('Failed to load support tickets', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/common/support', form);
      showToast(res.data.message);
      setForm({ subject: '', category: 'Technical', message: '' });
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatus = async (id, status) => {
    try {
      await api.patch(`/common/support/${id}`, { status });
      showToast('Ticket status updated');
      load();
    } catch {
      showToast('Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <HelpCircle className="w-5 h-5" /> Help & Support
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Report technical issues or request assistance with your hostel portal account
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Submit a Support Request</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Subject</label>
            <input required placeholder="Briefly describe the issue" className="input-field" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Category</label>
            <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="Technical">Technical</option>
              <option value="Account Access">Account Access</option>
              <option value="Hostel Operations">Hostel Operations</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Details</label>
          <textarea required rows={3} placeholder="Explain what happened..." className="input-field" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        </div>
        <button type="submit" disabled={submitting} className="btn-primary">
          <Send className="w-4 h-4" /> {submitting ? 'Submitting...' : 'Submit Ticket'}
        </button>
      </form>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {isAdmin ? 'All Support Tickets' : 'My Support Requests'}
          </h3>
        </div>
        {loading ? (
          <LoadingSpinner />
        ) : tickets.length === 0 ? (
          <EmptyState title="No support tickets" subtitle="Submit a ticket above if you need help." />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {tickets.map((t) => (
              <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={t.status} />
                    <span className="text-xs font-medium text-slate-500">{t.category}</span>
                    {isAdmin && <span className="text-xs text-slate-400">by {t.user_name} ({t.user_role})</span>}
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-white">{t.subject}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{t.message}</p>
                </div>
                {isAdmin && (
                  <select
                    value={t.status}
                    onChange={(e) => handleStatus(t.id, e.target.value)}
                    className="input-field w-36 py-1 text-xs shrink-0"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
