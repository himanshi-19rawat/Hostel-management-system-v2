import { useState, useEffect } from 'react';
import { Save } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner } from '../../components/UI';

export default function SettingsPage() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const normalizeSetting = (item) => {
    if (item.setting_key === 'mess_breakfast_time') {
      const match = String(item.setting_value || '').match(/(\d{2}:\d{2})/);
      return { ...item, setting_value: match ? match[1] : '07:30' };
    }
    if (item.setting_key === 'emergency_helpline') {
      const digits = String(item.setting_value || '').replace(/\D/g, '').slice(-10);
      return { ...item, setting_value: digits };
    }
    return item;
  };

  useEffect(() => {
    api.get('/admin/settings')
      .then((res) => setSettings(res.data.data.map(normalizeSetting)))
      .catch(() => showToast('Failed to load hostel settings', 'error'))
      .finally(() => setLoading(false));
  }, []);

  const updateVal = (key, val) => {
    let nextVal = val;
    if (key === 'emergency_helpline') {
      nextVal = String(val).replace(/\D/g, '').slice(0, 10);
      if (errors.emergency_helpline && /^\d{10}$/.test(nextVal)) {
        setErrors((prev) => ({ ...prev, emergency_helpline: '' }));
      }
    }
    setSettings((prev) => prev.map((s) => (s.setting_key === key ? { ...s, setting_value: nextVal } : s)));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const helpline = settings.find((s) => s.setting_key === 'emergency_helpline');
    if (helpline && !/^\d{10}$/.test(helpline.setting_value)) {
      const msg = 'Emergency helpline must be exactly 10 digits.';
      setErrors((prev) => ({ ...prev, emergency_helpline: msg }));
      showToast(msg, 'error');
      return;
    }
    const breakfast = settings.find((s) => s.setting_key === 'mess_breakfast_time');
    if (breakfast && !/^([01]\d|2[0-3]):[0-5]\d$/.test(breakfast.setting_value)) {
      const msg = 'Please select a valid breakfast time.';
      setErrors((prev) => ({ ...prev, mess_breakfast_time: msg }));
      showToast(msg, 'error');
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await api.put('/admin/settings', { settings });
      showToast('Hostel settings saved successfully');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Hostel Settings & Policies</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Configure curfew hours, mess timings, late fees, and TQM quality targets</p>
      </div>

      <form onSubmit={handleSave} className="card p-6 space-y-4">
        {settings.map((s) => (
          <div key={s.setting_key} className="grid sm:grid-cols-3 gap-2 sm:items-center py-2 border-b last:border-0 border-slate-100 dark:border-slate-800">
            <div className="sm:col-span-1">
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 capitalize">
                {s.setting_key.replace(/_/g, ' ')}
              </label>
              <p className="text-xs text-slate-500">{s.description}</p>
            </div>
            <div className="sm:col-span-2">
              {s.setting_key === 'mess_breakfast_time' ? (
                <input
                  type="time"
                  required
                  className="input-field"
                  value={s.setting_value}
                  onChange={(e) => updateVal(s.setting_key, e.target.value)}
                />
              ) : s.setting_key === 'emergency_helpline' ? (
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  placeholder="9876500112"
                  className="input-field"
                  value={s.setting_value}
                  onChange={(e) => updateVal(s.setting_key, e.target.value)}
                />
              ) : (
                <input
                  type="text"
                  className="input-field"
                  value={s.setting_value}
                  onChange={(e) => updateVal(s.setting_key, e.target.value)}
                />
              )}
              {errors[s.setting_key] && (
                <p className="text-xs text-rose-600 mt-1">{errors[s.setting_key]}</p>
              )}
            </div>
          </div>
        ))}
        <div className="pt-2 flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
