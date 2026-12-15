import { useState, useEffect } from 'react';
import { Printer, Download, Building2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState } from '../components/UI';

export default function IdCardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isStaff = ['super_admin', 'admin', 'warden'].includes(user?.role);

  const [students, setStudents] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadCard = async (studentId) => {
    setLoading(true);
    try {
      const url = isStaff ? `/idcard/${studentId}` : '/idcard/my';
      const res = await api.get(url);
      setCard(res.data.data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load ID card', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isStaff) {
      api.get('/idcard/students')
        .then((res) => {
          setStudents(res.data.data);
          if (res.data.data.length) {
            setSelectedId(String(res.data.data[0].id));
            loadCard(res.data.data[0].id);
          } else {
            setLoading(false);
          }
        })
        .catch(() => {
          showToast('Failed to load student list', 'error');
          setLoading(false);
        });
    } else {
      loadCard();
    }
  }, [isStaff]);

  const downloadQrPng = () => {
    if (!card?.qr_data_url) return;
    const link = document.createElement('a');
    link.href = card.qr_data_url;
    link.download = `${card.roll_number}_hostel_qr.png`;
    link.click();
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {isStaff ? 'Student Hostel ID Card Generator' : 'My Digital Hostel ID Card'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Includes student details and unique verifiable QR code</p>
        </div>
        {card && (
          <div className="flex gap-2">
            <button onClick={downloadQrPng} className="btn-secondary">
              <Download className="w-4 h-4" /> Download QR
            </button>
            <button onClick={() => window.print()} className="btn-primary">
              <Printer className="w-4 h-4" /> Print ID Card
            </button>
          </div>
        )}
      </div>

      {isStaff && (
        <div className="card p-4 print:hidden">
          <label className="block text-xs font-semibold mb-1.5">Select Student</label>
          <select
            className="input-field"
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              if (e.target.value) loadCard(e.target.value);
            }}
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.full_name} ({s.roll_number}) — Room {s.room_number || 'Unassigned'}</option>
            ))}
          </select>
        </div>
      )}

      {loading ? <LoadingSpinner /> : !card ? <EmptyState title="No ID card available" /> : (
        <div className="card overflow-hidden max-w-md mx-auto shadow-lg border-2 border-navy-900 dark:border-blue-700">
          <div className="bg-navy-900 text-white p-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-600">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-base leading-tight">{card.hostel_name}</h2>
                <p className="text-[11px] text-blue-200 uppercase tracking-wider">Official Resident ID Card</p>
              </div>
            </div>
          </div>

          <div className="p-6 bg-white dark:bg-slate-900 space-y-5">
            <div className="text-center">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">{card.full_name}</h3>
              <p className="text-sm font-mono font-semibold text-navy-800 dark:text-blue-400">{card.roll_number}</p>
            </div>

            <div className="flex justify-center">
              <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
                <img src={card.qr_data_url} alt={`QR Code for ${card.roll_number}`} className="w-40 h-40" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-slate-500">Department</p>
                <p className="font-semibold text-slate-800 dark:text-slate-200">{card.department}</p>
              </div>
              <div>
                <p className="text-slate-500">Room / Bed</p>
                <p className="font-semibold text-slate-800 dark:text-slate-200">{card.room_number ? `${card.room_number} (${card.bed_number})` : 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-slate-500">Blood Group</p>
                <p className="font-semibold text-rose-600">{card.blood_group || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">Emergency Contact</p>
                <p className="font-semibold text-slate-800 dark:text-slate-200">{card.emergency_contact || card.emergency_helpline}</p>
              </div>
            </div>

            <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[10px] font-mono text-slate-400">{card.qr_token}</p>
              <p className="text-[11px] text-slate-500 mt-1">Hostel Helpline: {card.emergency_helpline}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
