import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEMO_ACCOUNTS = [
  { role: 'College Admin', email: 'superadmin@hosteltqm.edu', password: 'Password@123' },
  { role: 'Hostel Admin', email: 'admin@hosteltqm.edu', password: 'Password@123' },
  { role: 'Warden', email: 'warden@hosteltqm.edu', password: 'Password@123' },
  { role: 'Student', email: 'student@hosteltqm.edu', password: 'Password@123' },
  { role: 'Accountant', email: 'accountant@hosteltqm.edu', password: 'Password@123' },
  { role: 'Mess Manager', email: 'mess@hosteltqm.edu', password: 'Password@123' },
  { role: 'Maintenance', email: 'maintenance@hosteltqm.edu', password: 'Password@123' },
  { role: 'Security Staff', email: 'security@hosteltqm.edu', password: 'Password@123' },
  { role: 'Parent', email: 'parent@hosteltqm.edu', password: 'Password@123' }
];

export default function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Welcome back, ${user.full_name}!`);
      navigate('/dashboard');
    } catch (err) {
      const msg = err.response?.data?.message || 'Login failed. Please check your credentials.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setError('');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-5 card overflow-hidden shadow-xl">
        {/* Left Brand Panel */}
        <div className="md:col-span-2 bg-navy-900 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-navy-800 border border-navy-700 text-xs font-semibold text-blue-300 mb-6">
              <ShieldCheck className="w-4 h-4" />
              <span>TQM Q03 Academic Project</span>
            </div>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-blue-600">
                <Building2 className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-xl font-bold tracking-tight">Hostel Management System</h1>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Integrated Total Quality Management portal for hostel administration, student safety, digital workflows, and continuous service improvement.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-navy-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Quick-Fill Demo Accounts
            </p>
            <div className="space-y-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc)}
                  className="w-full text-left px-3 py-2 rounded-lg bg-navy-800/70 hover:bg-navy-800 border border-navy-700/60 transition-colors flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-white">{acc.role}</span>
                  <span className="text-slate-300 truncate ml-2">{acc.email}</span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-2.5">
              Demo password: <code className="text-slate-200">Password@123</code>
            </p>
            <p className="text-[10px] text-slate-400/90 mt-1">
              Note: Vendor / Supplier is an external non-login stakeholder managed via Mess Inventory records.
            </p>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="md:col-span-3 p-8 md:p-10 flex flex-col justify-center bg-white dark:bg-slate-900">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Sign in to your portal</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-6">
            Enter your registered email and password to access your role-based dashboard.
          </p>

          {error && (
            <div className="mb-4 px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@hosteltqm.edu"
                  className="input-field pl-10"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-field pl-10"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 mt-2"
            >
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
