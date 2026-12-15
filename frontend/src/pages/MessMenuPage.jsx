import { useState, useEffect } from 'react';
import { UtensilsCrossed, Star, Edit3 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, EmptyState, Modal } from '../components/UI';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function MessMenuPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isStaff = ['admin', 'warden', 'mess_manager'].includes(user?.role);

  const [menus, setMenus] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [editModal, setEditModal] = useState(null);
  const [fbForm, setFbForm] = useState({ meal_type: 'Lunch', rating: 5, comments: '' });

  const loadData = async () => {
    setLoading(true);
    try {
      const [mRes, fRes] = await Promise.all([api.get('/mess/menu'), api.get('/mess/feedback')]);
      setMenus(mRes.data.data);
      setFeedbacks(fRes.data.data);
    } catch {
      showToast('Failed to load mess menu', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveMenu = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put('/mess/menu', editModal);
      showToast(res.data.message);
      setEditModal(null);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update menu', 'error');
    }
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/mess/feedback', fbForm);
      showToast(res.data.message);
      setFbForm({ meal_type: 'Lunch', rating: 5, comments: '' });
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit feedback', 'error');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <UtensilsCrossed className="w-5 h-5 text-navy-800 dark:text-blue-400" /> Weekly Mess Menu & Food Feedback
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isStaff ? 'Manage daily meal schedules and review student dining feedback' : 'View the weekly hostel menu and rate meal quality'}
        </p>
      </div>

      {/* Weekly Menu Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {DAYS.map((day) => {
          const dayMeals = menus.filter((m) => m.day_of_week === day);
          return (
            <div key={day} className="card p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-navy-800 dark:text-blue-300 border-b border-slate-100 dark:border-slate-800 pb-2">{day}</h3>
              {dayMeals.map((m) => (
                <div key={m.id} className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{m.meal_type}: </span>
                    <span className="text-slate-600 dark:text-slate-300">{m.menu_items}</span>
                  </div>
                  {isStaff && (
                    <button onClick={() => setEditModal({ ...m })} className="p-1 text-slate-400 hover:text-navy-800 dark:hover:text-blue-400 shrink-0">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Student Feedback Form */}
      {user?.role === 'student' && (
        <form onSubmit={handleSubmitFeedback} className="card p-5 space-y-3 max-w-xl">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Submit Food Feedback</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Meal</label>
              <select className="input-field" value={fbForm.meal_type} onChange={(e) => setFbForm({ ...fbForm, meal_type: e.target.value })}>
                <option value="Breakfast">Breakfast</option>
                <option value="Lunch">Lunch</option>
                <option value="Snacks">Snacks</option>
                <option value="Dinner">Dinner</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Rating (1–5)</label>
              <select className="input-field" value={fbForm.rating} onChange={(e) => setFbForm({ ...fbForm, rating: Number(e.target.value) })}>
                <option value={5}>5 - Excellent</option>
                <option value={4}>4 - Good</option>
                <option value={3}>3 - Average</option>
                <option value={2}>2 - Poor</option>
                <option value={1}>1 - Very Poor</option>
              </select>
            </div>
          </div>
          <input placeholder="Comments about taste, hygiene, or portion..." className="input-field" value={fbForm.comments} onChange={(e) => setFbForm({ ...fbForm, comments: e.target.value })} />
          <button type="submit" className="btn-primary">
            <Star className="w-4 h-4" /> Submit Feedback
          </button>
        </form>
      )}

      {/* Feedback List */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Recent Food Feedback</h3>
        {feedbacks.length === 0 ? <EmptyState title="No feedback yet" /> : (
          <div className="space-y-2.5">
            {feedbacks.map((f) => (
              <div key={f.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {f.meal_type} <span className="text-xs font-normal text-slate-500">• {f.student_name} ({f.roll_number}) • {f.meal_date}</span>
                  </p>
                  {f.comments && <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{f.comments}</p>}
                </div>
                <span className="inline-flex items-center gap-1 text-amber-500 font-bold text-sm shrink-0">
                  <Star className="w-4 h-4 fill-amber-500" /> {f.rating}/5
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!editModal} onClose={() => setEditModal(null)} title={`Edit Menu — ${editModal?.day_of_week} ${editModal?.meal_type}`}>
        <form onSubmit={handleSaveMenu} className="space-y-3">
          <textarea
            required
            rows="3"
            className="input-field"
            value={editModal?.menu_items || ''}
            onChange={(e) => setEditModal({ ...editModal, menu_items: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Menu</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
