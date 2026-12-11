import { useState, useEffect } from 'react';
import { Search } from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState } from '../components/UI';

export default function GateLogsPage() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/gate/logs', { params: { action_type: actionFilter, search } });
      setLogs(res.data.data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load gate logs', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [actionFilter]);

  const filtered = logs.filter((l) =>
    `${l.student_name} ${l.roll_number} ${l.checkpoint_name}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Gate Entry & Exit Checkpoint Logs</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Auditable timestamped security checkpoint records</p>
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search student, roll no, or checkpoint..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="input-field sm:w-40">
            <option value="all">All Actions</option>
            <option value="entry">Entry Only</option>
            <option value="exit">Exit Only</option>
          </select>
        </div>

        {loading ? <LoadingSpinner /> : filtered.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Checkpoint</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Purpose / Officer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-3 font-mono text-xs">{g.log_time}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{g.student_name}</p>
                      <p className="text-xs text-slate-500">{g.roll_number} {g.room_number ? `• ${g.room_number}` : ''}</p>
                    </td>
                    <td className="px-4 py-3">{g.checkpoint_name}</td>
                    <td className="px-4 py-3"><StatusBadge status={g.action_type} /></td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      <div>{g.purpose || '—'}</div>
                      {g.security_officer && <div>By: {g.security_officer}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
