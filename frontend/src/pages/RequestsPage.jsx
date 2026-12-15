import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Check, X } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function RequestsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const statusFilter = searchParams.get('status') || 'all';
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    request_type: 'Outpass',
    destination: '',
    reason: '',
    from_datetime: '',
    to_datetime: ''
  });

  const isWarden = ['admin', 'warden'].includes(user?.role);
  const isStudent = user?.role === 'student';
  const isParent = user?.role === 'parent';
  const isSecurity = user?.role === 'security';
  const todayMin = new Date(new Date().setHours(0, 0, 0, 0) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const loadRequests = async () => {
    setLoading(true);
    try {
      const res = await api.get('/requests', { params: { status: statusFilter } });
      setRequests(res.data.data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load leave requests', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [statusFilter]);

  const handleVerifySecurity = async (id, security_status) => {
    try {
      const res = await api.patch(`/requests/${id}/verify`, { security_status });
      showToast(res.data.message);
      loadRequests();
    } catch (err) {
      showToast(err.response?.data?.message || 'Verification failed', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/requests', form);
      showToast('Leave/Outpass request submitted');
      setModalOpen(false);
      setForm({ request_type: 'Outpass', destination: '', reason: '', from_datetime: '', to_datetime: '' });
      loadRequests();
    } catch (err) {
      showToast(err.response?.data?.message || 'Submission failed', 'error');
    }
  };

  const handleReview = async (id, status) => {
    try {
      await api.patch(`/requests/${id}/review`, {
        status,
        review_notes: status === 'approved' ? 'Approved by Warden' : 'Rejected by Warden'
      });
      showToast(`Request ${status}`);
      loadRequests();
    } catch (err) {
      showToast(err.response?.data?.message || 'Review failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {isParent ? 'Approved Leave Requests' : isStudent ? 'My Leaves & Outpass Requests' : 'Leave & Outpass Management'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isWarden ? 'Review, approve, or reject student leave and outpass requests' : isStudent ? 'Submit outpass/leave requests and track approval status' : 'Approved leave records for your linked student'}
          </p>
        </div>
        {isStudent && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> New Leave / Outpass
          </button>
        )}
      </div>

      <div className="card">
        {!isParent && (
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
            <select value={statusFilter} onChange={(e) => setSearchParams(e.target.value === 'all' ? {} : { status: e.target.value })} className="input-field w-44">
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        )}

        {loading ? <LoadingSpinner /> : requests.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  {!isStudent && <th className="px-4 py-3">Student</th>}
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Destination & Reason</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Outpass / Status</th>
                  {(isWarden || isSecurity) && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {requests.map((r) => (
                  <tr key={r.id}>
                    {!isStudent && (
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{r.student_name}</p>
                        <p className="text-xs text-slate-500">{r.roll_number} {r.room_number ? `• ${r.room_number}` : ''}</p>
                      </td>
                    )}
                    <td className="px-4 py-3 font-medium">{r.request_type}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{r.destination}</p>
                      <p className="text-xs text-slate-500">{r.reason}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <div>{r.from_datetime}</div>
                      <div className="text-slate-400">to {r.to_datetime}</div>
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <StatusBadge status={r.status} />
                      {r.outpass_code && (
                        <div className="text-[11px] font-mono text-navy-800 dark:text-blue-300">{r.outpass_code} ({r.security_status})</div>
                      )}
                    </td>
                    {isWarden && (
                      <td className="px-4 py-3 text-right space-x-1.5">
                        {r.status === 'pending' ? (
                          <>
                            <button onClick={() => handleReview(r.id, 'approved')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                              <Check className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button onClick={() => handleReview(r.id, 'rejected')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold">
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">Reviewed</span>
                        )}
                      </td>
                    )}
                    {isSecurity && (
                      <td className="px-4 py-3 text-right space-x-1.5">
                        {r.security_status === 'pending' && (
                          <button onClick={() => handleVerifySecurity(r.id, 'verified')} className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold">
                            Verify Exit
                          </button>
                        )}
                        {r.security_status === 'verified' && (
                          <button onClick={() => handleVerifySecurity(r.id, 'returned')} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                            Mark Returned
                          </button>
                        )}
                        {r.security_status === 'returned' && <span className="text-xs text-emerald-600 font-semibold">Returned</span>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Submit Leave / Outpass Request">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Request Type</label>
            <select className="input-field" value={form.request_type} onChange={(e) => setForm({ ...form, request_type: e.target.value })}>
              <option value="Outpass">Outpass</option>
              <option value="Home Leave">Home Leave</option>
              <option value="Medical Leave">Medical Leave</option>
              <option value="Late Entry">Late Entry</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Destination</label>
            <input required className="input-field" placeholder="e.g. City Library / Home" value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reason</label>
            <textarea required rows="2" className="input-field" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">From Date & Time</label>
              <input type="datetime-local" required min={todayMin} className="input-field" value={form.from_datetime} onChange={(e) => setForm({ ...form, from_datetime: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">To Date & Time</label>
              <input type="datetime-local" required min={form.from_datetime || todayMin} className="input-field" value={form.to_datetime} onChange={(e) => setForm({ ...form, to_datetime: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Submit Request</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
