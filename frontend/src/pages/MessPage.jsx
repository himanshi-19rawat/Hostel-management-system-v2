import { useState, useEffect } from 'react';
import { Plus, AlertTriangle, PackagePlus } from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function MessPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    item_name: '', category: 'Grains & Pulses', quantity: 50, unit: 'kg', reorder_level: 15, unit_cost: 60, supplier_name: ''
  });

  const loadMess = async () => {
    setLoading(true);
    try {
      const res = await api.get('/mess');
      setItems(res.data.data);
    } catch (err) {
      showToast('Failed to load mess inventory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMess();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api.post('/mess', form);
      showToast('Inventory item added');
      setModalOpen(false);
      setForm({ item_name: '', category: 'Grains & Pulses', quantity: 50, unit: 'kg', reorder_level: 15, unit_cost: 60, supplier_name: '' });
      loadMess();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add item', 'error');
    }
  };

  const adjustStock = async (item, delta) => {
    const newQty = Math.max(0, Number(item.quantity) + delta);
    try {
      await api.patch(`/mess/${item.id}`, { quantity: newQty, restock: delta > 0 });
      showToast(`Stock updated for ${item.item_name}`);
      loadMess();
    } catch (err) {
      showToast('Failed to update stock', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Mess Inventory Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Track food supplies, reorder alerts, and supplier restocks</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Stock Item
        </button>
      </div>

      <div className="card">
        {loading ? <LoadingSpinner /> : items.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Current Stock</th>
                  <th className="px-4 py-3">Reorder Level</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Quick Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const isLow = Number(item.quantity) <= Number(item.reorder_level);
                  return (
                    <tr key={item.id} className={isLow ? 'bg-rose-50/40 dark:bg-rose-950/20' : ''}>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        {isLow && <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />}
                        {item.item_name}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.category}</td>
                      <td className="px-4 py-3 font-bold">
                        <span className={isLow ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                          {item.quantity} {item.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{item.reorder_level} {item.unit}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{item.supplier_name || '—'}</td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        <button onClick={() => adjustStock(item, -5)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">-5</button>
                        <button onClick={() => adjustStock(item, 10)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                          <PackagePlus className="w-3.5 h-3.5" /> +10
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Mess Inventory Item">
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Item Name</label>
            <input required className="input-field" value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="Grains & Pulses">Grains & Pulses</option>
                <option value="Vegetables & Fruits">Vegetables & Fruits</option>
                <option value="Dairy">Dairy</option>
                <option value="Spices & Oil">Spices & Oil</option>
                <option value="Beverages">Beverages</option>
                <option value="Fuel & Supplies">Fuel & Supplies</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit</label>
              <input required className="input-field" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Initial Quantity</label>
              <input type="number" required className="input-field" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reorder Alert Level</label>
              <input type="number" required className="input-field" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Supplier Name</label>
            <input className="input-field" value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add Item</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
