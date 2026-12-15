import { useState, useEffect } from 'react';
import { Star, Award, TrendingUp, CheckCircle2, FileDown, FileSpreadsheet, Plus, RefreshCw } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, ComposedChart, Line, ReferenceLine
} from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatCard, LoadingSpinner, EmptyState, Modal } from '../components/UI';

const COLORS = ['#102a43', '#2563eb', '#10b981', '#f59e0b', '#ef4444'];
const PHASE_STYLES = {
  plan: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  do: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  check: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  act: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  standardized: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
};

export default function TqmPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isManager = ['super_admin', 'admin', 'warden'].includes(user?.role);

  const [tab, setTab] = useState('overview'); // 'overview' | 'pareto' | 'pdca' | 'feedback'
  const [analytics, setAnalytics] = useState(null);
  const [feedbacks, setFeedbacks] = useState([]);
  const [pareto, setPareto] = useState({ total_complaints: 0, vital_few_count: 0, data: [] });
  const [paretoFrom, setParetoFrom] = useState('');
  const [paretoTo, setParetoTo] = useState('');
  const [pdcaList, setPdcaList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({ service_area: 'Room & Facilities', rating: 5, comments: '', improvement_suggestion: '' });
  const [pdcaCreateModal, setPdcaCreateModal] = useState(false);
  const [pdcaEditModal, setPdcaEditModal] = useState(null);

  const emptyPdca = {
    title: '', category: 'Wi-Fi & Internet', problem_statement: '', objective: '',
    target_value: '', responsible_person: '', deadline: '', before_measurement: '', measurement_unit: ''
  };
  const [pdcaForm, setPdcaForm] = useState(emptyPdca);

  const loadData = async () => {
    setLoading(true);
    try {
      const fbRes = await api.get('/tqm/feedback');
      setFeedbacks(fbRes.data.data);
      if (isManager) {
        const [anRes, parRes, pdcaRes] = await Promise.all([
          api.get('/tqm/analytics'),
          api.get('/tqm/pareto', { params: { from: paretoFrom || undefined, to: paretoTo || undefined } }),
          api.get('/tqm/pdca')
        ]);
        setAnalytics(anRes.data.data);
        setPareto(parRes.data);
        setPdcaList(pdcaRes.data.data);
      }
    } catch {
      showToast('Failed to load TQM data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user?.role]);

  const reloadPareto = async () => {
    try {
      const parRes = await api.get('/tqm/pareto', { params: { from: paretoFrom || undefined, to: paretoTo || undefined } });
      setPareto(parRes.data);
    } catch {
      showToast('Failed to refresh Pareto analysis', 'error');
    }
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/tqm/feedback', form);
      showToast(res.data.message);
      setForm({ service_area: 'Room & Facilities', rating: 5, comments: '', improvement_suggestion: '' });
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit feedback', 'error');
    }
  };

  const handleCreatePdca = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/tqm/pdca', pdcaForm);
      showToast(res.data.message);
      setPdcaCreateModal(false);
      setPdcaForm(emptyPdca);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create PDCA item', 'error');
    }
  };

  const handleUpdatePdca = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put(`/tqm/pdca/${pdcaEditModal.id}`, pdcaEditModal);
      showToast(res.data.message);
      setPdcaEditModal(null);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update PDCA item', 'error');
    }
  };

  const downloadReport = async (type, format) => {
    try {
      const res = await api.get('/reports/export', { params: { type, format }, responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf'
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hostel_${type}_report.${format}`;
      a.click();
      window.URL.revokeObjectURL(url);
      showToast(`Downloaded ${type} report (${format.toUpperCase()})`);
    } catch {
      showToast('Failed to download report', 'error');
    }
  };

  if (loading) return <LoadingSpinner />;

  // STUDENT & PARENT VIEW — STRICTLY QUALITY FEEDBACK ONLY (OWN RECORDS)
  if (!isManager) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Quality Feedback</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Share your hostel service feedback and Kaizen suggestions. Only you can view your submitted records.
          </p>
        </div>

        <form onSubmit={handleSubmitFeedback} className="card p-6 space-y-4 max-w-2xl">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Rate Hostel Service Quality</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Service Area</label>
              <select className="input-field" value={form.service_area} onChange={(e) => setForm({ ...form, service_area: e.target.value })}>
                <option value="Room & Facilities">Room & Facilities</option>
                <option value="Mess & Dining">Mess & Dining</option>
                <option value="Security & Gate">Security & Gate</option>
                <option value="Maintenance & Hygiene">Maintenance & Hygiene</option>
                <option value="Administration & Support">Administration & Support</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Rating (1–5)</label>
              <select className="input-field" value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}>
                <option value={5}>5 - Excellent</option>
                <option value={4}>4 - Very Good</option>
                <option value={3}>3 - Satisfactory</option>
                <option value={2}>2 - Needs Improvement</option>
                <option value={1}>1 - Poor</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Comments</label>
            <textarea rows="2" className="input-field" placeholder="Share your experience..." value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Improvement Suggestion (Kaizen)</label>
            <input className="input-field" placeholder="How can we make this service better?" value={form.improvement_suggestion} onChange={(e) => setForm({ ...form, improvement_suggestion: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary">
            <Star className="w-4 h-4" /> Submit Quality Feedback
          </button>
        </form>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">My Submitted Feedback</h3>
          {feedbacks.length === 0 ? <EmptyState title="No feedback submitted yet" /> : (
            <div className="space-y-3">
              {feedbacks.map((fb) => (
                <div key={fb.id} className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">{fb.service_area}</span>
                    {fb.comments && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{fb.comments}</p>}
                    {fb.improvement_suggestion && <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1"><strong>Suggestion:</strong> {fb.improvement_suggestion}</p>}
                  </div>
                  <div className="flex items-center gap-1 text-amber-500 font-bold text-sm shrink-0">
                    <Star className="w-4 h-4 fill-amber-500" /> <span>{fb.rating} / 5</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ADMIN & WARDEN VIEW — FULL TQM DASHBOARD (OVERVIEW, PARETO 80/20, PDCA, FEEDBACK)
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">TQM Dashboard, Reports & Analytics</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pareto 80/20 Analysis, PDCA Continuous Improvement Tracker, PDF/Excel Reports & Feedback
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'overview', label: 'Overview & Reports' },
            { key: 'pareto', label: 'Pareto (80/20)' },
            { key: 'pdca', label: 'PDCA Tracker' },
            { key: 'feedback', label: 'Feedback' }
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === t.key
                  ? 'bg-navy-800 text-white dark:bg-blue-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: OVERVIEW & REPORTS */}
      {tab === 'overview' && analytics && (
        <div className="space-y-6">
          <div className="card p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Downloadable Reports (PDF & Excel)</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { type: 'students', label: 'Student Directory' },
                { type: 'attendance', label: 'Attendance Register' },
                { type: 'fees', label: 'Fees & Invoices' },
                { type: 'complaints', label: 'Complaints & Maint.' },
                { type: 'visitors', label: 'Visitor Logs' },
                { type: 'inventory', label: 'Hostel Inventory' }
              ].map((rep) => (
                <div key={rep.type} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{rep.label}</span>
                  <div className="flex gap-1.5">
                    <button onClick={() => downloadReport(rep.type, 'pdf')} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold">
                      <FileDown className="w-3 h-3" /> PDF
                    </button>
                    <button onClick={() => downloadReport(rep.type, 'xlsx')} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold">
                      <FileSpreadsheet className="w-3 h-3" /> Excel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard title="Overall TQM Score" value={`${analytics.overallScore} / 5.0`} subtitle={`Based on ${analytics.totalReviews} reviews`} icon={Award} accent="navy" />
            <StatCard
              title="Fee Collection Rate"
              value={analytics.feeSummary.collection_rate !== null ? `${analytics.feeSummary.collection_rate}%` : 'No Data'}
              subtitle={`₹${analytics.feeSummary.total_collected.toLocaleString()} collected`}
              icon={TrendingUp}
              accent="emerald"
            />
            <StatCard title="PDCA Cycles Tracked" value={pdcaList.length} subtitle={`${pdcaList.filter((p) => p.phase === 'standardized').length} standardized`} icon={CheckCircle2} accent="sky" />
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Satisfaction Rating by Service Area</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.areaRatings}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="service_area" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 5]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="avg_rating" fill="#102a43" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Complaints by Category</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={analytics.complaintCategories} dataKey="count" nameKey="category" cx="50%" cy="50%" outerRadius={85} label>
                      {analytics.complaintCategories.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PARETO ANALYSIS (80/20 RULE) */}
      {tab === 'pareto' && (
        <div className="space-y-6">
          <div className="card p-4 flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date Filter:</span>
            <input type="date" className="input-field w-40" value={paretoFrom} onChange={(e) => setParetoFrom(e.target.value)} />
            <span className="text-xs text-slate-400">to</span>
            <input type="date" className="input-field w-40" value={paretoTo} onChange={(e) => setParetoTo(e.target.value)} />
            <button onClick={reloadPareto} className="btn-primary py-1.5 px-3 text-xs">
              <RefreshCw className="w-3.5 h-3.5" /> Apply
            </button>
            {(paretoFrom || paretoTo) && (
              <button onClick={() => { setParetoFrom(''); setParetoTo(''); setTimeout(reloadPareto, 0); }} className="btn-secondary py-1.5 px-3 text-xs">
                Reset
              </button>
            )}
            <span className="ml-auto text-xs text-slate-500">
              Total: <strong>{pareto.total_complaints}</strong> complaints • Vital Few (~80%): <strong>{pareto.vital_few_count}</strong> categories
            </span>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Pareto Chart — Complaints by Category & Cumulative % (80/20 Rule)</h3>
            {pareto.data.length === 0 ? <EmptyState title="No complaint data in selected range" /> : (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={pareto.data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <ReferenceLine yAxisId="right" y={80} stroke="#ef4444" strokeDasharray="4 4" label={{ value: '80% Cutoff', fill: '#ef4444', fontSize: 11 }} />
                    <Bar yAxisId="left" dataKey="count" name="Complaints" radius={[4, 4, 0, 0]}>
                      {pareto.data.map((entry, idx) => (
                        <Cell key={idx} fill={entry.vital_few ? '#102a43' : '#94a3b8'} />
                      ))}
                    </Bar>
                    <Line yAxisId="right" type="monotone" dataKey="cumulative_percentage" name="Cumulative %" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 4 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Count</th>
                  <th className="px-4 py-3">Contribution %</th>
                  <th className="px-4 py-3">Cumulative %</th>
                  <th className="px-4 py-3">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pareto.data.map((row) => (
                  <tr key={row.category} className={row.vital_few ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''}>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{row.category}</td>
                    <td className="px-4 py-3">{row.count}</td>
                    <td className="px-4 py-3">{row.percentage}%</td>
                    <td className="px-4 py-3 font-medium">{row.cumulative_percentage}%</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${row.vital_few ? 'bg-navy-100 text-navy-800 dark:bg-blue-900/50 dark:text-blue-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                        {row.vital_few ? 'Vital Few (Top ~80%)' : 'Useful Many'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PDCA IMPROVEMENT TRACKER */}
      {tab === 'pdca' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">PDCA Continuous Improvement Cycles ({pdcaList.length})</h3>
            <button onClick={() => { setPdcaForm(emptyPdca); setPdcaCreateModal(true); }} className="btn-primary text-xs">
              <Plus className="w-4 h-4" /> New PDCA Cycle (Plan)
            </button>
          </div>

          {pdcaList.length === 0 ? <EmptyState title="No PDCA improvement cycles yet" /> : (
            <div className="grid gap-4">
              {pdcaList.map((p) => (
                <div key={p.id} className="card p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${PHASE_STYLES[p.phase] || PHASE_STYLES.plan}`}>
                          {p.phase}
                        </span>
                        <span className="text-xs text-slate-500">{p.category} • Due: {p.deadline}</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">{p.title}</h4>
                    </div>
                    <button onClick={() => setPdcaEditModal({ ...p })} className="btn-secondary text-xs shrink-0">
                      Update PDCA Phase
                    </button>
                  </div>

                  <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-sky-50/60 dark:bg-sky-950/20">
                      <p className="font-bold text-sky-800 dark:text-sky-300 mb-1">PLAN</p>
                      <p className="text-slate-700 dark:text-slate-300">{p.problem_statement}</p>
                      <p className="text-slate-500 mt-1"><strong>Target:</strong> {p.target_value}</p>
                      <p className="text-slate-500"><strong>Owner:</strong> {p.responsible_person}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-amber-50/60 dark:bg-amber-950/20">
                      <p className="font-bold text-amber-800 dark:text-amber-300 mb-1">DO</p>
                      <p className="text-slate-700 dark:text-slate-300">{p.actions_taken || 'Pending execution'}</p>
                      <p className="text-slate-500 mt-1"><strong>Progress:</strong> {p.progress_pct}%</p>
                      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mt-1">
                        <div className="h-1.5 bg-amber-500 rounded-full" style={{ width: `${p.progress_pct}%` }} />
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-purple-50/60 dark:bg-purple-950/20">
                      <p className="font-bold text-purple-800 dark:text-purple-300 mb-1">CHECK</p>
                      <p className="text-slate-700 dark:text-slate-300">Before: <strong>{p.before_measurement ?? '—'}</strong> {p.measurement_unit || ''}</p>
                      <p className="text-slate-700 dark:text-slate-300">After: <strong>{p.after_measurement ?? '—'}</strong> {p.measurement_unit || ''}</p>
                      {p.improvement_pct !== null && (
                        <p className="text-emerald-700 dark:text-emerald-300 font-bold mt-1">Improvement: {p.improvement_pct}%</p>
                      )}
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20">
                      <p className="font-bold text-emerald-800 dark:text-emerald-300 mb-1">ACT</p>
                      <p className="text-slate-700 dark:text-slate-300">{p.corrective_actions || 'Pending standardization / corrective action'}</p>
                      {p.is_standardized === 1 && <p className="text-emerald-700 dark:text-emerald-300 font-bold mt-1">Standardized ✓</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FEEDBACK */}
      {tab === 'feedback' && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">All Stakeholder Quality Feedback ({feedbacks.length})</h3>
          {feedbacks.length === 0 ? <EmptyState title="No feedback recorded yet" /> : (
            <div className="space-y-3">
              {feedbacks.map((fb) => (
                <div key={fb.id} className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{fb.service_area}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-navy-100 text-navy-800 dark:bg-blue-900/40 dark:text-blue-300 capitalize">
                        {fb.user_name} ({fb.user_role})
                      </span>
                    </div>
                    {fb.comments && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{fb.comments}</p>}
                    {fb.improvement_suggestion && <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1"><strong>Suggestion:</strong> {fb.improvement_suggestion}</p>}
                  </div>
                  <div className="flex items-center gap-1 text-amber-500 font-bold text-sm shrink-0">
                    <Star className="w-4 h-4 fill-amber-500" /> <span>{fb.rating} / 5</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create PDCA Modal */}
      <Modal open={pdcaCreateModal} onClose={() => setPdcaCreateModal(false)} title="Create PDCA Improvement Cycle (PLAN)" maxWidth="max-w-xl">
        <form onSubmit={handleCreatePdca} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Title</label>
              <input required className="input-field" value={pdcaForm.title} onChange={(e) => setPdcaForm({ ...pdcaForm, title: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <input required className="input-field" value={pdcaForm.category} onChange={(e) => setPdcaForm({ ...pdcaForm, category: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Quality Problem Identified</label>
            <textarea required rows="2" className="input-field" value={pdcaForm.problem_statement} onChange={(e) => setPdcaForm({ ...pdcaForm, problem_statement: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Improvement Objective</label>
            <textarea required rows="2" className="input-field" value={pdcaForm.objective} onChange={(e) => setPdcaForm({ ...pdcaForm, objective: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Target Value</label>
              <input required placeholder="e.g., < 8 hours SLA" className="input-field" value={pdcaForm.target_value} onChange={(e) => setPdcaForm({ ...pdcaForm, target_value: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Responsible Person</label>
              <input required className="input-field" value={pdcaForm.responsible_person} onChange={(e) => setPdcaForm({ ...pdcaForm, responsible_person: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Deadline</label>
              <input type="date" required className="input-field" value={pdcaForm.deadline} onChange={(e) => setPdcaForm({ ...pdcaForm, deadline: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Baseline (Before)</label>
              <input type="number" step="0.01" className="input-field" value={pdcaForm.before_measurement} onChange={(e) => setPdcaForm({ ...pdcaForm, before_measurement: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit</label>
              <input placeholder="hours / count" className="input-field" value={pdcaForm.measurement_unit} onChange={(e) => setPdcaForm({ ...pdcaForm, measurement_unit: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPdcaCreateModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Cycle</button>
          </div>
        </form>
      </Modal>

      {/* Update PDCA Modal */}
      <Modal open={!!pdcaEditModal} onClose={() => setPdcaEditModal(null)} title={`Update PDCA — ${pdcaEditModal?.title}`} maxWidth="max-w-xl">
        {pdcaEditModal && (
          <form onSubmit={handleUpdatePdca} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Phase</label>
                <select className="input-field" value={pdcaEditModal.phase} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, phase: e.target.value })}>
                  <option value="plan">Plan</option>
                  <option value="do">Do</option>
                  <option value="check">Check</option>
                  <option value="act">Act</option>
                  <option value="standardized">Standardized</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Progress (%)</label>
                <input type="number" min="0" max="100" className="input-field" value={pdcaEditModal.progress_pct} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, progress_pct: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">DO: Actions Implemented</label>
              <textarea rows="2" className="input-field" value={pdcaEditModal.actions_taken || ''} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, actions_taken: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Before</label>
                <input type="number" step="0.01" className="input-field" value={pdcaEditModal.before_measurement ?? ''} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, before_measurement: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">After</label>
                <input type="number" step="0.01" className="input-field" value={pdcaEditModal.after_measurement ?? ''} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, after_measurement: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Unit</label>
                <input className="input-field" value={pdcaEditModal.measurement_unit || ''} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, measurement_unit: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ACT: Corrective / Standardization Actions</label>
              <textarea rows="2" className="input-field" value={pdcaEditModal.corrective_actions || ''} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, corrective_actions: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" checked={Boolean(pdcaEditModal.is_standardized)} onChange={(e) => setPdcaEditModal({ ...pdcaEditModal, is_standardized: e.target.checked })} />
              Mark improvement as Standardized
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPdcaEditModal(null)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">Save PDCA Update</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
