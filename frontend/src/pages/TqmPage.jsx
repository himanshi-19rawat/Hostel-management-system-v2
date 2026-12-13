import { useState, useEffect } from 'react';
import { Star, Award, TrendingUp, CheckCircle2, FileDown, FileSpreadsheet } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatCard, LoadingSpinner, EmptyState } from '../components/UI';

const COLORS = ['#102a43', '#2563eb', '#10b981', '#f59e0b', '#ef4444'];

export default function TqmPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [analytics, setAnalytics] = useState(null);
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    service_area: 'Room & Facilities',
    rating: 5,
    comments: '',
    improvement_suggestion: ''
  });

  const isManager = ['admin', 'warden'].includes(user?.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const fbRes = await api.get('/tqm/feedback');
      setFeedbacks(fbRes.data.data);
      if (isManager) {
        const anRes = await api.get('/tqm/analytics');
        setAnalytics(anRes.data.data);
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

  const handleSubmit = async (e) => {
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {isManager ? 'TQM Quality Monitoring, Reports & Analytics' : 'TQM Service Quality Feedback'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Total Quality Management: Customer Focus, Continuous Improvement & Data-Based Decisions
        </p>
      </div>

      {/* Downloadable Reports (PDF & Excel) */}
      {isManager && (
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
      )}

      {/* Analytics View for Admin & Warden */}
      {isManager && analytics && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard title="Overall TQM Score" value={`${analytics.overallScore} / 5.0`} subtitle={`Based on ${analytics.totalReviews} reviews`} icon={Award} accent="navy" />
            <StatCard title="Fee Collection Rate" value={`${analytics.feeSummary.collection_rate}%`} subtitle={`₹${analytics.feeSummary.total_collected.toLocaleString()} collected`} icon={TrendingUp} accent="emerald" />
            <StatCard title="Service Areas Tracked" value={analytics.areaRatings.length} subtitle="Continuous improvement KPIs" icon={CheckCircle2} accent="sky" />
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Satisfaction Rating by Service Area</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.areaRatings}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="service_area" tick={{ fontSize: 11 }} />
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
        </>
      )}

      {/* Feedback Submission Form (for Student / Parent / All) */}
      {!isManager && (
        <form onSubmit={handleSubmit} className="card p-6 space-y-4 max-w-2xl">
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
              <label className="block text-xs font-semibold mb-1">Rating (1 = Poor, 5 = Excellent)</label>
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
            <label className="block text-xs font-semibold mb-1">Continuous Improvement Suggestion (Kaizen)</label>
            <input className="input-field" placeholder="How can we make this service better?" value={form.improvement_suggestion} onChange={(e) => setForm({ ...form, improvement_suggestion: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary">
            <Star className="w-4 h-4" /> Submit Quality Feedback
          </button>
        </form>
      )}

      {/* Recent Feedback List */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
          {isManager ? 'Recent Stakeholder Quality Feedback' : 'My Submitted Feedback'}
        </h3>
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
                  {fb.improvement_suggestion && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
                      <strong>Suggestion:</strong> {fb.improvement_suggestion}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 text-amber-500 font-bold text-sm shrink-0">
                  <Star className="w-4 h-4 fill-amber-500" />
                  <span>{fb.rating} / 5</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
