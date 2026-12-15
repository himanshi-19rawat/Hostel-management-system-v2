import { useState, useEffect } from 'react';
import { Plus, IndianRupee, Search } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../src/components/UI';

const getCurrentBillingMonth = () =>
  new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' });

const getDefaultDueDate = () => {
  const d = new Date();
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return lastDay.toISOString().split('T')[0];
};

export default function FeesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [records, setRecords] = useState([]);
  const [payments, setPayments] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [invModal, setInvModal] = useState(false);
  const [payModal, setPayModal] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);

  const createEmptyInvoice = () => ({
    target_type: 'individual',
    student_id: '',
    fee_type: 'Hostel Rent',
    billing_month: getCurrentBillingMonth(),
    amount_due: '',
    due_date: getDefaultDueDate(),
    description: ''
  });

  const [invForm, setInvForm] = useState(createEmptyInvoice);
  const [payForm, setPayForm] = useState({ amount: '', payment_method: 'UPI', transaction_ref: '', notes: '' });

  const isStaff = ['admin', 'warden', 'accountant'].includes(user?.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const reqs = [api.get('/fees', { params: { status: statusFilter, search } })];
      if (isStaff) reqs.push(api.get('/fees/students'));
      const [fRes, sRes] = await Promise.all(reqs);
      setRecords(Array.isArray(fRes.data?.data) ? fRes.data.data : []);
      setPayments(Array.isArray(fRes.data?.payments) ? fRes.data.payments : []);
      if (sRes) setStudents(Array.isArray(sRes.data?.data) ? sRes.data.data : []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load fee records', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    const amt = Number(invForm.amount_due);
    if (!amt || amt <= 0) {
      showToast('Please enter a valid positive amount.', 'error');
      return;
    }
    if (invForm.target_type === 'individual' && !invForm.student_id) {
      showToast('Please select a student from the list.', 'error');
      return;
    }
    try {
      const res = await api.post('/fees/bulk-request', { ...invForm, amount_due: amt });
      showToast(res.data.message);
      setInvModal(false);
      setInvForm(createEmptyInvoice());
      setStudentSearch('');
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to send fee request', 'error');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/fees/${payModal.id}/pay`, payForm);
      showToast('Payment recorded and balance updated');
      setPayModal(null);
      setPayForm({ amount: '', payment_method: 'UPI', transaction_ref: '', notes: '' });
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record payment', 'error');
    }
  };

  const filtered = records.filter((r) =>
    `${r.invoice_number} ${r.student_name} ${r.roll_number}`.toLowerCase().includes(search.toLowerCase())
  );
  const todayStr = new Date().toISOString().split('T')[0];

  const handleOnlinePay = async (fee) => {
    try {
      const orderRes = await api.post(`/fees/${fee.id}/create-order`, { amount: Number(fee.balance) });
      const ord = orderRes.data.data;
      const verifyRes = await api.post(`/fees/${fee.id}/verify-payment`, {
        order_id: ord.order_id,
        payment_id: ord.payment_id,
        amount: ord.amount,
        gateway_signature: ord.gateway_signature,
        payment_method: 'UPI'
      });
      showToast(verifyRes.data.message);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Online payment failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Fee & Invoice Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isStaff ? 'Generate invoices and record student fee payments' : 'View your hostel fee dues and payment receipts'}
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => {
              setInvForm(createEmptyInvoice());
              setStudentSearch('');
              setInvModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" /> Send Fee Request
          </button>
        )}
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by invoice #, student, or roll no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field sm:w-40">
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>

        {loading ? <LoadingSpinner /> : filtered.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Type / Month</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  {(isStaff || user?.role === 'student') && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((f) => {
                  const isPaid = f.status === 'paid' || Number(f.balance) <= 0;
                  const isOverdue = !isPaid && (f.status === 'overdue' || (f.due_date && f.due_date < todayStr));
                  const displayStatus = isPaid ? 'paid' : isOverdue ? 'overdue' : f.status;
                  return (
                  <tr key={f.id} className={isOverdue ? 'bg-rose-50/50 dark:bg-rose-950/20' : ''}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{f.invoice_number}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{f.student_name}</p>
                      <p className="text-xs text-slate-500">{f.roll_number}</p>
                    </td>
                    <td className="px-4 py-3">{f.fee_type} ({f.billing_month})</td>
                    <td className="px-4 py-3">₹{Number(f.amount_due).toLocaleString()}</td>
                    <td className="px-4 py-3 text-emerald-600 font-medium">₹{Number(f.amount_paid).toLocaleString()}</td>
                    <td className="px-4 py-3 font-bold">₹{Number(f.balance).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={displayStatus} />
                      {isOverdue && <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">Due: {f.due_date}</p>}
                    </td>
                    {(isStaff || user?.role === 'student') && (
                      <td className="px-4 py-3 text-right">
                        {!isPaid && isStaff && (
                          <button
                            onClick={() => {
                              setPayModal(f);
                              setPayForm({ amount: f.balance, payment_method: 'UPI', transaction_ref: '', notes: '' });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                          >
                            <IndianRupee className="w-3.5 h-3.5" /> Record Pay
                          </button>
                        )}
                        {!isPaid && user?.role === 'student' && (
                          <button
                            onClick={() => handleOnlinePay(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                          >
                            <IndianRupee className="w-3.5 h-3.5" /> Pay Now
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Payments */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Recent Payment Transactions</h3>
        {payments.length === 0 ? <EmptyState title="No payments yet" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Invoice</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Method</th>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono">{p.invoice_number}</td>
                    <td className="px-3 py-2">{p.student_name} ({p.roll_number})</td>
                    <td className="px-3 py-2 font-semibold text-emerald-600">₹{Number(p.amount).toLocaleString()}</td>
                    <td className="px-3 py-2">{p.payment_method}</td>
                    <td className="px-3 py-2 font-mono">{p.transaction_ref}</td>
                    <td className="px-3 py-2 text-slate-500">{p.payment_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Bulk Fee Request Modal */}
      <Modal open={invModal} onClose={() => setInvModal(false)} title="Send Fee Payment Request">
        <form onSubmit={handleCreateInvoice} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Target Recipients</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInvForm({ ...invForm, target_type: 'all', student_id: '' })}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  invForm.target_type === 'all'
                    ? 'bg-navy-800 text-white border-navy-800 dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                All Students ({students.filter((s) => s.is_active === 1).length})
              </button>
              <button
                type="button"
                onClick={() => setInvForm({ ...invForm, target_type: 'individual' })}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  invForm.target_type === 'individual'
                    ? 'bg-navy-800 text-white border-navy-800 dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                Individual Student
              </button>
            </div>
          </div>

          {invForm.target_type === 'individual' && (
            <div className="relative space-y-1.5">
              <label className="block text-xs font-semibold">Search & Select Student</label>
              <input
                type="text"
                required
                placeholder="Type student name or roll number to select..."
                className="input-field"
                value={studentSearch}
                onFocus={() => setStudentDropdownOpen(true)}
                onBlur={() => setTimeout(() => setStudentDropdownOpen(false), 150)}
                onChange={(e) => {
                  setStudentSearch(e.target.value);
                  setInvForm({ ...invForm, student_id: '' });
                  setStudentDropdownOpen(true);
                }}
              />
              {studentDropdownOpen && (
                <ul className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg text-sm">
                  {students
                    .filter((s) => `${s.full_name} ${s.roll_number}`.toLowerCase().includes(studentSearch.toLowerCase()))
                    .map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            setInvForm({ ...invForm, student_id: String(s.id) });
                            setStudentSearch(`${s.full_name} (${s.roll_number})`);
                            setStudentDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100"
                        >
                          {s.full_name} <span className="text-xs text-slate-500">({s.roll_number})</span>
                        </button>
                      </li>
                    ))}
                  {students.filter((s) => `${s.full_name} ${s.roll_number}`.toLowerCase().includes(studentSearch.toLowerCase())).length === 0 && (
                    <li className="px-3 py-2 text-xs text-slate-500">No matching students found</li>
                  )}
                </ul>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Fee Type</label>
              <select className="input-field" value={invForm.fee_type} onChange={(e) => setInvForm({ ...invForm, fee_type: e.target.value })}>
                <option value="Hostel Rent">Hostel Rent</option>
                <option value="Mess Fee">Mess Fee</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Security Deposit">Security Deposit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Billing Period</label>
              <input required className="input-field" value={invForm.billing_month} onChange={(e) => setInvForm({ ...invForm, billing_month: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Amount Due (₹)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                placeholder="Enter positive amount"
                className="input-field"
                value={invForm.amount_due}
                onChange={(e) => setInvForm({ ...invForm, amount_due: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Due Date</label>
              <input type="date" required className="input-field" value={invForm.due_date} onChange={(e) => setInvForm({ ...invForm, due_date: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInvModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">
              {invForm.target_type === 'all' ? 'Send to All Students' : 'Send to Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} title={`Record Payment (${payModal?.invoice_number})`}>
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Amount (₹)</label>
            <input type="number" step="0.01" min="1" max={payModal?.balance} required className="input-field" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Payment Method</label>
            <select className="input-field" value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Transaction Reference</label>
            <input className="input-field" placeholder="UPI / Bank Ref ID" value={payForm.transaction_ref} onChange={(e) => setPayForm({ ...payForm, transaction_ref: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Confirm Payment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
