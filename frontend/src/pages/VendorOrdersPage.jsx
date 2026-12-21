import { useState, useEffect } from 'react';
import { Truck, CheckCircle2, Clock } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState, StatusBadge } from '../components/UI';

export default function VendorOrdersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isVendor = user?.role === 'vendor';

  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/mess/restock-requests');
      const all = Array.isArray(res.data?.data) ? res.data.data : [];
      setOrders(all.filter((o) => o.status === 'ordered'));
    } catch {
      showToast('Failed to load supply orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDeliveryUpdate = async (orderId, delivery_status) => {
    try {
      const res = await api.patch(`/mess/restock-requests/${orderId}/delivery`, {
        delivery_status,
        delivery_notes: notes[orderId] || undefined
      });
      showToast(res.data.message);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update delivery status', 'error');
    }
  };

  const filtered = filter === 'all' ? orders : orders.filter((o) => (o.delivery_status || 'awaiting_dispatch') === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Truck className="w-5 h-5" /> Supply Orders & Deliveries
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track Warden-placed hostel supply orders and update dispatch & delivery status
          </p>
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="input-field w-48">
          <option value="all">All Delivery Status</option>
          <option value="awaiting_dispatch">Awaiting Dispatch</option>
          <option value="dispatched">Dispatched</option>
          <option value="delivered">Delivered</option>
        </select>
      </div>

      <div className="card">
        {loading ? (
          <LoadingSpinner />
        ) : filtered.length === 0 ? (
          <EmptyState title="No supply orders" subtitle="Approved hostel supply orders will appear here." />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((o) => {
              const dStatus = o.delivery_status || 'awaiting_dispatch';
              return (
                <div key={o.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={dStatus === 'delivered' ? 'resolved' : dStatus === 'dispatched' ? 'in_progress' : 'pending'} />
                      <span className="text-xs font-medium text-slate-500 uppercase">{dStatus.replace('_', ' ')}</span>
                      <span className="text-xs text-slate-400">• Ordered {new Date(o.handled_at || o.created_at).toLocaleDateString()}</span>
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {o.item_name} — {o.requested_units} {o.unit}
                    </p>
                    <p className="text-xs text-slate-500">
                      Supplier: {o.supplier_name || 'Approved Supplier'} • Approved by: {o.handled_by_name || 'Warden'}
                    </p>
                    {(o.notes || o.delivery_notes) && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {o.delivery_notes ? `Dispatch Note: ${o.delivery_notes}` : `Order Note: ${o.notes}`}
                      </p>
                    )}
                  </div>

                  {isVendor && dStatus !== 'delivered' && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        placeholder="Dispatch / vehicle note..."
                        className="input-field py-1.5 text-xs sm:w-48"
                        value={notes[o.id] || ''}
                        onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })}
                      />
                      {dStatus === 'awaiting_dispatch' && (
                        <button
                          onClick={() => handleDeliveryUpdate(o.id, 'dispatched')}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
                        >
                          <Clock className="w-3.5 h-3.5" /> Mark Dispatched
                        </button>
                      )}
                      <button
                        onClick={() => handleDeliveryUpdate(o.id, 'delivered')}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark Delivered
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
