import { useState, useEffect } from 'react';
import { Building2, Plus, Power, UserPlus, Trash2 } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, EmptyState, StatusBadge, Modal } from '../../components/UI';

export default function HostelsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const { showToast } = useToast();

  const [hostels, setHostels] = useState([]);
  const [wardens, setWardens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', category: 'boys', address: '', total_capacity: 100 });
  const [assignState, setAssignState] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const [hRes, wRes] = await Promise.all([api.get('/hostels'), api.get('/hostels/wardens')]);
      setHostels(Array.isArray(hRes.data?.data) ? hRes.data.data : []);
      setWardens(Array.isArray(wRes.data?.data) ? wRes.data.data : []);
    } catch {
      showToast('Failed to load hostels', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/hostels', form);
      showToast('Hostel created successfully');
      setModalOpen(false);
      setForm({ name: '', code: '', category: 'boys', address: '', total_capacity: 100 });
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create hostel', 'error');
    }
  };

  const handleToggle = async (id) => {
    try {
      const res = await api.patch(`/hostels/${id}/toggle`);
      showToast(res.data.message);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    }
  };

  const handleAssignWarden = async (hostelId) => {
    const wardenId = assignState[hostelId];
    if (!wardenId) return;
    try {
      await api.post(`/hostels/${hostelId}/wardens`, { warden_user_id: Number(wardenId) });
      showToast('Warden assigned to hostel');
      setAssignState({ ...assignState, [hostelId]: '' });
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Assignment failed', 'error');
    }
  };

  const handleRemoveWarden = async (hostelId, wardenId) => {
    try {
      await api.delete(`/hostels/${hostelId}/wardens/${wardenId}`);
      showToast('Warden removed from hostel');
      load();
    } catch {
      showToast('Removal failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5" /> Multi-Hostel Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage multiple Boys & Girls hostels — each hostel can be managed by one or more Wardens
          </p>
        </div>
        {isSuperAdmin && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Add Hostel
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : hostels.length === 0 ? (
        <EmptyState title="No hostels registered" />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {hostels.map((h) => (
            <div key={h.id} className="card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white">{h.name}</h3>
                    <span className="px-2 py-0.5 rounded text-xs font-semibold uppercase bg-navy-100 text-navy-800 dark:bg-slate-800 dark:text-blue-300">
                      {h.category}
                    </span>
                    <StatusBadge status={h.is_active ? 'active' : 'closed'} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Code: {h.code} • Capacity: {h.total_capacity} • Rooms: {h.room_count} • Students: {h.student_count}</p>
                  {h.address && <p className="text-xs text-slate-400">{h.address}</p>}
                </div>
                {isSuperAdmin && (
                  <button onClick={() => handleToggle(h.id)} className="btn-secondary text-xs py-1 px-2.5">
                    <Power className="w-3.5 h-3.5" /> {h.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                )}
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Assigned Wardens</p>
                {h.wardens.length === 0 ? (
                  <p className="text-xs text-slate-400">No wardens assigned yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {h.wardens.map((w) => (
                      <div key={w.warden_id} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-800/60">
                        <span><strong>{w.full_name}</strong> ({w.designation || 'Warden'})</span>
                        <button onClick={() => handleRemoveWarden(h.id, w.warden_id)} className="text-rose-500 hover:text-rose-700">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <select
                    className="input-field py-1 text-xs flex-1"
                    value={assignState[h.id] || ''}
                    onChange={(e) => setAssignState({ ...assignState, [h.id]: e.target.value })}
                  >
                    <option value="">Assign a warden...</option>
                    {wardens.map((w) => (
                      <option key={w.id} value={w.id}>{w.full_name} ({w.designation || 'Warden'})</option>
                    ))}
                  </select>
                  <button onClick={() => handleAssignWarden(h.id)} className="btn-secondary py-1 px-2.5 text-xs">
                    <UserPlus className="w-3.5 h-3.5" /> Assign
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add New Hostel">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Hostel Name</label>
            <input required placeholder="e.g., Girls Hostel C" className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Hostel Code</label>
              <input required placeholder="GH-C" className="input-field" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="boys">Boys Hostel</option>
                <option value="girls">Girls Hostel</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Capacity</label>
              <input type="number" min="1" required className="input-field" value={form.total_capacity} onChange={(e) => setForm({ ...form, total_capacity: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Address / Wing</label>
              <input placeholder="Campus Block" className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Hostel</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
