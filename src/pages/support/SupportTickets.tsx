import { useEffect, useState } from 'react';
import { Plus, Clock, CheckCircle, AlertCircle, MessageSquare } from 'lucide-react';
import { Link } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

interface SupportTicket {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: 'open' | 'in_progress' | 'resolved';
  created_at: string;
  updated_at: string;
}

export default function SupportTickets() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    const loadTickets = async () => {
      try {
        setLoading(true);
        const { data, error: fetchErr } = await supabase
          .from('support_tickets')
          .select('id, subject, category, priority, status, created_at, updated_at')
          .order('updated_at', { ascending: false });

        if (fetchErr) throw fetchErr;
        setTickets((data as SupportTicket[]) || []);
      } catch (err: any) {
        console.error('Error loading support tickets:', err);
        setError(err.message || 'Failed to load support tickets.');
      } finally {
        setLoading(false);
      }
    };
    loadTickets();
  }, [user]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <AlertCircle className="text-amber-400" size={20} />;
      case 'in_progress':
        return <Clock className="text-blue-400" size={20} />;
      case 'resolved':
        return <CheckCircle className="text-emerald-400" size={20} />;
      default:
        return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'bg-amber-500/15 text-amber-300 border border-amber-500/30';
      case 'in_progress':
        return 'bg-blue-500/15 text-blue-300 border border-blue-500/30';
      case 'resolved':
        return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
      default:
        return 'bg-white/10 text-slate-300 border border-white/10';
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white">Support Tickets</h1>
          <p className="text-slate-400 mt-2">View and track your support requests with our team</p>
        </div>
        <Link
          to="/support/new"
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-500 to-emerald-500 text-white px-5 py-3 rounded-xl font-bold hover:shadow-lg hover:shadow-emerald-500/20 transition text-sm"
        >
          <Plus size={18} /> New Ticket
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center items-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-400"></div>
        </div>
      ) : tickets.length === 0 ? (
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-12 text-center space-y-4">
          <MessageSquare className="w-12 h-12 text-slate-500 mx-auto" />
          <div>
            <h3 className="text-lg font-bold text-white">No Support Tickets Yet</h3>
            <p className="text-slate-400 text-sm mt-1">
              Have an issue with an order, delivery, or Mobile Money payment? Open a ticket and our support desk will assist you.
            </p>
          </div>
          <Link
            to="/support/new"
            className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-500 to-emerald-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm"
          >
            <Plus size={16} /> Create Your First Ticket
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {tickets.map((ticket) => (
            <Link
              key={ticket.id}
              to={`/support/${ticket.id}`}
              className="block bg-white/5 backdrop-blur-xl border border-white/10 hover:border-emerald-500/40 rounded-2xl p-6 transition"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="mt-0.5">{getStatusIcon(ticket.status)}</div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-mono text-slate-400">
                        #TIC-{ticket.id.slice(0, 6).toUpperCase()}
                      </span>
                      <span className="text-xs uppercase font-bold text-blue-300 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded-md">
                        {ticket.category}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{ticket.subject}</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Opened {formatDate(ticket.created_at)} · Updated {formatDate(ticket.updated_at)}
                    </p>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold self-start sm:self-center capitalize ${getStatusColor(ticket.status)}`}>
                  {ticket.status.replace('_', ' ')}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
