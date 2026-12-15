import { useState, useEffect } from 'react';
import { Plus, Send, CheckCircle2, XCircle, Package } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState, Modal, StatusBadge } from '../components/UI';

export default function MessPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isWarden = user?.role === 'warden';
  const isMessManager = user?.role === 'mess_manager';

  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [supplierDropdownOpen, setSupplierDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Warden: Add Item modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const emptyItemForm = { item_name: '', category: 'Grains & Pulses', unit: '', supplier_name: '' };
  const [itemForm, setItemForm] = useState(emptyItemForm);

  // Mess Manager: Restock Request modal
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const emptyReqForm = { item_id: '', item_name: '', requested_units: '', unit: '', supplier_name: '', notes: '' };
  const [reqForm, setReqForm] = useState(emptyReqForm);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [mRes, sRes, rRes] = await Promise.all([
        api.get('/mess'),
        api.get('/mess/suppliers'),
        api.get('/mess/restock-requests')
      ]);
      setItems(Array.isArray(mRes.data?.data) ? mRes.data.data : []);
      setSuppliers(Array.isArray(sRes.data?.data) ? sRes.data.data : []);
      setRequests(Array.isArray(rRes.data?.data) ? rRes.data.data : []);
    } catch {
      showToast('Failed to load mess inventory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddItem = async (e) => {
    e.preventDefault();
    try {
      await api.post('/mess', itemForm);
      showToast('Inventory item added');
      setAddModalOpen(false);
      setItemForm(emptyItemForm);
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add item', 'error');
    }
  };

  const handleUpdateUnit = async (item, newUnit) => {
    const trimmed = String(newUnit || '').trim();
    if (!trimmed) return;
    try {
      await api.patch(`/mess/${item.id}`, { unit: trimmed });
      showToast(`Unit updated for ${item.item_name}`);
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const handleSubmitRestock = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/mess/restock-requests', reqForm);
      showToast(res.data.message);
      setReqModalOpen(false);
      setReqForm(emptyReqForm);
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to send request', 'error');
    }
  };

  const handleWardenOrder = async (reqId, status, supplierName) => {
    try {
      const res = await api.patch(`/mess/restock-requests/${reqId}`, {
        status,
        supplier_name: supplierName || undefined
      });
      showToast(res.data.message);
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    }
  };

  const filteredSuppliers = suppliers.filter((s) =>
    s.toLowerCase().includes((itemForm.supplier_name || '').toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="w-5 h-5" /> Mess Inventory Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isMessManager
              ? 'Request item restocks from the Warden (Warden places supplier orders directly)'
              : 'Manage inventory units, suppliers, and place direct supplier orders'}
          </p>
        </div>
        <div className="flex gap-2">
          {isMessManager && (
            <button onClick={() => { setReqForm(emptyReqForm); setReqModalOpen(true); }} className="btn-primary">
              <Send className="w-4 h-4" /> Request Restock
            </button>
          )}
          {isWarden && (
            <button onClick={() => { setItemForm(emptyItemForm); setAddModalOpen(true); }} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Inventory Item
            </button>
          )}
        </div>
      </div>

      {/* Inventory Table (unit-based; no quantity, reorder_level, unit_cost) */}
      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Mess Inventory Items</h3>
        </div>
        {loading ? <LoadingSpinner /> : items.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Quick Adjust (Unit)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{item.item_name}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.category}</td>
                    <td className="px-4 py-3 font-medium text-navy-700 dark:text-blue-300">{item.unit}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{item.supplier_name || 'External Vendor'}</td>
                    <td className="px-4 py-3 text-right">
                      {isWarden ? (
                        <div className="inline-flex gap-1.5">
                          {['kg', 'liters', 'packs', 'bags'].map((u) => (
                            <button
                              key={u}
                              onClick={() => handleUpdateUnit(item, u)}
                              className={`px-2 py-1 rounded text-xs font-medium border ${
                                item.unit.toLowerCase() === u
                                  ? 'bg-navy-900 text-white border-navy-900 dark:bg-blue-600'
                                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {u}
                            </button>
                          ))}
                        </div>
                      ) : isMessManager ? (
                        <button
                          onClick={() => {
                            setReqForm({
                              item_id: item.id,
                              item_name: item.item_name,
                              requested_units: '',
                              unit: item.unit,
                              supplier_name: item.supplier_name || '',
                              notes: ''
                            });
                            setReqModalOpen(true);
                          }}
                          className="btn-secondary text-xs py-1 px-2.5"
                        >
                          <Send className="w-3.5 h-3.5" /> Request Restock
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Restock Requests Section */}
      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Restock Requests & Supplier Orders
          </h3>
        </div>
        {requests.length === 0 ? (
          <EmptyState title="No restock requests" subtitle="Mess Manager restock requests will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Requested</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Requested By</th>
                  <th className="px-4 py-3">Status</th>
                  {isWarden && <th className="px-4 py-3 text-right">Warden Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{r.item_name}</td>
                    <td className="px-4 py-3">{r.requested_units} {r.unit}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{r.supplier_name || 'Available Supplier'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{r.requested_by_name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status === 'ordered' ? 'approved' : r.status === 'rejected' ? 'rejected' : 'pending'} />
                    </td>
                    {isWarden && (
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {r.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleWardenOrder(r.id, 'ordered', r.supplier_name)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Place Order
                            </button>
                            <button
                              onClick={() => handleWardenOrder(r.id, 'rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Warden: Add Item Modal */}
      <Modal open={addModalOpen} onClose={() => setAddModalOpen(false)} title="Add Mess Inventory Item">
        <form onSubmit={handleAddItem} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Item Name</label>
            <input required placeholder="e.g., Basmati Rice" className="input-field" value={itemForm.item_name} onChange={(e) => setItemForm({ ...itemForm, item_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select className="input-field" value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}>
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
              <input required placeholder="kg / liters / packs" className="input-field" value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} />
            </div>
          </div>
          <div className="relative">
            <label className="block text-xs font-semibold mb-1">Supplier Name (Searchable)</label>
            <input
              type="text"
              placeholder="Search existing supplier or type new..."
              className="input-field"
              value={itemForm.supplier_name}
              onFocus={() => setSupplierDropdownOpen(true)}
              onBlur={() => setTimeout(() => setSupplierDropdownOpen(false), 150)}
              onChange={(e) => {
                setItemForm({ ...itemForm, supplier_name: e.target.value });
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
                        setItemForm({ ...itemForm, supplier_name: sup });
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
            <button type="button" onClick={() => setAddModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add Item</button>
          </div>
        </form>
      </Modal>

      {/* Mess Manager: Restock Request Modal */}
      <Modal open={reqModalOpen} onClose={() => setReqModalOpen(false)} title="Request Item Restock from Warden">
        <form onSubmit={handleSubmitRestock} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Item Name</label>
            <input required placeholder="e.g., Cooking Oil" className="input-field" value={reqForm.item_name} onChange={(e) => setReqForm({ ...reqForm, item_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Requested Amount</label>
              <input required placeholder="e.g., 20" className="input-field" value={reqForm.requested_units} onChange={(e) => setReqForm({ ...reqForm, requested_units: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit</label>
              <input required placeholder="liters / kg / packs" className="input-field" value={reqForm.unit} onChange={(e) => setReqForm({ ...reqForm, unit: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Preferred Supplier (Optional)</label>
            <input placeholder="e.g., Local Agro Foods" className="input-field" value={reqForm.supplier_name} onChange={(e) => setReqForm({ ...reqForm, supplier_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Notes</label>
            <textarea rows={2} placeholder="Urgency or reason for restock..." className="input-field" value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReqModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Send Request to Warden</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
