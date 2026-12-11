import { useState, useEffect } from 'react';
import { UserPlus, Link2, Trash2, Search, Eye, Pencil, Power } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/UI';

const sanitizeTenDigits = (val) => String(val || '').replace(/\D/g, '').slice(0, 10);
const isTenDigits = (val) => /^\d{10}$/.test(String(val || '').trim());

export default function StudentsPage() {
  const { showToast } = useToast();
  const [students, setStudents] = useState([]);
  const [links, setLinks] = useState([]);
  const [parents, setParents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [presenceFilter, setPresenceFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');

  const [studentModal, setStudentModal] = useState(false);
  const [editStudent, setEditStudent] = useState(null);
  const [viewStudent, setViewStudent] = useState(null);
  const [linkModal, setLinkModal] = useState(false);

  const [formErrors, setFormErrors] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [linkError, setLinkError] = useState('');

  const emptyStudentForm = {
    full_name: '', email: '', password: 'Password@123', phone: '',
    roll_number: '', department: 'Computer Science', year_of_study: 1, gender: 'Male', blood_group: 'O+', emergency_contact: '', home_address: ''
  };
  const [sForm, setSForm] = useState(emptyStudentForm);
  const [eForm, setEForm] = useState({
    full_name: '', phone: '', department: '', year_of_study: 1, gender: 'Male', blood_group: '', emergency_contact: '', home_address: ''
  });
  const [lForm, setLForm] = useState({ parent_user_id: '', student_id: '', relationship: 'Father', parent_phone: '' });

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, lRes] = await Promise.all([api.get('/admin/students'), api.get('/admin/parent-links')]);
      setStudents(sRes.data.data);
      setLinks(lRes.data.data);
      setParents(lRes.data.parents);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddStudent = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!isTenDigits(sForm.phone)) errs.phone = 'Phone number must be exactly 10 digits.';
    if (!isTenDigits(sForm.emergency_contact)) errs.emergency_contact = 'Emergency contact must be exactly 10 digits.';
    if (Object.keys(errs).length) {
      setFormErrors(errs);
      showToast('Please enter valid 10-digit phone numbers.', 'error');
      return;
    }
    setFormErrors({});
    try {
      await api.post('/admin/students', sForm);
      showToast('Student created successfully');
      setStudentModal(false);
      setSForm(emptyStudentForm);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add student', 'error');
    }
  };

  const openEditModal = (s) => {
    setEditStudent(s);
    setEditErrors({});
    setEForm({
      full_name: s.full_name || '',
      phone: sanitizeTenDigits(s.phone),
      department: s.department || '',
      year_of_study: s.year_of_study || 1,
      gender: s.gender || 'Male',
      blood_group: s.blood_group || '',
      emergency_contact: sanitizeTenDigits(s.emergency_contact),
      home_address: s.home_address || ''
    });
  };

  const handleEditStudent = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!isTenDigits(eForm.phone)) errs.phone = 'Phone number must be exactly 10 digits.';
    if (!isTenDigits(eForm.emergency_contact)) errs.emergency_contact = 'Emergency contact must be exactly 10 digits.';
    if (Object.keys(errs).length) {
      setEditErrors(errs);
      showToast('Please enter valid 10-digit phone numbers.', 'error');
      return;
    }
    setEditErrors({});
    try {
      await api.put(`/admin/students/${editStudent.id}`, eForm);
      showToast('Student profile updated successfully');
      setEditStudent(null);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update student', 'error');
    }
  };

  const handleToggleStudent = async (s) => {
    try {
      const res = await api.patch(`/admin/students/${s.id}/toggle`);
      showToast(res.data.message);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update student status', 'error');
    }
  };

  const handleLinkParent = async (e) => {
    e.preventDefault();
    if (!isTenDigits(lForm.parent_phone)) {
      const msg = 'Parent contact number must be exactly 10 digits.';
      setLinkError(msg);
      showToast(msg, 'error');
      return;
    }
    setLinkError('');
    try {
      await api.post('/admin/parent-links', lForm);
      showToast('Parent linked to student successfully');
      setLinkModal(false);
      setLForm({ parent_user_id: '', student_id: '', relationship: 'Father', parent_phone: '' });
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to link parent', 'error');
    }
  };

  const removeLink = async (id) => {
    try {
      await api.delete(`/admin/parent-links/${id}`);
      showToast('Parent-student link removed');
      loadData();
    } catch {
      showToast('Failed to remove link', 'error');
    }
  };

  const filtered = students.filter((s) => {
    const matchesSearch = `${s.full_name} ${s.roll_number} ${s.department} ${s.email}`.toLowerCase().includes(search.toLowerCase());
    const matchesPresence = presenceFilter === 'all' || s.presence_status === presenceFilter;
    const matchesAccount = accountFilter === 'all' || (accountFilter === 'active' ? s.is_active === 1 : s.is_active === 0);
    return matchesSearch && matchesPresence && matchesAccount;
  });

  const activeCount = students.filter((s) => s.is_active === 1).length;
  const inactiveCount = students.filter((s) => s.is_active === 0).length;

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Students & Parent Connections</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            View, add, edit, link parents, and deactivate student accounts while preserving historical records
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setLinkError('');
              setLForm({ parent_user_id: '', student_id: '', relationship: 'Father', parent_phone: '' });
              setLinkModal(true);
            }}
            className="btn-secondary"
          >
            <Link2 className="w-4 h-4" /> Link Parent
          </button>
          <button
            onClick={() => {
              setFormErrors({});
              setSForm(emptyStudentForm);
              setStudentModal(true);
            }}
            className="btn-primary"
          >
            <UserPlus className="w-4 h-4" /> Add Student
          </button>
        </div>
      </div>

      {/* Student Counts Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">Total Students</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white">{students.length}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">Active Accounts</p>
          <p className="text-xl font-bold text-emerald-600">{activeCount}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">Deactivated (Archived)</p>
          <p className="text-xl font-bold text-slate-500">{inactiveCount}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">Showing Filtered</p>
          <p className="text-xl font-bold text-navy-800 dark:text-blue-400">{filtered.length}</p>
        </div>
      </div>

      {/* Students Table */}
      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search students by name, roll no, email, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <select value={presenceFilter} onChange={(e) => setPresenceFilter(e.target.value)} className="input-field sm:w-40">
            <option value="all">All Presence</option>
            <option value="inside">Inside</option>
            <option value="outside">Outside</option>
            <option value="on_leave">On Leave</option>
          </select>
          <select value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)} className="input-field sm:w-40">
            <option value="all">All Accounts</option>
            <option value="active">Active Only</option>
            <option value="inactive">Deactivated</option>
          </select>
        </div>
        {filtered.length === 0 ? <EmptyState /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Room / Bed</th>
                  <th className="px-4 py-3">Presence</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium">{s.roll_number}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{s.full_name}</p>
                      <p className="text-xs text-slate-500">{s.email}</p>
                    </td>
                    <td className="px-4 py-3">{s.department} (Yr {s.year_of_study})</td>
                    <td className="px-4 py-3">{s.room_number ? `${s.room_number} (${s.bed_number})` : 'Unassigned'}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.presence_status} /></td>
                    <td className="px-4 py-3"><StatusBadge status={s.is_active ? 'active' : 'closed'} /></td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setViewStudent(s)}
                        title="View Student"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      <button
                        onClick={() => openEditModal(s)}
                        title="Edit Student"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => handleToggleStudent(s)}
                        title={s.is_active ? 'Deactivate Account' : 'Reactivate Account'}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-medium ${
                          s.is_active
                            ? 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/50'
                            : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-800 dark:hover:bg-emerald-950/50'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" /> {s.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Parent Links Table */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Active Parent-Student Links ({links.length})</h3>
        {links.length === 0 ? <EmptyState title="No parent links" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Parent Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Relationship</th>
                  <th className="px-4 py-3">Linked Student</th>
                  <th className="px-4 py-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {links.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{l.parent_name}</p>
                      <p className="text-xs text-slate-500">{l.parent_email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{l.parent_phone || '—'}</td>
                    <td className="px-4 py-3">{l.relationship}</td>
                    <td className="px-4 py-3">{l.student_name} ({l.roll_number})</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => removeLink(l.id)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Student Modal */}
      <Modal open={!!viewStudent} onClose={() => setViewStudent(null)} title={`Student Profile — ${viewStudent?.roll_number}`}>
        {viewStudent && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
              <div>
                <p className="text-xs text-slate-500">Full Name</p>
                <p className="font-semibold text-slate-900 dark:text-white">{viewStudent.full_name}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="font-medium">{viewStudent.email}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-medium">{viewStudent.phone || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Emergency Contact</p>
                <p className="font-medium">{viewStudent.emergency_contact || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Department & Year</p>
                <p className="font-medium">{viewStudent.department} (Year {viewStudent.year_of_study})</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Room / Bed</p>
                <p className="font-medium">{viewStudent.room_number ? `${viewStudent.room_number} • ${viewStudent.bed_number}` : 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Gender / Blood Group</p>
                <p className="font-medium">{viewStudent.gender} / {viewStudent.blood_group || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Account Status</p>
                <StatusBadge status={viewStudent.is_active ? 'active' : 'closed'} />
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500">Home Address</p>
              <p className="text-slate-700 dark:text-slate-300">{viewStudent.home_address || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Linked Parent(s)</p>
              {links.filter((l) => l.student_id === viewStudent.id).length === 0 ? (
                <p className="text-xs text-slate-400">No linked parent</p>
              ) : (
                links.filter((l) => l.student_id === viewStudent.id).map((l) => (
                  <p key={l.id} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {l.parent_name} ({l.relationship}) • {l.parent_phone || l.parent_email}
                  </p>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add Student Modal */}
      <Modal open={studentModal} onClose={() => setStudentModal(false)} title="Register New Student" maxWidth="max-w-xl">
        <form onSubmit={handleAddStudent} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input required className="input-field" value={sForm.full_name} onChange={(e) => setSForm({ ...sForm, full_name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Roll Number</label>
              <input required className="input-field" placeholder="TQM2026-007" value={sForm.roll_number} onChange={(e) => setSForm({ ...sForm, roll_number: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input type="email" required className="input-field" value={sForm.email} onChange={(e) => setSForm({ ...sForm, email: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone (10 digits)</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                required
                placeholder="9876543210"
                className="input-field"
                value={sForm.phone}
                onChange={(e) => {
                  const cleaned = sanitizeTenDigits(e.target.value);
                  setSForm({ ...sForm, phone: cleaned });
                  if (formErrors.phone && isTenDigits(cleaned)) setFormErrors((p) => ({ ...p, phone: '' }));
                }}
              />
              {formErrors.phone && <p className="text-xs text-rose-600 mt-1">{formErrors.phone}</p>}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Department</label>
              <input required className="input-field" value={sForm.department} onChange={(e) => setSForm({ ...sForm, department: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Year</label>
              <input type="number" min="1" max="5" className="input-field" value={sForm.year_of_study} onChange={(e) => setSForm({ ...sForm, year_of_study: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Gender</label>
              <select className="input-field" value={sForm.gender} onChange={(e) => setSForm({ ...sForm, gender: e.target.value })}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Emergency Contact (10 digits)</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                required
                placeholder="9876543210"
                className="input-field"
                value={sForm.emergency_contact}
                onChange={(e) => {
                  const cleaned = sanitizeTenDigits(e.target.value);
                  setSForm({ ...sForm, emergency_contact: cleaned });
                  if (formErrors.emergency_contact && isTenDigits(cleaned)) setFormErrors((p) => ({ ...p, emergency_contact: '' }));
                }}
              />
              {formErrors.emergency_contact && <p className="text-xs text-rose-600 mt-1">{formErrors.emergency_contact}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Blood Group</label>
              <input className="input-field" value={sForm.blood_group} onChange={(e) => setSForm({ ...sForm, blood_group: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Home Address</label>
            <input className="input-field" value={sForm.home_address} onChange={(e) => setSForm({ ...sForm, home_address: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setStudentModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Register Student</button>
          </div>
        </form>
      </Modal>

      {/* Edit Student Modal */}
      <Modal open={!!editStudent} onClose={() => setEditStudent(null)} title={`Edit Student — ${editStudent?.roll_number}`} maxWidth="max-w-xl">
        <form onSubmit={handleEditStudent} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input required className="input-field" value={eForm.full_name} onChange={(e) => setEForm({ ...eForm, full_name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone (10 digits)</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                required
                className="input-field"
                value={eForm.phone}
                onChange={(e) => {
                  const cleaned = sanitizeTenDigits(e.target.value);
                  setEForm({ ...eForm, phone: cleaned });
                  if (editErrors.phone && isTenDigits(cleaned)) setEditErrors((p) => ({ ...p, phone: '' }));
                }}
              />
              {editErrors.phone && <p className="text-xs text-rose-600 mt-1">{editErrors.phone}</p>}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Department</label>
              <input required className="input-field" value={eForm.department} onChange={(e) => setEForm({ ...eForm, department: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Year</label>
              <input type="number" min="1" max="5" className="input-field" value={eForm.year_of_study} onChange={(e) => setEForm({ ...eForm, year_of_study: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Gender</label>
              <select className="input-field" value={eForm.gender} onChange={(e) => setEForm({ ...eForm, gender: e.target.value })}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Emergency Contact (10 digits)</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                required
                className="input-field"
                value={eForm.emergency_contact}
                onChange={(e) => {
                  const cleaned = sanitizeTenDigits(e.target.value);
                  setEForm({ ...eForm, emergency_contact: cleaned });
                  if (editErrors.emergency_contact && isTenDigits(cleaned)) setEditErrors((p) => ({ ...p, emergency_contact: '' }));
                }}
              />
              {editErrors.emergency_contact && <p className="text-xs text-rose-600 mt-1">{editErrors.emergency_contact}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Blood Group</label>
              <input className="input-field" value={eForm.blood_group} onChange={(e) => setEForm({ ...eForm, blood_group: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Home Address</label>
            <input className="input-field" value={eForm.home_address} onChange={(e) => setEForm({ ...eForm, home_address: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditStudent(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Changes</button>
          </div>
        </form>
      </Modal>

      {/* Link Parent Modal */}
      <Modal open={linkModal} onClose={() => setLinkModal(false)} title="Link Parent to Student">
        <form onSubmit={handleLinkParent} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Select Parent Account</label>
            <select
              required
              className="input-field"
              value={lForm.parent_user_id}
              onChange={(e) => {
                const selected = parents.find((p) => String(p.id) === e.target.value);
                setLForm({
                  ...lForm,
                  parent_user_id: e.target.value,
                  parent_phone: sanitizeTenDigits(selected?.phone)
                });
                setLinkError('');
              }}
            >
              <option value="">-- Choose Parent --</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name} ({p.email})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Parent Contact Number (10 digits)</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              required
              placeholder="9876543210"
              className="input-field"
              value={lForm.parent_phone}
              onChange={(e) => {
                const cleaned = sanitizeTenDigits(e.target.value);
                setLForm({ ...lForm, parent_phone: cleaned });
                if (linkError && isTenDigits(cleaned)) setLinkError('');
              }}
            />
            {linkError && <p className="text-xs text-rose-600 mt-1">{linkError}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Select Student</label>
            <select required className="input-field" value={lForm.student_id} onChange={(e) => setLForm({ ...lForm, student_id: e.target.value })}>
              <option value="">-- Choose Student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.roll_number})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Relationship</label>
            <select className="input-field" value={lForm.relationship} onChange={(e) => setLForm({ ...lForm, relationship: e.target.value })}>
              <option value="Father">Father</option>
              <option value="Mother">Mother</option>
              <option value="Guardian">Guardian</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLinkModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Link</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
