import { useState, useEffect } from 'react';
import { Bell, CheckCheck, Circle } from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState } from '../components/UI';

export default function NotificationsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/common/notifications');
      setItems(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      showToast('Failed to load notifications', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleRead = async (n) => {
    try {
      await api.patch(`/common/notifications/${n.id}/read`, { is_read: n.is_read ? 0 : 1 });
      load();
    } catch {
      showToast('Failed to update notification', 'error');
    }
  };

  const markAllRead = async () => {
    try {
      const res = await api.patch('/common/notifications/read-all');
      showToast(res.data.message);
      load();
    } catch {
      showToast('Action failed', 'error');
    }
  };

  const unreadCount = items.filter((i) => !i.is_read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-5 h-5" /> Notification Centre
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button onClick={markAllRead} className="btn-secondary">
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
        )}
      </div>

      <div className="card">
        {loading ? (
          <LoadingSpinner />
        ) : items.length === 0 ? (
          <EmptyState title="No notifications" subtitle="You're all caught up!" />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${!n.is_read ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''}`}
              >
                <div className="flex items-start gap-3">
                  <Circle className={`w-2.5 h-2.5 mt-2 shrink-0 ${!n.is_read ? 'fill-blue-600 text-blue-600' : 'text-slate-300'}`} />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                    <p className="text-xs text-slate-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleRead(n)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                >
                  {n.is_read ? 'Mark unread' : 'Mark read'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
