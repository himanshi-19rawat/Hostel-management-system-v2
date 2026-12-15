import { useState, useEffect } from 'react';
import { CalendarCheck, Users, AlertCircle, Check, X, Save } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function AttendancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const todayStr = new Date().toISOString().split('T')[0];

  const isStaff = ['admin', 'warden'].includes(user?.role);
  const isStudent = user?.role === 'student';
  const [error, setError] = useState('');

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(isStaff ? todayStr : '');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  // Bulk Attendance Modal State (Warden / Admin)
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkDate, setBulkDate] = useState(todayStr);
  const [bulkSheet, setBulkSheet] = useState([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  // Student Late Challenge Modal State
  const [challengeModal, setChallengeModal] = useState(null);
  const [challengeReason, setChallengeReason] = useState('');
  const [challengeSubmitting, setChallengeSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (dateFilter) params.date = dateFilter;
      else if (monthFilter) params.month = monthFilter;
      else if (yearFilter) params.year = yearFilter;

      const res = await api.get('/attendance', { params });
      setRecords(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to load attendance records. Please try again.';
      setError(msg);
      setRecords([]);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [dateFilter, monthFilter, yearFilter]);

  const loadBulkSheet = async (targetDate) => {
    setBulkLoading(true);
    try {
      const res = await api.get('/attendance/bulk-sheet', { params: { date: targetDate } });
      setBulkSheet(res.data.data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load bulk attendance sheet', 'error');
    } finally {
      setBulkLoading(false);
    }
  };

  const openBulkModal = () => {
    const initialDate = dateFilter || todayStr;
    setBulkDate(initialDate);
    setBulkModalOpen(true);
    loadBulkSheet(initialDate);
  };

  const updateBulkRowStatus = (studentId, newStatus) => {
    setBulkSheet((prev) =>
      prev.map((row) => (row.student_id === studentId && !row.has_approved_leave ? { ...row, status: newStatus } : row))
    );
  };

  const handleSaveBulk = async () => {
    setBulkSaving(true);
    try {
      const res = await api.post('/attendance/bulk', {
        attendance_date: bulkDate,
        entries: bulkSheet.map((r) => ({
          student_id: r.student_id,
          status: r.status,
          remarks: r.remarks || null
        }))
      });
      showToast(res.data.message);
      setBulkModalOpen(false);
      setDateFilter(bulkDate);
      setMonthFilter('');
      setYearFilter('');
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save bulk attendance', 'error');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleQuickUpdate = async (id, newStatus) => {
    try {
      await api.put(`/attendance/${id}`, { status: newStatus });
      showToast('Attendance updated');
      loadData();
    } catch {
      showToast('Update failed', 'error');
    }
  };

  const handleSubmitChallenge = async (e) => {
    e.preventDefault();
    setChallengeSubmitting(true);
    try {
      const res = await api.post(`/attendance/${challengeModal.id}/challenge`, { reason: challengeReason });
      showToast(res.data.message);
      setChallengeModal(null);
      setChallengeReason('');
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit challenge', 'error');
    } finally {
      setChallengeSubmitting(false);
    }
  };

  const handleReviewChallenge = async (id, decision) => {
    try {
      const res = await api.patch(`/attendance/${id}/challenge-review`, { decision });
      showToast(res.data.message);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to review challenge', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Digital Attendance Register</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isStaff
              ? 'Bulk mark daily attendance (approved leaves auto-locked, duplicates prevented)'
              : 'View your attendance history or challenge an incorrect Late mark'}
          </p>
        </div>
        {isStaff && (
          <button onClick={openBulkModal} className="btn-primary">
            <Users className="w-4 h-4" /> Mark Bulk Attendance
          </button>
        )}
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <CalendarCheck className="w-4 h-4 text-slate-400" />
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-500">Date</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setMonthFilter('');
                setYearFilter('');
              }}
              className="input-field w-40"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-500">Month</label>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                setDateFilter('');
                setYearFilter('');
              }}
              className="input-field w-40"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-500">Year</label>
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setDateFilter('');
                setMonthFilter('');
              }}
              className="input-field w-28"
            >
              <option value="">All</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
            </select>
          </div>
          <button
            onClick={() => {
              setDateFilter(todayStr);
              setMonthFilter('');
              setYearFilter('');
            }}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            Today
          </button>
          {(dateFilter || monthFilter || yearFilter) && (
            <button
              onClick={() => {
                setDateFilter('');
                setMonthFilter('');
                setYearFilter('');
              }}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              Show All
            </button>
          )}
        </div>

        {error ? (
          <div className="p-6 text-center">
            <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">{error}</p>
            <button onClick={loadData} className="btn-secondary text-xs mt-3">Retry</button>
          </div>
        ) : loading ? <LoadingSpinner /> : records.length === 0 ? <EmptyState title="No attendance records" subtitle="No records found for the selected date/period." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Challenge</th>
                  {isStaff && <th className="px-4 py-3 text-right">Action</th>}
                  {isStudent && <th className="px-4 py-3 text-right">Correction</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">{r.attendance_date}</td>
                    <td className="px-4 py-3">{r.roll_number}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{r.student_name}</td>
                    <td className="px-4 py-3">{r.room_number || '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-xs">
                      {r.challenge_status && r.challenge_status !== 'none' ? (
                        <div>
                          <StatusBadge status={r.challenge_status} />
                          {r.challenge_reason && (
                            <p className="text-slate-500 mt-1 max-w-xs truncate" title={r.challenge_reason}>
                              {r.challenge_reason}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    {isStaff ? (
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {r.challenge_status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleReviewChallenge(r.id, 'approved')}
                              title="Approve Challenge & Mark Present"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                            >
                              <Check className="w-3 h-3" /> Present
                            </button>
                            <button
                              onClick={() => handleReviewChallenge(r.id, 'rejected')}
                              title="Reject Challenge"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                            >
                              <X className="w-3 h-3" /> Reject
                            </button>
                          </>
                        )}
                        <select
                          value={r.status}
                          onChange={(e) => handleQuickUpdate(r.id, e.target.value)}
                          className="input-field w-28 py-1 text-xs inline-block"
                        >
                          <option value="present">Present</option>
                          <option value="absent">Absent</option>
                          <option value="late">Late</option>
                          <option value="on_leave">On Leave</option>
                        </select>
                      </td>
                    ) : isStudent ? (
                      <td className="px-4 py-3 text-right">
                        {r.status === 'late' && (!r.challenge_status || r.challenge_status === 'none') && (
                          <button
                            onClick={() => {
                              setChallengeModal(r);
                              setChallengeReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300 text-xs font-semibold"
                          >
                            <AlertCircle className="w-3.5 h-3.5" /> Challenge
                          </button>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk Attendance Modal */}
      <Modal open={bulkModalOpen} onClose={() => setBulkModalOpen(false)} title="Mark Bulk Attendance" maxWidth="max-w-3xl">
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Attendance Date:</label>
              <input
                type="date"
                value={bulkDate}
                onChange={(e) => {
                  setBulkDate(e.target.value);
                  loadBulkSheet(e.target.value);
                }}
                className="input-field w-44"
              />
            </div>
            <p className="text-xs text-slate-500">
              Students on approved leave are locked to <strong>Leave</strong>.
            </p>
          </div>

          {bulkLoading ? (
            <LoadingSpinner text="Loading student sheet..." />
          ) : (
            <div className="overflow-x-auto max-h-[52vh] overflow-y-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5">Roll No</th>
                    <th className="px-3 py-2.5">Student</th>
                    <th className="px-3 py-2.5">Room</th>
                    <th className="px-3 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {bulkSheet.map((row) => (
                    <tr key={row.student_id} className={row.has_approved_leave ? 'bg-slate-50/80 dark:bg-slate-800/40 opacity-75' : ''}>
                      <td className="px-3 py-2.5 font-medium">{row.roll_number}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{row.student_name}</p>
                        {row.has_approved_leave && (
                          <p className="text-[11px] text-sky-600 dark:text-sky-400">Approved {row.approved_leave_type}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs">{row.room_number || '—'}</td>
                      <td className="px-3 py-2.5 text-right">
                        {row.has_approved_leave ? (
                          <select
                            disabled
                            value="on_leave"
                            className="input-field w-32 py-1 text-xs inline-block bg-slate-200 dark:bg-slate-700 text-slate-500 cursor-not-allowed"
                          >
                            <option value="on_leave">Leave</option>
                          </select>
                        ) : (
                          <select
                            value={row.status}
                            onChange={(e) => updateBulkRowStatus(row.student_id, e.target.value)}
                            className="input-field w-32 py-1 text-xs inline-block"
                          >
                            <option value="present">Present</option>
                            <option value="absent">Absent</option>
                            <option value="late">Late</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setBulkModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="button" disabled={bulkSaving || bulkLoading} onClick={handleSaveBulk} className="btn-primary">
              <Save className="w-4 h-4" /> {bulkSaving ? 'Saving...' : 'Save Attendance'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Student Late Challenge Modal */}
      <Modal open={!!challengeModal} onClose={() => setChallengeModal(null)} title={`Challenge Late Mark — ${challengeModal?.attendance_date}`}>
        <form onSubmit={handleSubmitChallenge} className="space-y-4">
          <p className="text-xs text-slate-500">
            Explain why you were marked <strong>Late</strong> on {challengeModal?.attendance_date} in error. The Warden will review your correction request.
          </p>
          <div>
            <label className="block text-xs font-semibold mb-1">Reason for Correction</label>
            <textarea
              required
              rows="3"
              placeholder="e.g., I returned before curfew and checked in at Main Gate..."
              className="input-field"
              value={challengeReason}
              onChange={(e) => setChallengeReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setChallengeModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={challengeSubmitting} className="btn-primary">
              {challengeSubmitting ? 'Submitting...' : 'Submit Challenge'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
