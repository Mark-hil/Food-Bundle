import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from '../../lib/navigation';
import {
  RefreshCw,
  Pause,
  Play,
  XCircle,
  Plus,
  Calendar,
  MapPin,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Truck,
  Sparkles,
} from 'lucide-react';

interface Bundle {
  id: string;
  name: string;
}

interface Subscription {
  id: string;
  student_id: string;
  bundle_id: string;
  frequency: 'weekly' | 'biweekly' | 'monthly';
  quantity: number;
  status: 'active' | 'paused' | 'cancelled';
  next_delivery_date: string;
  delivery_address: string;
  discount_percentage: number;
  duration_months: number;
  deliveries_made: number;
  created_at: string;
  bundle: Bundle;
}

interface SubscriptionWithBundle extends Subscription {
  bundle: Bundle;
}

export default function Subscriptions() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [subscriptions, setSubscriptions] = useState<SubscriptionWithBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;
  const [updating, setUpdating] = useState<{ [key: string]: boolean }>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAddress, setEditAddress] = useState<string>('');
  const [scheduleDates, setScheduleDates] = useState<{ [key: string]: string }>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const minNextDate = useMemo(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  }, []);

  useEffect(() => {
    if (user?.id) {
      loadSubscriptions();
    }
  }, [user?.id]);

  const loadSubscriptions = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*, bundle:bundles(*)')
        .eq('student_id', user!.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const list = (data || []) as SubscriptionWithBundle[];
      setSubscriptions(list);

      const dateMap: { [key: string]: string } = {};
      for (const s of list) {
        if (s.next_delivery_date) {
          dateMap[s.id] = s.next_delivery_date.slice(0, 10);
        }
      }
      setScheduleDates(dateMap);
    } catch (error) {
      console.error('Error loading subscriptions:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateSubscriptionStatus = async (
    subscriptionId: string,
    newStatus: 'active' | 'paused' | 'cancelled'
  ) => {
    try {
      setUpdating((prev) => ({ ...prev, [subscriptionId]: true }));
      const { error } = await supabase
        .from('subscriptions')
        .update({ status: newStatus })
        .eq('id', subscriptionId);

      if (error) throw error;
      loadSubscriptions();
    } catch (error) {
      console.error('Error updating subscription:', error);
      alert('Failed to update subscription');
    } finally {
      setUpdating((prev) => ({ ...prev, [subscriptionId]: false }));
    }
  };

  const updateSubscriptionDetails = async (subscriptionId: string) => {
    try {
      setUpdating((prev) => ({ ...prev, [subscriptionId]: true }));
      const { error } = await supabase
        .from('subscriptions')
        .update({
          delivery_address: editAddress,
        })
        .eq('id', subscriptionId);

      if (error) throw error;
      setEditingId(null);
      loadSubscriptions();
    } catch (error) {
      console.error('Error updating subscription:', error);
      alert('Failed to update subscription');
    } finally {
      setUpdating((prev) => ({ ...prev, [subscriptionId]: false }));
    }
  };

  const handleScheduleNextDrop = async (sub: SubscriptionWithBundle) => {
    const chosenDate = scheduleDates[sub.id] || minNextDate;
    setUpdating((prev) => ({ ...prev, [sub.id]: true }));
    setFeedback(null);
    try {
      const { data, error } = await supabase.rpc('request_next_subscription_drop', {
        p_subscription_id: sub.id,
        p_preferred_date: chosenDate,
      });

      if (error) throw error;

      setFeedback({
        type: 'success',
        text: `Delivery ${data?.next_drop_number || (sub.deliveries_made || 1) + 1} of ${sub.duration_months || 3} scheduled for ${new Date(chosenDate).toLocaleDateString()}! Our kitchen will dispatch your pre-paid drop on schedule.`,
      });
      await loadSubscriptions();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to schedule next semester drop',
      });
    } finally {
      setUpdating((prev) => ({ ...prev, [sub.id]: false }));
    }
  };

  const startEdit = (subscription: SubscriptionWithBundle) => {
    setEditingId(subscription.id);
    setEditAddress(subscription.delivery_address);
  };

  const frequencyLabel = (frequency: string) => {
    switch (frequency) {
      case 'weekly':
        return 'Weekly';
      case 'biweekly':
        return 'Biweekly';
      case 'monthly':
        return 'Monthly (3-Drop Semester Plan)';
      default:
        return frequency;
    }
  };

  const getStatusColor = (status: string, isCompleted?: boolean) => {
    if (isCompleted) {
      return 'bg-purple-500/10 text-purple-400 border border-purple-500/20';
    }
    switch (status) {
      case 'active':
        return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
      case 'paused':
        return 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20';
      case 'cancelled':
        return 'bg-red-500/10 text-red-400 border border-red-500/20';
      default:
        return 'bg-slate-500/10 text-slate-400 border border-slate-500/20';
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
      </div>
    );
  }

  const totalPages = Math.ceil(subscriptions.length / itemsPerPage);
  const paginatedSubscriptions = subscriptions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white mb-1">My Semester Food Plans</h1>
          <p className="text-gray-400">
            Track your 3 pre-paid semester food drops (Resumption → Mid-Semester → Exam Week) and schedule your next delivery date
          </p>
        </div>
        <button
          onClick={() => navigate('/bundles')}
          className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-500 to-emerald-500 hover:shadow-lg hover:shadow-blue-500/50 text-white rounded-xl font-semibold transition transform hover:scale-105 self-start sm:self-auto"
        >
          <Plus size={18} />
          New Semester Plan
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : 'bg-red-500/15 border-red-500/40 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subscriptions.length === 0 ? (
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-sm p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center mx-auto text-purple-400">
            <Sparkles size={30} />
          </div>
          <div>
            <h3 className="text-xl font-bold text-white mb-1">No Active Semester Plan Yet</h3>
            <p className="text-gray-400 text-sm max-w-md mx-auto">
              Lock in 3 monthly hostel food deliveries for the entire semester and save <strong>10% on food</strong> + <strong>100% Free Delivery</strong> on every drop.
            </p>
          </div>
          <button
            onClick={() => navigate('/bundles')}
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-500 to-emerald-500 text-white hover:shadow-lg hover:shadow-blue-500/50 rounded-xl font-bold transition transform hover:scale-105 text-sm"
          >
            <Plus size={18} />
            Explore Semester Food Plans
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {paginatedSubscriptions.map((subscription) => {
            const totalDrops = Number(subscription.duration_months || 3);
            const completedDrops = Math.max(1, Number(subscription.deliveries_made || 1));
            const isCompleted = Number(subscription.deliveries_made || 0) >= totalDrops;

            return (
              <div
                key={subscription.id}
                className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl hover:border-blue-500/50 hover:shadow-lg hover:shadow-blue-500/10 transition-all p-6 space-y-6"
              >
                {editingId === subscription.id ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        Hostel Delivery Address
                      </label>
                      <textarea
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        rows={3}
                        className="w-full px-4 py-2 bg-slate-800/50 border border-white/10 text-white rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => updateSubscriptionDetails(subscription.id)}
                        disabled={updating[subscription.id]}
                        className="px-4 py-2 bg-gradient-to-r from-blue-500 to-emerald-500 text-white rounded-lg font-medium hover:shadow-lg disabled:opacity-50 transition"
                      >
                        {updating[subscription.id] ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-4 py-2 bg-white/10 text-white rounded-lg font-medium hover:bg-white/20 transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-3 mb-4">
                          <h3 className="text-xl font-bold text-white">
                            {subscription.bundle?.name || 'Semester Food Bundle'}
                          </h3>
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(
                              subscription.status,
                              isCompleted
                            )}`}
                          >
                            {isCompleted ? 'ALL 3 DROPS COMPLETED' : subscription.status.toUpperCase()}
                          </span>
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                            Pre-Paid Semester Plan ({completedDrops} of {totalDrops} Dispatched)
                          </span>
                        </div>

                        {/* Visual 3-Drop Semester Timeline */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
                          {[1, 2, 3].map((dropNum) => {
                            const dropDone = completedDrops >= dropNum;
                            const isNextDrop = !isCompleted && completedDrops + 1 === dropNum;
                            const dropLabel =
                              dropNum === 1
                                ? 'Drop 1: Resumption Stock'
                                : dropNum === 2
                                ? 'Drop 2: Mid-Semester Refill'
                                : 'Drop 3: Exam Week Fuel';
                            return (
                              <div
                                key={dropNum}
                                className={`p-3.5 rounded-xl border ${
                                  dropDone
                                    ? 'bg-emerald-500/10 border-emerald-500/35'
                                    : isNextDrop
                                    ? 'bg-blue-500/15 border-blue-400/50'
                                    : 'bg-slate-900/50 border-white/10'
                                }`}
                              >
                                <div className="flex items-center justify-between text-xs font-bold mb-1">
                                  <span className="text-white">{dropLabel}</span>
                                  {dropDone ? (
                                    <span className="inline-flex items-center gap-1 text-emerald-400">
                                      <CheckCircle2 size={14} /> Dispatched
                                    </span>
                                  ) : isNextDrop ? (
                                    <span className="inline-flex items-center gap-1 text-blue-300">
                                      <Clock size={13} /> Scheduled Next
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">Pre-Paid</span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  {dropDone
                                    ? `Order #${dropNum} created & pre-paid`
                                    : isNextDrop
                                    ? `Target date: ${new Date(subscription.next_delivery_date).toLocaleDateString()}`
                                    : 'Dispatches 30 days after Drop 2'}
                                </p>
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm bg-slate-900/40 p-4 rounded-xl border border-white/5">
                          <div>
                            <p className="text-gray-400 text-xs font-medium mb-1">PLAN TYPE</p>
                            <p className="text-white font-semibold">{frequencyLabel(subscription.frequency)}</p>
                          </div>
                          <div>
                            <p className="text-gray-400 text-xs font-medium mb-1">QUANTITY PER DROP</p>
                            <p className="text-white font-semibold">{subscription.quantity} bundle(s)</p>
                          </div>
                          <div className="flex items-start gap-2">
                            <MapPin size={16} className="text-emerald-400 mt-1 shrink-0" />
                            <div>
                              <p className="text-gray-400 text-xs font-medium mb-1">HOSTEL DELIVERY ADDRESS</p>
                              <p className="text-white text-sm">{subscription.delivery_address}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Schedule / Request Next Drop Early Controls */}
                    {!isCompleted && subscription.status === 'active' && (
                      <div className="bg-blue-950/40 border border-blue-500/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-bold text-white flex items-center gap-2">
                            <Truck size={16} className="text-blue-400" />
                            Running low early? Set your preferred date for Delivery {completedDrops + 1} of {totalDrops}
                          </h4>
                          <p className="text-xs text-slate-300">
                            Your next pre-paid drop is currently scheduled for{' '}
                            <strong className="text-emerald-300">
                              {new Date(subscription.next_delivery_date).toLocaleDateString()}
                            </strong>
                            . You can move it earlier or later anytime.
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="relative">
                            <Calendar size={14} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="date"
                              min={minNextDate}
                              value={scheduleDates[subscription.id] || minNextDate}
                              onChange={(e) =>
                                setScheduleDates((prev) => ({
                                  ...prev,
                                  [subscription.id]: e.target.value,
                                }))
                              }
                              className="pl-9 pr-3 py-2 bg-slate-900 border border-white/15 rounded-xl text-xs font-bold text-white outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleScheduleNextDrop(subscription)}
                            disabled={updating[subscription.id]}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold rounded-xl transition disabled:opacity-50 whitespace-nowrap"
                          >
                            {updating[subscription.id] ? 'Updating...' : 'Update Next Drop Date'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 flex-wrap pt-2 border-t border-white/10">
                      {!isCompleted && (
                        <>
                          {subscription.status === 'active' ? (
                            <button
                              onClick={() => updateSubscriptionStatus(subscription.id, 'paused')}
                              disabled={updating[subscription.id]}
                              className="flex items-center gap-2 px-4 py-2 bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 rounded-lg font-medium hover:bg-yellow-500/20 disabled:opacity-50 transition text-xs"
                            >
                              <Pause size={15} />
                              Pause Plan
                            </button>
                          ) : subscription.status === 'paused' ? (
                            <button
                              onClick={() => updateSubscriptionStatus(subscription.id, 'active')}
                              disabled={updating[subscription.id]}
                              className="flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg font-medium hover:bg-emerald-500/20 disabled:opacity-50 transition text-xs"
                            >
                              <Play size={15} />
                              Resume Plan
                            </button>
                          ) : null}
                        </>
                      )}

                      {subscription.status !== 'cancelled' && !isCompleted && (
                        <>
                          <button
                            onClick={() => startEdit(subscription)}
                            disabled={updating[subscription.id]}
                            className="flex items-center gap-2 px-4 py-2 bg-white/5 text-white border border-white/10 rounded-lg font-medium hover:bg-white/10 disabled:opacity-50 transition text-xs"
                          >
                            <RefreshCw size={15} />
                            Edit Hostel Room / Quantity
                          </button>
                          <button
                            onClick={() => updateSubscriptionStatus(subscription.id, 'cancelled')}
                            disabled={updating[subscription.id]}
                            className="flex items-center gap-2 px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg font-medium hover:bg-red-500/20 disabled:opacity-50 transition text-xs"
                          >
                            <XCircle size={15} />
                            Cancel Plan
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {/* Pagination UI */}
          {totalPages > 1 && (
            <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-4 mt-6 flex items-center justify-between">
              <span className="text-sm text-gray-400">
                Showing <span className="font-semibold text-white">{(currentPage - 1) * itemsPerPage + 1}</span> to{' '}
                <span className="font-semibold text-white">
                  {Math.min(currentPage * itemsPerPage, subscriptions.length)}
                </span>{' '}
                of <span className="font-semibold text-white">{subscriptions.length}</span> subscriptions
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                  disabled={currentPage === 1}
                  className="p-2 border border-white/10 rounded-lg hover:bg-white/10 text-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="p-2 border border-white/10 rounded-lg hover:bg-white/10 text-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
