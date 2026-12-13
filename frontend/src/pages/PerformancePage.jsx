import { useState, useEffect } from 'react';
import { Award, CalendarCheck, Receipt, Activity, Info } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatCard, LoadingSpinner, EmptyState, StatusBadge } from '../components/UI';

const fmtPct = (v) => (v === null || v === undefined ? 'No Data' : `${v}%`);

export default function PerformancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState([]);
  const [summary, setSummary] = useState(null);
  const [formula, setFormula] = useState('Quality Score = (Attendance % × 60%) + (Fee Compliance % × 40%)');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/performance')
      .then((res) => {
        setData(res.data.data);
        setSummary(res.data.summary);
        if (res.data.formula) setFormula(res.data.formula);
      })
      .catch(() => showToast('Failed to load performance analytics', 'error'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  const chartData = data.filter((s) => s.quality_score !== null).slice(0, 12);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {user?.role === 'admin' ? 'Overall Student Performance & Activity Dashboard' : 'Student Performance & Activity'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-1">
          <Info className="w-4 h-4 text-blue-500 shrink-0" />
          <span>{formula}. Missing records are never treated as 100%—partial data is marked <strong>Provisional</strong>.</span>
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Avg Quality Score"
            value={summary.avg_quality_score !== null ? `${summary.avg_quality_score} / 100` : 'No Data'}
            subtitle={summary.provisional_count > 0 || summary.unavailable_count > 0 ? `${summary.provisional_count} provisional • ${summary.unavailable_count} unavailable` : 'All records complete'}
            icon={Award}
            accent="navy"
          />
          <StatCard title="Avg Attendance" value={fmtPct(summary.avg_attendance)} icon={CalendarCheck} accent="emerald" />
          <StatCard title="Fee Compliance" value={fmtPct(summary.avg_fee_compliance)} icon={Receipt} accent="sky" />
          <StatCard title="Gate & Visitor Activity" value={`${summary.total_gate_events} / ${summary.total_visitors}`} subtitle="Gate Logs / Visitors" icon={Activity} accent="amber" />
        </div>
      )}

      {chartData.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Attendance % & Quality Score Overview</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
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
                  <th className="px-4 py-3">Score Status</th>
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
                    <td className="px-4 py-3">
                      {s.attendance_pct !== null ? (
                        <span className="font-medium text-emerald-600">{s.attendance_pct}% <span className="text-[11px] text-slate-400">({s.attendance_records} recs)</span></span>
                      ) : (
                        <span className="text-xs italic text-slate-400">No records</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {s.fee_compliance_pct !== null ? (
                        <span className="font-medium text-sky-600">{s.fee_compliance_pct}% <span className="text-[11px] text-slate-400">({s.fee_records} inv)</span></span>
                      ) : (
                        <span className="text-xs italic text-slate-400">No records</span>
                      )}
                    </td>
                    <td className="px-4 py-3" title={s.score_note}>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                        s.score_status === 'complete'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : s.score_status === 'provisional'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}>
                        {s.score_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-navy-800 dark:text-blue-300">
                      {s.quality_score !== null ? `${s.quality_score}/100` : 'N/A'}
                    </td>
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
