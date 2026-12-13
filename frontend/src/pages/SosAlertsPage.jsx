import { useState, useEffect } from 'react';
import { ShieldAlert, CheckCircle2, Radio } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { LoadingSpinner, EmptyState, StatusBadge } from '../components/UI';

export default function SosAlertsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { lastEvent, connected } = useSocket();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [location, setLocation] = useState('');
  const [message, setMessage] = useState('');
  const [triggering, setTriggering] = useState(false);

  const isResponder = ['warden', 'security', 'admin'].includes(user?.role);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await api.get('/sos');
      setAlerts(res.data.data);
    } catch {
      showToast('Failed to load SOS alerts', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  useEffect(() => {
    if (lastEvent?.type === 'sos:new' || lastEvent?.type === 'sos:update') {
      loadAlerts();
    }
  }, [lastEvent]);

  const handleTrigger = async (e) => {
    e.preventDefault();
    setTriggering(true);
    try {
      const res = await api.post('/sos', {
        location: location || 'Hostel Room / Corridor',
        message: message || 'Immediate emergency assistance needed!'
      });
      showToast(res.data.message);
      setLocation('');
      setMessage('');
      loadAlerts();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to trigger SOS', 'error');
    } finally {
      setTriggering(false);
    }
  };

  const handleStatus = async (id, status) => {
    try {
      const res = await api.patch(`/sos/${id}/status`, { status });
      showToast(res.data.message);
      loadAlerts();
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-rose-600" />
            {user?.role === 'parent' ? 'Emergency Notifications (Read-Only)' : 'Emergency SOS Alerts'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Real-time emergency notification board connected via Socket.IO</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${connected ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-slate-200 text-slate-600'}`}>
          <Radio className="w-3.5 h-3.5" /> {connected ? 'Live Alerts Connected' : 'Connecting...'}
        </span>
      </div>

      {user?.role === 'student' && (
        <form onSubmit={handleTrigger} className="card p-5 border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 space-y-3">
          <h3 className="text-sm font-bold text-rose-800 dark:text-rose-200">Trigger Emergency SOS Alert</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <input placeholder="Your Location (e.g., Room A-101)" className="input-field" value={location} onChange={(e) => setLocation(e.target.value)} />
            <input placeholder="Brief Emergency Details" className="input-field" value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <button type="submit" disabled={triggering} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm shadow">
            <ShieldAlert className="w-4 h-4" /> {triggering ? 'Sending SOS...' : 'SEND EMERGENCY SOS NOW'}
          </button>
        </form>
      )}

      <div className="card">
        {loading ? <LoadingSpinner /> : alerts.length === 0 ? <EmptyState title="No emergency alerts" subtitle="All clear across the hostel campus." /> : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {alerts.map((a) => (
              <div key={a.id} className={`p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${a.status === 'active' ? 'bg-rose-50/60 dark:bg-rose-950/30' : ''}`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={a.status === 'active' ? 'urgent' : a.status === 'acknowledged' ? 'in_progress' : 'resolved'} />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{a.location}</span>
                    <span className="text-xs text-slate-400">{a.created_at}</span>
                  </div>
                  <p className="font-bold text-slate-900 dark:text-white">{a.triggered_by_name} {a.roll_number ? `(${a.roll_number})` : ''} {a.room_number ? `• ${a.room_number}` : ''}</p>
                  <p className="text-sm text-slate-700 dark:text-slate-200">{a.message}</p>
                  {a.resolved_by_name && <p className="text-xs text-emerald-600">Resolved by {a.resolved_by_name}</p>}
                </div>

                {isResponder && a.status !== 'resolved' && (
                  <div className="flex gap-2 shrink-0">
                    {a.status === 'active' && (
                      <button onClick={() => handleStatus(a.id, 'acknowledged')} className="btn-secondary text-xs">
                        Acknowledge
                      </button>
                    )}
                    <button onClick={() => handleStatus(a.id, 'resolved')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
