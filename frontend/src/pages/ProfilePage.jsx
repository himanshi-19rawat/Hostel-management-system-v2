import { useState, useEffect } from 'react';
import { User, Lock, Save, Shield, Building2, Clock } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, StatusBadge } from '../components/UI';

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [profile, setProfile] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({ full_name: '', phone: '' });
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [saving, setSaving] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [pRes, aRes] = await Promise.all([
        api.get('/common/profile'),
        api.get('/common/audit-logs')
      ]);
      setProfile(pRes.data.data);
      setForm({ full_name: pRes.data.data.full_name || '', phone: pRes.data.data.phone || '' });
      setActivity(Array.isArray(aRes.data?.data) ? aRes.data.data.slice(0, 12) : []);
    } catch {
      showToast('Failed to load profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (form.phone && !/^\d{10}$/.test(form.phone)) {
      showToast('Phone number must be exactly 10 digits.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await api.put('/common/profile', form);
      showToast(res.data.message);
      if (refreshUser) await refreshUser();
      await load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm_password) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setPwSaving(true);
    try {
      const res = await api.put('/common/change-password', {
        current_password: pwForm.current_password,
        new_password: pwForm.new_password
      });
      showToast(res.data.message);
      setPwForm({ current_password: '', new_password: '', confirm_password: '' });
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Password change failed', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  if (loading) return <LoadingSpinner text="Loading profile..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Profile Management</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Update permitted personal details, change your password, and review account activity
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-navy-900 text-white flex items-center justify-center font-bold text-lg">
              {(profile?.full_name || user?.full_name || 'U').charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white">{profile?.full_name}</p>
              <p className="text-xs text-slate-500">{profile?.email}</p>
            </div>
          </div>

          <div className="space-y-2.5 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1.5"><Shield className="w-4 h-4" /> Role</span>
              <span className="font-semibold capitalize text-slate-900 dark:text-white">{(profile?.role || '').replace('_', ' ')}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Designation</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">{profile?.designation || '—'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1.5"><Building2 className="w-4 h-4" /> Hostel</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">{profile?.hostel_name || 'Platform-Wide'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <StatusBadge status={profile?.is_active ? 'active' : 'closed'} />
            </div>
          </div>

          {profile?.assigned_hostels?.length > 0 && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Managed Hostels</p>
              <div className="flex flex-wrap gap-1.5">
                {profile.assigned_hostels.map((h) => (
                  <span key={h.id} className="px-2 py-1 rounded bg-navy-50 dark:bg-slate-800 text-navy-800 dark:text-blue-300 text-xs font-semibold">
                    {h.name} ({h.category})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSaveProfile} className="card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-4 h-4" /> Personal Information
            </h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input required className="input-field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone (10 digits)</label>
                <input
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="9876543210"
                  className="input-field"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">Your role and permissions are managed by system administrators and cannot be self-changed.</p>
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4" /> Change Password
            </h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Current Password</label>
                <input type="password" required className="input-field" value={pwForm.current_password} onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">New Password</label>
                <input type="password" required minLength={6} className="input-field" value={pwForm.new_password} onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Confirm Password</label>
                <input type="password" required minLength={6} className="input-field" value={pwForm.confirm_password} onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })} />
              </div>
            </div>
            <button type="submit" disabled={pwSaving} className="btn-secondary">
              {pwSaving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
          <Clock className="w-4 h-4" /> Recent Activity History
        </h3>
        {activity.length === 0 ? (
          <p className="text-sm text-slate-500">No recorded activity yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activity.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white capitalize">{a.action.replace(/_/g, ' ')}</span>
                  {a.details && <span className="text-slate-500 ml-2">— {a.details}</span>}
                </div>
                <span className="text-xs text-slate-400 shrink-0">{new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
