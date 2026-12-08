import { ArrowLeft, Send, AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

export default function CreateTicket() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    subject: '',
    category: 'order',
    priority: 'medium',
    description: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdTicketId, setCreatedTicketId] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Please sign in to submit a support ticket.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const { data, error: insertErr } = await supabase
        .from('support_tickets')
        .insert({
          student_id: user.id,
          subject: formData.subject.trim(),
          category: formData.category,
          priority: formData.priority,
          description: formData.description.trim(),
          status: 'open',
        })
        .select('id')
        .single();

      if (insertErr) throw insertErr;
      setCreatedTicketId(data.id);
    } catch (err: any) {
      console.error('Error creating support ticket:', err);
      setError(err.message || 'Failed to submit support ticket. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <Link to="/support" className="inline-flex items-center gap-2 text-emerald-400 hover:text-emerald-300 font-semibold text-sm">
        <ArrowLeft size={18} /> Back to Support Tickets
      </Link>

      <div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white">Create Support Ticket</h1>
        <p className="text-slate-400 mt-2">Describe your issue and our campus support team will reply shortly</p>
      </div>

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-8 max-w-2xl">
        {createdTicketId ? (
          <div className="text-center py-10 space-y-4">
            <div className="w-16 h-16 bg-emerald-500/20 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto">
              <Send className="text-emerald-400" size={28} />
            </div>
            <h2 className="text-2xl font-bold text-white">Ticket Created Successfully</h2>
            <p className="text-slate-300 text-sm">
              Reference <span className="font-mono text-emerald-300">#TIC-{createdTicketId.slice(0, 6).toUpperCase()}</span> has been logged with our team.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(`/support/${createdTicketId}`)}
                className="bg-gradient-to-r from-blue-500 to-emerald-500 text-white px-6 py-3 rounded-xl font-bold text-sm"
              >
                Open Ticket Thread
              </button>
              <Link
                to="/support"
                className="bg-white/10 hover:bg-white/15 text-white px-6 py-3 rounded-xl font-semibold text-sm border border-white/10"
              >
                All Tickets
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-sm flex items-center gap-2">
                <AlertCircle size={16} className="flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-slate-300 text-xs font-bold uppercase tracking-wider mb-2">Subject</label>
              <input
                type="text"
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                required
                minLength={3}
                maxLength={200}
                className="w-full bg-slate-800/80 border border-white/15 text-white rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-slate-500 text-sm"
                placeholder="Brief summary of your issue (e.g. Delivery ETA for Order #A1B2C3)"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <label className="block text-slate-300 text-xs font-bold uppercase tracking-wider mb-2">Category</label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  required
                  className="w-full bg-slate-800/80 border border-white/15 text-white rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                >
                  <option value="order">Order Issue</option>
                  <option value="delivery">Delivery Issue</option>
                  <option value="payment">Payment Issue</option>
                  <option value="account">Account Issue</option>
                  <option value="quality">Quality Issue</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 text-xs font-bold uppercase tracking-wider mb-2">Priority</label>
                <select
                  name="priority"
                  value={formData.priority}
                  onChange={handleChange}
                  className="w-full bg-slate-800/80 border border-white/15 text-white rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 text-xs font-bold uppercase tracking-wider mb-2">Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                required
                minLength={5}
                maxLength={5000}
                rows={5}
                className="w-full bg-slate-800/80 border border-white/15 text-white rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-slate-500 text-sm"
                placeholder="Include your 8-character Order ID, hostel location, or payment reference..."
              />
            </div>

            <div className="flex gap-4">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 bg-gradient-to-r from-blue-500 to-emerald-500 text-white font-bold py-3 rounded-xl hover:shadow-lg transition flex items-center justify-center gap-2 text-sm disabled:opacity-50"
              >
                <Send size={18} /> {submitting ? 'Submitting...' : 'Submit Ticket'}
              </button>
              <Link
                to="/support"
                className="px-6 bg-white/10 hover:bg-white/15 text-white font-semibold py-3 rounded-xl transition text-center text-sm border border-white/10"
              >
                Cancel
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
