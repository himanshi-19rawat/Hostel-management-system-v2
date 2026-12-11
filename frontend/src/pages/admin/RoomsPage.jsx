import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, BedDouble, UserPlus, LogOut } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/UI';

export default function RoomsPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const roomFilter = searchParams.get('filter') || 'all';
  const [rooms, setRooms] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [roomModal, setRoomModal] = useState(false);
  const [allocModal, setAllocModal] = useState(false);

  const [rForm, setRForm] = useState({
    room_number: '', block_name: 'Block A', floor_number: 1, room_type: 'Double', capacity: 2, monthly_fee: 5500, amenities: 'Bed, Study Table, Wardrobe, Wi-Fi'
  });
  const [aForm, setAForm] = useState({ room_id: '', student_id: '', bed_number: '' });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [rmRes, alRes, stRes] = await Promise.all([
        api.get('/rooms'),
        api.get('/rooms/allocations'),
        api.get('/admin/students')
      ]);
      setRooms(rmRes.data.data);
      setAllocations(alRes.data.data);
      setStudents(stRes.data.data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load rooms', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddRoom = async (e) => {
    e.preventDefault();
    try {
      await api.post('/rooms', rForm);
      showToast('Room added successfully');
      setRoomModal(false);
      setRForm({ room_number: '', block_name: 'Block A', floor_number: 1, room_type: 'Double', capacity: 2, monthly_fee: 5500, amenities: 'Bed, Study Table, Wardrobe, Wi-Fi' });
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add room', 'error');
    }
  };

  const handleAllocate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/rooms/allocate', aForm);
      showToast('Bed allocated successfully');
      setAllocModal(false);
      setAForm({ room_id: '', student_id: '', bed_number: '' });
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Allocation failed', 'error');
    }
  };

  const handleVacate = async (allocationId) => {
    try {
      await api.post(`/rooms/vacate/${allocationId}`);
      showToast('Bed vacated successfully');
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to vacate', 'error');
    }
  };

  if (loading) return <LoadingSpinner />;

  const availableRooms = rooms.filter((r) => r.status === 'available' && r.occupied_beds < r.capacity);
  const unassignedStudents = students.filter((s) => !s.room_number);
  const displayedRooms = rooms.filter((r) => {
    if (roomFilter === 'occupied') return Number(r.occupied_beds) > 0;
    if (roomFilter === 'available') return r.status === 'available' && Number(r.occupied_beds) < Number(r.capacity);
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Rooms & Bed Allocations</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Configure hostel rooms and assign beds with over-capacity protection</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setAllocModal(true)} className="btn-secondary">
            <UserPlus className="w-4 h-4" /> Allocate Bed
          </button>
          <button onClick={() => setRoomModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Add Room
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All Rooms (${rooms.length})` },
          { key: 'occupied', label: `Occupied Rooms (${rooms.filter((r) => Number(r.occupied_beds) > 0).length})` },
          { key: 'available', label: `Available Beds (${availableRooms.length} rooms)` }
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setSearchParams(tab.key === 'all' ? {} : { filter: tab.key })}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              roomFilter === tab.key
                ? 'bg-navy-800 text-white dark:bg-blue-600'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Rooms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedRooms.map((r) => (
          <div key={r.id} className="card p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-navy-50 dark:bg-blue-950/60 text-navy-800 dark:text-blue-300">
                  <BedDouble className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white">{r.room_number}</h3>
                  <p className="text-xs text-slate-500">{r.block_name} • Floor {r.floor_number} • {r.room_type}</p>
                </div>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Occupancy: <strong className="text-slate-900 dark:text-white">{r.occupied_beds} / {r.capacity}</strong></span>
              <span className="font-semibold text-navy-800 dark:text-blue-400">₹{Number(r.monthly_fee).toLocaleString()}/mo</span>
            </div>
            <p className="text-xs text-slate-500 truncate">{r.amenities}</p>
          </div>
        ))}
      </div>

      {/* Active Allocations Table */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Room Allocations</h3>
        {allocations.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Bed No</th>
                  <th className="px-4 py-3">Allocated Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allocations.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{a.student_name}</p>
                      <p className="text-xs text-slate-500">{a.roll_number}</p>
                    </td>
                    <td className="px-4 py-3">{a.room_number} ({a.block_name})</td>
                    <td className="px-4 py-3 font-medium">{a.bed_number}</td>
                    <td className="px-4 py-3 text-slate-500">{a.allocated_date}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {a.status === 'active' && (
                        <button onClick={() => handleVacate(a.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/50 text-xs font-medium">
                          <LogOut className="w-3.5 h-3.5" /> Vacate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Room Modal */}
      <Modal open={roomModal} onClose={() => setRoomModal(false)} title="Add Hostel Room">
        <form onSubmit={handleAddRoom} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Room Number</label>
              <input required placeholder="C-101" className="input-field" value={rForm.room_number} onChange={(e) => setRForm({ ...rForm, room_number: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Block Name</label>
              <input required className="input-field" value={rForm.block_name} onChange={(e) => setRForm({ ...rForm, block_name: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Type</label>
              <select className="input-field" value={rForm.room_type} onChange={(e) => setRForm({ ...rForm, room_type: e.target.value })}>
                <option value="Single">Single</option>
                <option value="Double">Double</option>
                <option value="Triple">Triple</option>
                <option value="Dormitory">Dormitory</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Capacity</label>
              <input type="number" min="1" max="10" required className="input-field" value={rForm.capacity} onChange={(e) => setRForm({ ...rForm, capacity: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Monthly Fee (₹)</label>
              <input type="number" required className="input-field" value={rForm.monthly_fee} onChange={(e) => setRForm({ ...rForm, monthly_fee: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Amenities</label>
            <input className="input-field" value={rForm.amenities} onChange={(e) => setRForm({ ...rForm, amenities: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRoomModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Room</button>
          </div>
        </form>
      </Modal>

      {/* Allocate Bed Modal */}
      <Modal open={allocModal} onClose={() => setAllocModal(false)} title="Allocate Bed to Student">
        <form onSubmit={handleAllocate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Select Available Room</label>
            <select required className="input-field" value={aForm.room_id} onChange={(e) => setAForm({ ...aForm, room_id: e.target.value })}>
              <option value="">-- Choose Room --</option>
              {availableRooms.map((r) => (
                <option key={r.id} value={r.id}>{r.room_number} ({r.block_name}) - {r.occupied_beds}/{r.capacity} beds</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Select Unassigned Student</label>
            <select required className="input-field" value={aForm.student_id} onChange={(e) => setAForm({ ...aForm, student_id: e.target.value })}>
              <option value="">-- Choose Student --</option>
              {unassignedStudents.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.roll_number})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Bed Number</label>
            <input required placeholder="e.g. A-102-B1" className="input-field" value={aForm.bed_number} onChange={(e) => setAForm({ ...aForm, bed_number: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAllocModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Allocate Bed</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
