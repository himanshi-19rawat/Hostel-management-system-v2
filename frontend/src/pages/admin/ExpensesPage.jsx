import { useState, useEffect } from 'react';
import { Wallet, Plus, Trash2 } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, EmptyState, Modal, StatCard } from '../../components/UI';

export default function ExpensesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({ total_spent: 0, total_budget: 0 });
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const emptyForm = {
    category: 'Utilities',
    title: '',
    amount: '',
    budget_amount: '',
    expense_date: new Date().toISOString().split('T')[0],
    payment_mode: 'UPI',
    notes: ''
  };
  const [form, setForm] = useState(emptyForm);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/operations/expenses');
      setExpenses(Array.isArray(res.data?.data) ? res.data.data : []);
      setSummary(res.data?.summary || { total_spent: 0, total_budget: 0 });
    } catch {
      showToast('Failed to load expenses', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api.post('/operations/expenses', form);
      showToast('Expense recorded');
      setModalOpen(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save expense', 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/operations/expenses/${id}`);
      showToast('Expense deleted');
      load();
    } catch {
      showToast('Delete failed', 'error');
    }
  };

  const variance = summary.total_budget - summary.total_spent;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Wallet className="w-5 h-5" /> Hostel Budget & Expenses
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track hostel operational expenditure against departmental budgets (separate from University ERP accounting)
          </p>
        </div>
        {isAdmin && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Record Expense
          </button>
        )}
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <StatCard title="Total Budget" value={`₹${summary.total_budget.toLocaleString()}`} subtitle="Allocated budget" icon={Wallet} accent="navy" />
        <StatCard title="Total Spent" value={`₹${summary.total_spent.toLocaleString()}`} subtitle={`${expenses.length} entries`} icon={Wallet} accent="amber" />
        <StatCard title="Budget Remaining" value={`₹${variance.toLocaleString()}`} subtitle={variance >= 0 ? 'Within budget' : 'Over budget'} icon={Wallet} accent={variance >= 0 ? 'emerald' : 'rose'} />
      </div>

      <div className="card">
        {loading ? <LoadingSpinner /> : expenses.length === 0 ? <EmptyState title="No expenses recorded" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Actual</th>
                  <th className="px-4 py-3">Mode</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3 text-xs text-slate-500">{ex.expense_date}</td>
                    <td className="px-4 py-3">{ex.category}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{ex.title}</td>
                    <td className="px-4 py-3 text-slate-500">₹{Number(ex.budget_amount).toLocaleString()}</td>
                    <td className="px-4 py-3 font-bold text-navy-800 dark:text-blue-300">₹{Number(ex.amount).toLocaleString()}</td>
                    <td className="px-4 py-3 text-xs">{ex.payment_mode}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => handleDelete(ex.id)} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Hostel Expense">
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Expense Title</label>
            <input required placeholder="e.g., Generator Diesel" className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="Utilities">Utilities</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Housekeeping">Housekeeping</option>
                <option value="Security">Security</option>
                <option value="Mess & Dining">Mess & Dining</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Payment Mode</label>
              <select className="input-field" value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Actual (₹)</label>
              <input type="number" min="1" step="0.01" required className="input-field" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Budget (₹)</label>
              <input type="number" min="0" step="0.01" className="input-field" value={form.budget_amount} onChange={(e) => setForm({ ...form, budget_amount: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Date</label>
              <input type="date" required className="input-field" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Notes</label>
            <textarea rows={2} className="input-field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Expense</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
