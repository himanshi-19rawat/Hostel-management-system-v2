import { useState, useEffect } from 'react';
import { Search } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, StatusBadge } from '../components/UI';

export default function SearchPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isSecurity = user?.role === 'security';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ students: [], rooms: [], visitors: [], complaints: [], inventory: [] });
  const [loading, setLoading] = useState(false);

  const runSearch = async (q) => {
    setLoading(true);
    try {
      const res = await api.get('/search', { params: { q } });
      setResults(res.data.data);
    } catch {
      showToast('Search failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch('');
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Advanced Search & Filters</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isSecurity ? 'Search students (safe ID/room/presence only) and visitors' : 'Search across students, rooms, visitors, complaints, and hostel inventory'}
        </p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); runSearch(query); }} className="card p-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, roll number, room, category, or status..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>
        <button type="submit" className="btn-primary">Search</button>
      </form>

      {loading ? <LoadingSpinner /> : (
        <div className="space-y-5">
          <div className="card p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Students ({results.students.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Roll No</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Department</th>
                    <th className="px-3 py-2">Room</th>
                    <th className="px-3 py-2">Presence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {results.students.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-medium">{s.roll_number}</td>
                      <td className="px-3 py-2 font-semibold">{s.full_name}</td>
                      <td className="px-3 py-2 text-xs">{s.department}</td>
                      <td className="px-3 py-2">{s.room_number || '—'}</td>
                      <td className="px-3 py-2"><StatusBadge status={s.presence_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Visitors ({results.visitors.length})</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {results.visitors.map((v) => (
                <div key={v.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{v.visitor_name}</p>
                    <p className="text-slate-500">Visiting: {v.student_name}</p>
                  </div>
                  <StatusBadge status={v.status === 'checked_in' ? 'inside' : 'closed'} />
                </div>
              ))}
            </div>
          </div>

          {!isSecurity && (
            <>
              <div className="card p-5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Rooms ({results.rooms.length})</h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {results.rooms.map((r) => (
                    <div key={r.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                      <div>
                        <p className="font-bold">{r.room_number}</p>
                        <p className="text-slate-500">{r.block_name} • {r.room_type}</p>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="card p-5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Hostel Inventory ({results.inventory.length})</h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {results.inventory.map((i) => (
                    <div key={i.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                      <div>
                        <p className="font-semibold">{i.item_name}</p>
                        <p className="text-slate-500">{i.category} • {i.location}</p>
                      </div>
                      <span className="font-bold">{i.quantity} {i.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
