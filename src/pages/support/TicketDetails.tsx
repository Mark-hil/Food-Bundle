import { ArrowLeft, Clock, MessageCircle, AlertCircle, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

interface TicketDetail {
  id: string;
  student_id: string;
  subject: string;
  category: string;
  priority: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  created_at: string;
  updated_at: string;
}

interface TicketMessage {
  id: string;
  sender_id: string;
  is_staff: boolean;
  message: string;
  created_at: string;
}

export default function TicketDetails() {
  const { user, isAdmin, isSupport } = useAuth();
  const location = useLocation();
  const ticketId = location.pathname.replace(/^\/support\//, '').split('/')[0];

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadTicket = async () => {
    if (!ticketId) return;
    try {
      setLoading(true);
      setError('');
      const [ticketRes, msgsRes] = await Promise.all([
        supabase
          .from('support_tickets')
          .select('*')
          .eq('id', ticketId)
          .maybeSingle(),
        supabase
          .from('support_ticket_messages')
          .select('id, sender_id, is_staff, message, created_at')
          .eq('ticket_id', ticketId)
          .order('created_at', { ascending: true }),
      ]);

      if (ticketRes.error) throw ticketRes.error;
      if (!ticketRes.data) {
        setError('Support ticket not found or you do not have access to view it.');
        setTicket(null);
        return;
      }

      setTicket(ticketRes.data as TicketDetail);
      setMessages((msgsRes.data as TicketMessage[]) || []);
    } catch (err: any) {
      console.error('Error loading ticket details:', err);
      setError(err.message || 'Failed to load support ticket.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && ticketId) {
      loadTicket();
    }
  }, [user, ticketId]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ticket || !message.trim()) return;

    setSending(true);
    setError('');
    try {
      const staffSender = Boolean(isAdmin || isSupport);
      const { error: msgErr } = await supabase
        .from('support_ticket_messages')
        .insert({
          ticket_id: ticket.id,
          sender_id: user.id,
          is_staff: staffSender,
          message: message.trim(),
        });

      if (msgErr) throw msgErr;
      setMessage('');
      await loadTicket();
    } catch (err: any) {
      console.error('Error sending ticket reply:', err);
      setError(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-400"></div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="space-y-6">
        <Link to="/support" className="inline-flex items-center gap-2 text-emerald-400 hover:text-emerald-300 font-semibold text-sm">
          <ArrowLeft size={18} /> Back to Tickets
        </Link>
        <div className="bg-white/5 border border-red-500/30 rounded-2xl p-8 text-center text-red-200">
          <AlertCircle className="w-10 h-10 mx-auto mb-3 text-red-400" />
          <p>{error || 'Ticket not found.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Link to="/support" className="inline-flex items-center gap-2 text-emerald-400 hover:text-emerald-300 font-semibold text-sm">
        <ArrowLeft size={18} /> Back to Tickets
      </Link>

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-mono text-slate-400 mb-1">
              #TIC-{ticket.id.slice(0, 6).toUpperCase()} · {ticket.category.toUpperCase()}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">{ticket.subject}</h1>
          </div>
          <span
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize self-start ${
              ticket.status === 'resolved'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : ticket.status === 'in_progress'
                ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
            }`}
          >
            {ticket.status.replace('_', ' ')}
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 mb-6 pb-6 border-b border-white/10 text-sm">
          <div>
            <p className="text-slate-400 text-xs uppercase">Created</p>
            <p className="font-semibold text-white mt-0.5">{formatDateTime(ticket.created_at)}</p>
          </div>
          <div>
            <p className="text-slate-400 text-xs uppercase">Last Updated</p>
            <p className="font-semibold text-white mt-0.5">{formatDateTime(ticket.updated_at)}</p>
          </div>
          <div>
            <p className="text-slate-400 text-xs uppercase">Priority</p>
            <p className="font-semibold text-amber-300 capitalize mt-0.5">{ticket.priority}</p>
          </div>
        </div>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-2">Original Request</h2>
          <p className="text-slate-200 text-sm leading-relaxed whitespace-pre-wrap">{ticket.description}</p>
        </div>
      </div>

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-8">
        <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
          <MessageCircle size={22} className="text-emerald-400" /> Conversation
        </h2>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs">
            {error}
          </div>
        )}

        {messages.length === 0 ? (
          <p className="text-slate-400 text-sm mb-6">
            No replies yet. Add extra context below if needed while our team reviews your request.
          </p>
        ) : (
          <div className="space-y-4 mb-6">
            {messages.map((msg) => {
              const isMine = msg.sender_id === user?.id;
              return (
                <div
                  key={msg.id}
                  className={`p-4 rounded-xl border ${
                    isMine
                      ? 'bg-blue-500/10 border-blue-500/25'
                      : 'bg-emerald-500/10 border-emerald-500/25'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-white text-xs">
                      {msg.is_staff ? 'Food Bundle Support' : isMine ? 'You' : 'Student'}
                    </span>
                    <span className="text-slate-400 text-xs flex items-center gap-1">
                      <Clock size={12} /> {formatDateTime(msg.created_at)}
                    </span>
                  </div>
                  <p className="text-slate-200 text-sm whitespace-pre-wrap">{msg.message}</p>
                </div>
              );
            })}
          </div>
        )}

        {ticket.status !== 'resolved' && (
          <form onSubmit={handleSendMessage} className="space-y-3">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a reply..."
              rows={3}
              required
              maxLength={3000}
              className="w-full bg-slate-800/80 border border-white/15 text-white rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-slate-500 text-sm"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-500 to-emerald-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm disabled:opacity-50"
            >
              <Send size={16} /> {sending ? 'Sending...' : 'Send Reply'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
