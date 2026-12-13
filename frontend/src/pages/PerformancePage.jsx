import { useState, useEffect } from 'react';
import { Award, CalendarCheck, Receipt, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatCard, LoadingSpinner, EmptyState, StatusBadge } from '../components/UI';

export default function PerformancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/performance')
      .then((res) => {
        setData(res.data.data);
        setSummary(res.data.summary);
      })
      .catch(() => showToast('Failed to load performance analytics', 'error'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {user?.role === 'admin' ? 'Overall Student Performance & Activity Dashboard' : 'Student Performance & Activity'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Composite TQM score derived from real attendance rate (60%) and fee compliance (40%)
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Avg Quality Score" value={`${summary.avg_quality_score} / 100`} icon={Award} accent="navy" />
          <StatCard title="Avg Attendance" value={`${summary.avg_attendance}%`} icon={CalendarCheck} accent="emerald" />
          <StatCard title="Fee Compliance" value={`${summary.avg_fee_compliance}%`} icon={Receipt} accent="sky" />
          <StatCard title="Gate & Visitor Activity" value={`${summary.total_gate_events} / ${summary.total_visitors}`} subtitle="Gate Logs / Visitors" icon={Activity} accent="amber" />
        </div>
      )}

      {data.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Attendance % & Quality Score Overview</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.slice(0, 12)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="roll_number" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="attendance_pct" name="Attendance %" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="quality_score" name="Quality Score" fill="#102a43" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card">
        {data.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Presence</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3">Fee Compliance</th>
                  <th className="px-4 py-3">Gate / Visitors</th>
                  <th className="px-4 py-3 text-right">Quality Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.map((s) => (
                  <tr key={s.student_id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{s.full_name}</p>
                      <p className="text-xs text-slate-500">{s.roll_number} • {s.department}</p>
                    </td>
                    <td className="px-4 py-3">{s.room_number || '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.presence_status} /></td>
                    <td className="px-4 py-3 font-medium text-emerald-600">{s.attendance_pct}%</td>
                    <td className="px-4 py-3 font-medium text-sky-600">{s.fee_compliance_pct}%</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{s.gate_events} logs / {s.visitor_count} visits</td>
                    <td className="px-4 py-3 text-right font-bold text-navy-800 dark:text-blue-300">{s.quality_score}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
