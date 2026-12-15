import { useState, useEffect } from 'react';
import { Plus, Pin, Trash2, Calendar } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function NoticesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { lastEvent } = useSocket();
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '', content: '', category: 'General', target_audience: 'all', event_date: '', is_pinned: false
  });

  const isStaff = ['super_admin', 'admin', 'warden'].includes(user?.role);

  const loadNotices = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notices');
      setNotices(res.data.data);
    } catch {
      showToast('Failed to load notices', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotices();
  }, []);

  useEffect(() => {
    if (lastEvent?.type === 'notice:new') {
      loadNotices();
    }
  }, [lastEvent]);

  const handlePublish = async (e) => {
    e.preventDefault();
    try {
      await api.post('/notices', form);
      showToast('Notice published');
      setModalOpen(false);
      setForm({ title: '', content: '', category: 'General', target_audience: 'all', event_date: '', is_pinned: false });
      loadNotices();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to publish notice', 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/notices/${id}`);
      showToast('Notice deleted');
      loadNotices();
    } catch {
      showToast('Failed to delete notice', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Notice Board & Campus Calendar</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Official hostel announcements, events, and scheduled activities</p>
        </div>
        {isStaff && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Publish Notice
          </button>
        )}
      </div>

      {loading ? <LoadingSpinner /> : notices.length === 0 ? <EmptyState /> : (
        <div className="grid md:grid-cols-2 gap-4">
          {notices.map((n) => (
            <div key={n.id} className="card p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    {n.is_pinned === 1 && <Pin className="w-4 h-4 text-amber-500" />}
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-navy-50 text-navy-800 dark:bg-blue-900/40 dark:text-blue-300">
                      {n.category}
                    </span>
                    <span className="text-xs text-slate-400 capitalize">Audience: {n.target_audience}</span>
                  </div>
                  {isStaff && (
                    <button onClick={() => handleDelete(n.id)} className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{n.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">{n.content}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>By {n.posted_by_name || 'Administration'}</span>
                {n.event_date && (
                  <span className="inline-flex items-center gap-1 font-medium text-navy-800 dark:text-blue-300">
                    <Calendar className="w-3.5 h-3.5" /> Event: {n.event_date}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Publish Hostel Notice">
        <form onSubmit={handlePublish} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Title</label>
            <input required className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="General">General</option>
                <option value="Event">Event</option>
                <option value="Urgent">Urgent</option>
                <option value="Fee">Fee</option>
                <option value="Mess">Mess</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Audience</label>
              <select className="input-field" value={form.target_audience} onChange={(e) => setForm({ ...form, target_audience: e.target.value })}>
                <option value="all">All Stakeholders</option>
                <option value="students">Students Only</option>
                <option value="parents">Parents Only</option>
                <option value="staff">Staff Only</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Event / Effective Date (optional)</label>
            <input type="date" className="input-field" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Content</label>
            <textarea required rows="3" className="input-field" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={form.is_pinned} onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })} />
            Pin this notice to top
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Publish</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
