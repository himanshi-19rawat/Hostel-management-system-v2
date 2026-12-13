import { useState, useEffect, useRef } from 'react';
import { QrCode, Camera, CheckCircle2, StopCircle } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function QrScannerPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isSecurity = user?.role === 'security';

  const [mode, setMode] = useState(isSecurity ? 'gate' : 'attendance');
  const [qrToken, setQrToken] = useState('');
  const [actionType, setActionType] = useState('entry');
  const [attendanceStatus, setAttendanceStatus] = useState('present');
  const [checkpoint, setCheckpoint] = useState('Main Gate (QR Scanner)');
  const [scanning, setScanning] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const scannerRef = useRef(null);

  const submitScan = async (tokenValue) => {
    const clean = String(tokenValue || qrToken).trim();
    if (!clean) {
      showToast('Enter or scan a valid QR token or roll number.', 'error');
      return;
    }
    try {
      const res = await api.post('/qr/scan', {
        qr_token: clean,
        mode,
        action_type: actionType,
        attendance_status: attendanceStatus,
        checkpoint_name: checkpoint
      });
      showToast(res.data.message);
      setLastResult(res.data);
      setQrToken('');
    } catch (err) {
      showToast(err.response?.data?.message || 'QR verification failed', 'error');
    }
  };

  const startCamera = async () => {
    try {
      const html5Qr = new Html5Qrcode('qr-reader');
      scannerRef.current = html5Qr;
      setScanning(true);
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await stopCamera();
          setQrToken(decodedText);
          await submitScan(decodedText);
        },
        () => {}
      );
    } catch {
      setScanning(false);
      showToast('Camera unavailable or permission denied. Use manual QR token input below.', 'error');
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => { stopCamera(); };
  }, []);

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <QrCode className="w-6 h-6 text-navy-800 dark:text-blue-400" />
          {isSecurity ? 'Student QR Code Gate Scanner' : 'QR Code Attendance & Gate Scanner'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Scan a student's Hostel ID QR code (or enter their QR token / roll number) to verify and record instantly.
        </p>
      </div>

      <div className="card p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          {!isSecurity && (
            <div>
              <label className="block text-xs font-semibold mb-1">Scan Mode</label>
              <select className="input-field" value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="attendance">Attendance Marking</option>
                <option value="gate">Gate Entry / Exit</option>
              </select>
            </div>
          )}
          {mode === 'attendance' ? (
            <div>
              <label className="block text-xs font-semibold mb-1">Mark As</label>
              <select className="input-field" value={attendanceStatus} onChange={(e) => setAttendanceStatus(e.target.value)}>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
              </select>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1">Gate Action</label>
                <select className="input-field" value={actionType} onChange={(e) => setActionType(e.target.value)}>
                  <option value="entry">Entry (Mark Inside)</option>
                  <option value="exit">Exit (Mark Outside)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Checkpoint</label>
                <select className="input-field" value={checkpoint} onChange={(e) => setCheckpoint(e.target.value)}>
                  <option value="Main Gate (QR Scanner)">Main Gate (QR Scanner)</option>
                  <option value="North Gate (QR Scanner)">North Gate (QR Scanner)</option>
                </select>
              </div>
            </>
          )}
        </div>

        {/* Camera Scanner Box */}
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 flex flex-col items-center gap-3 bg-slate-50 dark:bg-slate-800/40">
          <div id="qr-reader" className="w-full max-w-xs" />
          {!scanning ? (
            <button type="button" onClick={startCamera} className="btn-secondary">
              <Camera className="w-4 h-4" /> Start Camera QR Scanner
            </button>
          ) : (
            <button type="button" onClick={stopCamera} className="btn-secondary text-rose-600 border-rose-300">
              <StopCircle className="w-4 h-4" /> Stop Camera
            </button>
          )}
        </div>

        {/* Manual Token Input */}
        <form onSubmit={(e) => { e.preventDefault(); submitScan(qrToken); }} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            placeholder="Paste QR token (e.g., HMS-QR-TQM2026-001-...) or Roll Number"
            className="input-field flex-1"
            value={qrToken}
            onChange={(e) => setQrToken(e.target.value)}
          />
          <button type="submit" className="btn-primary shrink-0">
            <QrCode className="w-4 h-4" /> Verify & Record
          </button>
        </form>

        {lastResult && (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-emerald-800 dark:text-emerald-200">{lastResult.message}</p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                {lastResult.student?.full_name} • {lastResult.student?.roll_number} • Room: {lastResult.student?.room_number || 'Unassigned'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
