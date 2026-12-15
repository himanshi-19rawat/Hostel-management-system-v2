import { useState, useEffect } from 'react';
import { Plus, AlertTriangle, ArrowDownCircle, ArrowUpCircle, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState, Modal, StatusBadge } from '../components/UI';

export default function InventoryPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [addModal, setAddModal] = useState(false);
  const [txModal, setTxModal] = useState(null); // { item, type: 'addition' | 'usage' }

  const emptyForm = { item_name: '', category: 'Furniture', quantity: '', unit: '', reorder_level: '', unit_cost: '', location: '', supplier_name: '' };
  const [form, setForm] = useState(emptyForm);
  const [txForm, setTxForm] = useState({ quantity: '', notes: '' });

  const isAdmin = ['super_admin', 'admin'].includes(user?.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/inventory', { params: { search, low_stock: lowStockOnly ? 'true' : undefined } });
      setItems(res.data.data);
      setTransactions(res.data.transactions || []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load hostel inventory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [lowStockOnly]);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory', { ...form, quantity: Number(form.quantity), reorder_level: Number(form.reorder_level) || 5, unit_cost: Number(form.unit_cost) || 0 });
      showToast('Hostel inventory item added');
      setAddModal(false);
      setForm(emptyForm);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add item', 'error');
    }
  };

  const handleTransaction = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post(`/inventory/${txModal.item.id}/transaction`, {
        transaction_type: txModal.type,
        quantity: Number(txForm.quantity),
        notes: txForm.notes
      });
      showToast(res.data.message);
      setTxModal(null);
      setTxForm({ quantity: '', notes: '' });
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Transaction failed', 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/inventory/${id}`);
      showToast('Item deleted');
      loadData();
    } catch {
      showToast('Failed to delete item', 'error');
    }
  };

  const filtered = items.filter((i) =>
    `${i.item_name} ${i.category} ${i.location || ''} ${i.supplier_name || ''}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Hostel Inventory Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Track hostel assets, consumables, stock additions, and usage logs</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setLowStockOnly(!lowStockOnly)} className={lowStockOnly ? 'btn-primary' : 'btn-secondary'}>
            <AlertTriangle className="w-4 h-4" /> {lowStockOnly ? 'Showing Low Stock' : 'Low Stock Only'}
          </button>
          {isAdmin && (
            <button onClick={() => { setForm(emptyForm); setAddModal(true); }} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Item
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <input
            type="text"
            placeholder="Search items by name, category, location, or supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field max-w-md"
          />
        </div>
        {loading ? <LoadingSpinner /> : filtered.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Reorder</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((item) => {
                  const isLow = Number(item.quantity) <= Number(item.reorder_level);
                  return (
                    <tr key={item.id} className={isLow ? 'bg-rose-50/40 dark:bg-rose-950/20' : ''}>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        {isLow && <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />}
                        {item.item_name}
                      </td>
                      <td className="px-4 py-3">{item.category}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{item.location}</td>
                      <td className={`px-4 py-3 font-bold ${isLow ? 'text-rose-600' : 'text-emerald-600'}`}>{item.quantity} {item.unit}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{item.reorder_level} {item.unit}</td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {isAdmin && (
                          <button onClick={() => setTxModal({ item, type: 'addition' })} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                            <ArrowUpCircle className="w-3.5 h-3.5" /> Add
                          </button>
                        )}
                        <button onClick={() => setTxModal({ item, type: 'usage' })} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold">
                          <ArrowDownCircle className="w-3.5 h-3.5" /> Use
                        </button>
                        {isAdmin && (
                          <button onClick={() => handleDelete(item.id)} className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transaction History */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Recent Stock Additions & Usage Log</h3>
        {transactions.length === 0 ? <EmptyState title="No transactions yet" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2">Notes</th>
                  <th className="px-3 py-2">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2 font-mono">{t.created_at}</td>
                    <td className="px-3 py-2 font-semibold">{t.item_name}</td>
                    <td className="px-3 py-2"><StatusBadge status={t.transaction_type === 'addition' ? 'active' : 'exit'} /></td>
                    <td className="px-3 py-2 font-bold">{t.transaction_type === 'addition' ? '+' : '-'}{t.quantity}</td>
                    <td className="px-3 py-2 text-slate-500">{t.notes || '—'}</td>
                    <td className="px-3 py-2">{t.recorded_by_name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={addModal} onClose={() => setAddModal(false)} title="Add Hostel Inventory Item">
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Item Name</label>
            <input required placeholder="e.g., LED Bulb 12W" className="input-field" value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="Furniture">Furniture</option>
                <option value="Electrical">Electrical</option>
                <option value="Plumbing">Plumbing</option>
                <option value="Cleaning & Hygiene">Cleaning & Hygiene</option>
                <option value="Safety Equipment">Safety Equipment</option>
                <option value="Bedding & Linen">Bedding & Linen</option>
                <option value="General">General</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit</label>
              <input required placeholder="units" className="input-field" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Initial Qty</label>
              <input type="number" required min="0" placeholder="20" className="input-field" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reorder Level</label>
              <input type="number" min="0" placeholder="5" className="input-field" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit Cost (₹)</label>
              <input type="number" min="0" placeholder="250" className="input-field" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Storage Location</label>
              <input placeholder="Main Store Room" className="input-field" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Supplier</label>
              <input placeholder="Supplier Name" className="input-field" value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Item</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!txModal} onClose={() => setTxModal(null)} title={`${txModal?.type === 'addition' ? 'Add Stock' : 'Record Usage'} — ${txModal?.item?.item_name}`}>
        <form onSubmit={handleTransaction} className="space-y-3">
          <p className="text-xs text-slate-500">Current Stock: <strong>{txModal?.item?.quantity} {txModal?.item?.unit}</strong></p>
          <div>
            <label className="block text-xs font-semibold mb-1">Quantity</label>
            <input type="number" min="0.01" step="0.01" required placeholder="Enter quantity" className="input-field" value={txForm.quantity} onChange={(e) => setTxForm({ ...txForm, quantity: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Notes</label>
            <input placeholder="e.g., Used in Block A maintenance" className="input-field" value={txForm.notes} onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Confirm</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
