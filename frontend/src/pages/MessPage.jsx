import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, AlertTriangle, PackagePlus } from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState, Modal } from '../components/UI';

export default function MessPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const lowStockOnly = searchParams.get('low_stock') === 'true';

  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [supplierDropdownOpen, setSupplierDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const emptyForm = {
    item_name: '',
    category: 'Grains & Pulses',
    quantity: '',
    unit: '',
    reorder_level: '',
    unit_cost: '',
    supplier_name: ''
  };
  const [form, setForm] = useState(emptyForm);

  const loadMess = async () => {
    setLoading(true);
    try {
      const [mRes, sRes] = await Promise.all([
        api.get('/mess', { params: lowStockOnly ? { low_stock: 'true' } : {} }),
        api.get('/mess/suppliers')
      ]);
      setItems(mRes.data.data);
      setSuppliers(sRes.data.data || []);
    } catch {
      showToast('Failed to load mess inventory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMess();
  }, [lowStockOnly]);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api.post('/mess', {
        ...form,
        quantity: Number(form.quantity),
        reorder_level: Number(form.reorder_level) || 10,
        unit_cost: Number(form.unit_cost) || 0
      });
      showToast('Inventory item added');
      setModalOpen(false);
      setForm(emptyForm);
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
    } catch {
      showToast('Failed to update stock', 'error');
    }
  };

  const filteredSuppliers = suppliers.filter((s) =>
    s.toLowerCase().includes((form.supplier_name || '').toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Mess Inventory Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Track food supplies, reorder alerts, and supplier restocks</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setSearchParams(lowStockOnly ? {} : { low_stock: 'true' })}
            className={lowStockOnly ? 'btn-primary' : 'btn-secondary'}
          >
            <AlertTriangle className="w-4 h-4" />
            {lowStockOnly ? 'Showing Low Stock' : 'Low Stock Only'}
          </button>
          <button
            onClick={() => {
              setForm(emptyForm);
              setModalOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" /> Add Stock Item
          </button>
        </div>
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
            <input required placeholder="e.g., Basmati Rice" className="input-field" value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} />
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
              <input required placeholder="kg" className="input-field" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Quantity</label>
              <input type="number" step="0.01" min="0" required placeholder="50" className="input-field" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reorder Level</label>
              <input type="number" step="0.01" min="0" required placeholder="15" className="input-field" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit Cost (₹)</label>
              <input type="number" step="0.01" min="0" placeholder="60" className="input-field" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} />
            </div>
          </div>
          <div className="relative">
            <label className="block text-xs font-semibold mb-1">Supplier Name (Searchable)</label>
            <input
              type="text"
              placeholder="Search existing supplier or type new..."
              className="input-field"
              value={form.supplier_name}
              onFocus={() => setSupplierDropdownOpen(true)}
              onBlur={() => setTimeout(() => setSupplierDropdownOpen(false), 150)}
              onChange={(e) => {
                setForm({ ...form, supplier_name: e.target.value });
                setSupplierDropdownOpen(true);
              }}
            />
            {supplierDropdownOpen && filteredSuppliers.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg text-sm">
                {filteredSuppliers.map((sup) => (
                  <li key={sup}>
                    <button
                      type="button"
                      onMouseDown={() => {
                        setForm({ ...form, supplier_name: sup });
                        setSupplierDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100"
                    >
                      {sup}
                    </button>
                  </li>
                ))}
              </ul>
            )}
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
