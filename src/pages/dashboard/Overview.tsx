import { useState, useEffect } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  Clock,
  AlertCircle,
  Package,
  ArrowRight,
  Ghost,
  Crown,
  Utensils,
  Calendar,
  Sparkles,
  CheckCircle2,
  Send,
  RefreshCw,
  Phone,
  X,
  HeartHandshake,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { sendGuardianSponsorSms, formatGhanaWhatsAppPhone } from '../../lib/smsUtils';
import { Link } from '../../lib/navigation';

interface RecentOrder {
  id: string;
  bundle_id: string;
  bundle_name: string;
  bundle_duration_days: number;
  quantity: number;
  status: string;
  created_at: string;
  total_amount: number;
}

export default function Overview() {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalOrders: 0,
    activeSubscriptions: 0,
    pendingDeliveries: 0,
  });
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [activeSub, setActiveSub] = useState<any>(null);
  const [showGuardianModal, setShowGuardianModal] = useState(false);
  const [guardianPhone, setGuardianPhone] = useState('');
  const [sendingGuardianSms, setSendingGuardianSms] = useState(false);
  const [guardianFeedback, setGuardianFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (user) {
      loadDashboardData();
    }
  }, [user]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);

      const [ordersRes, subsRes, pendingRes, recentRes] = await Promise.all([
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('student_id', user?.id),
        supabase
          .from('subscriptions')
          .select('*, bundle:bundles(id, name, duration_days, price)')
          .eq('student_id', user?.id)
          .eq('status', 'active')
          .order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', user?.id)
          .in('status', ['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery']),
        supabase
          .from('orders')
          .select('id, bundle_id, quantity, status, created_at, total_amount, bundles(name, duration_days)')
          .eq('student_id', user?.id)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      const activeSubsList = subsRes.data || [];
      setActiveSub(activeSubsList.length > 0 ? activeSubsList[0] : null);

      setStats({
        totalOrders: ordersRes.count || 0,
        activeSubscriptions: activeSubsList.length,
        pendingDeliveries: pendingRes.count || 0,
      });

      const formattedOrders: RecentOrder[] = (recentRes.data || []).map((order: any) => ({
        id: order.id,
        bundle_id: order.bundle_id,
        bundle_name: order.bundles?.name || 'Food Bundle',
        bundle_duration_days: Number(order.bundles?.duration_days) || 30,
        quantity: Number(order.quantity) || 1,
        status: order.status,
        created_at: order.created_at,
        total_amount: Number(order.total_amount) || 0,
      }));

      setRecentOrders(formattedOrders);
    } catch (error) {
      console.error('Error loading overview data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      pending: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
      confirmed: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
      preparing: 'bg-orange-500/10 text-orange-400 border border-orange-500/20',
      ready: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
      out_for_delivery: 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
      delivered: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
      cancelled: 'bg-red-500/10 text-red-400 border border-red-500/20',
    };
    return colors[status] || 'bg-slate-500/10 text-slate-400 border border-slate-500/20';
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  // Compute Hostel Pantry Runway & Semester Food Economics
  const lastValidOrder = recentOrders.find((o) => o.status !== 'cancelled');
  const totalCoverageDays = lastValidOrder
    ? Math.max(14, lastValidOrder.bundle_duration_days * lastValidOrder.quantity)
    : 30;
  const daysElapsed = lastValidOrder
    ? Math.max(0, Math.floor((Date.now() - new Date(lastValidOrder.created_at).getTime()) / (1000 * 60 * 60 * 24)))
    : 30;
  const daysRemaining = lastValidOrder ? Math.max(0, totalCoverageDays - daysElapsed) : 0;
  const pantryPercent = lastValidOrder ? Math.min(100, Math.round((daysRemaining / totalCoverageDays) * 100)) : 0;

  const dailyCost =
    lastValidOrder && lastValidOrder.total_amount > 0
      ? lastValidOrder.total_amount / totalCoverageDays
      : 12.5;
  // Average student daily retail food spend on campus is ~GH₵ 35/day
  const estimatedDailySavings = Math.max(8, 35 - dailyCost);
  const estimatedMonthlySavings = Math.round(estimatedDailySavings * 30);

  const pantryState = !lastValidOrder
    ? {
        label: 'Pantry Not Stocked Yet',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
        barClass: 'from-amber-500 to-orange-500',
        message: 'Lock in your first semester food bundle so you never stress about market trips or mid-semester sapa.',
      }
    : daysRemaining >= 10
    ? {
        label: 'Hostel Kitchen Well Stocked',
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        barClass: 'from-emerald-500 to-teal-400',
        message: `Your ${lastValidOrder.bundle_name} pack has ~${daysRemaining} days of staples left. You're saving ~GH₵ ${estimatedMonthlySavings}/month vs buying daily food on campus.`,
      }
    : daysRemaining >= 4
    ? {
        label: 'Running Low — Plan Next Drop',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
        barClass: 'from-amber-500 to-yellow-400',
        message: `You have ~${daysRemaining} days of food left in your hostel. Schedule your next restock now (or send a 1-click Parent Payment link) before your pantry runs dry!`,
      }
    : {
        label: 'Pantry Empty — Time to Restock!',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
        barClass: 'from-rose-500 to-orange-500',
        message: `Your last ${lastValidOrder.bundle_name} cycle has finished. Reorder in 1 tap or ask a parent/sponsor to fund your next month's food box.`,
      };

  const handleAskParentFromDashboard = () => {
    setGuardianFeedback(null);
    setShowGuardianModal(true);
  };

  const statCards = [
    {
      label: 'Hostel Food Runway',
      value: `${daysRemaining} Days`,
      subtext: lastValidOrder ? `From ${lastValidOrder.bundle_name}` : 'Start your semester plan',
      icon: Utensils,
      bg: 'bg-emerald-500/10',
      color: 'text-emerald-400',
      shadow: 'shadow-emerald-500/20',
    },
    {
      label: 'Active Semester Plan',
      value: activeSub ? `${activeSub.deliveries_made || 1} / ${activeSub.duration_months || 3} Drops` : 'None Active',
      subtext: activeSub
        ? `Next drop: ${new Date(activeSub.next_delivery_date).toLocaleDateString()}`
        : 'Save 10% + Free Delivery with 3-Drop Plan',
      icon: TrendingUp,
      bg: 'bg-purple-500/10',
      color: 'text-purple-400',
      shadow: 'shadow-purple-500/20',
    },
    {
      label: 'Total Semester Orders',
      value: stats.totalOrders,
      subtext: `${stats.pendingDeliveries} active delivery in progress`,
      icon: ShoppingCart,
      bg: 'bg-blue-500/10',
      color: 'text-blue-400',
      shadow: 'shadow-blue-500/20',
    },
  ];

  const completedConfirmedCount = recentOrders.filter((o) => o.status !== 'pending' && o.status !== 'cancelled').length;
  const currentDropsDone = activeSub ? Number(activeSub.deliveries_made || 1) : Math.min(3, completedConfirmedCount);

  return (
    <div className="space-y-8 animate-fade-in-up">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-white tracking-tight">
            Welcome back, {profile?.full_name?.split(' ')[0] || user?.user_metadata?.full_name?.split(' ')[0] || 'Student'}! 👋
          </h1>
          <p className="text-slate-400 mt-2 text-lg">
            Your Semester Food & Hostel Pantry Operating System
          </p>
        </div>
        {(profile as any)?.referral_code && (
          <Link
            to="/referrals"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500/20 to-emerald-500/20 border border-amber-400/40 text-amber-300 hover:border-amber-400 transition self-start sm:self-auto"
          >
            <Crown size={18} className="text-amber-400" />
            <div className="text-left">
              <span className="block text-[10px] uppercase tracking-wider font-extrabold text-emerald-300">
                Active Referrer / Ambassador
              </span>
              <span className="text-xs font-bold text-white font-mono">
                Code: {(profile as any).referral_code} → View Perks
              </span>
            </div>
          </Link>
        )}
      </div>

      {/* Live Hostel Pantry & Semester Runway Command Center */}
      <div className="bg-gradient-to-br from-slate-900/95 via-emerald-950/35 to-blue-950/50 backdrop-blur-xl rounded-3xl border border-emerald-500/30 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${pantryState.badgeClass}`}>
                <Utensils size={13} />
                {pantryState.label}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-300 border border-blue-400/30">
                <Sparkles size={13} />
                Est. Savings: ~GH₵ {estimatedMonthlySavings}/month vs Daily Campus Buying
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              {lastValidOrder
                ? `${daysRemaining} Days of Hostel Food Supply Remaining`
                : 'Plan Your 14-Week Semester Food Supply'}
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">{pantryState.message}</p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
            {lastValidOrder?.bundle_id ? (
              <Link
                to={`/checkout?bundle=${lastValidOrder.bundle_id}&reorder=true`}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition"
              >
                <RefreshCw size={16} />
                1-Tap Restock ({lastValidOrder.bundle_name})
              </Link>
            ) : (
              <Link
                to="/bundles"
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition"
              >
                <ShoppingCart size={16} />
                Choose Semester Bundle
              </Link>
            )}

            <button
              type="button"
              onClick={handleAskParentFromDashboard}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm transition"
            >
              <Send size={15} className="text-amber-400" />
              Ask Parent / Sponsor to Fund
            </button>
          </div>
        </div>

        {/* Pantry Fuel Gauge Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-300">
              Hostel Pantry Fuel Gauge ({pantryPercent}% left)
            </span>
            <span className="text-emerald-300">
              Effective Daily Meal Cost: <strong>GH₵ {dailyCost.toFixed(2)} / day</strong>
            </span>
          </div>
          <div className="w-full bg-slate-800/90 h-3.5 rounded-full overflow-hidden border border-white/10">
            <div
              className={`bg-gradient-to-r ${pantryState.barClass} h-3.5 rounded-full transition-all duration-700`}
              style={{ width: `${Math.max(6, pantryPercent)}%` }}
            />
          </div>
        </div>

        {/* 3-Drop Semester Food Roadmap (Weeks 1-14) */}
        <div className="pt-4 border-t border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Calendar size={14} className="text-blue-400" />
              Your 3-Phase Academic Semester Food Roadmap
            </span>
            {!activeSub && (
              <Link
                to="/bundles"
                className="text-xs font-bold text-purple-300 hover:text-purple-200 underline"
              >
                Lock in all 3 Semester Drops upfront & save 10% + Free Delivery →
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                drop: 1,
                phase: 'Phase 1: Resumption (Weeks 1–4)',
                title: 'Full Hostel Kitchen Stock-Up',
                desc: 'Rice, Oil, Gari, Indomie, Milo, Sugar & Proteins for the first month.',
              },
              {
                drop: 2,
                phase: 'Phase 2: Mid-Semester (Weeks 5–9)',
                title: 'Anti-"Sapa" Mid-Sem Refill',
                desc: 'Scheduled mid-semester food drop so you never go broke or skip meals.',
              },
              {
                drop: 3,
                phase: 'Phase 3: Revision & Exams (Weeks 10–14)',
                title: 'Exam Brain-Fuel Drop',
                desc: 'Fast-cooking essentials delivered to your door during exam preparation.',
              },
            ].map((item) => {
              const isDone = currentDropsDone >= item.drop;
              const isNext = currentDropsDone + 1 === item.drop;
              return (
                <div
                  key={item.drop}
                  className={`p-4 rounded-2xl border transition ${
                    isDone
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : isNext
                      ? 'bg-blue-500/15 border-blue-400/50 ring-1 ring-blue-400/30'
                      : 'bg-slate-900/50 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                      {item.phase}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        isDone
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : isNext
                          ? 'bg-blue-500/25 text-blue-200'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isDone ? '✓ Stocked' : isNext ? 'Up Next' : 'Upcoming'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-white flex items-center gap-1.5">
                    {isDone && <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />}
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {statCards.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 p-6 hover:border-blue-500/50 hover:shadow-lg hover:shadow-blue-500/10 transition-all duration-300 transform hover:-translate-y-1"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-medium text-slate-400 mb-1 text-sm">{stat.label}</h3>
                  <p className="text-3xl font-display font-bold text-white">{stat.value}</p>
                  <p className="text-xs text-slate-400 mt-1.5">{stat.subtext}</p>
                </div>
                <div className={`${stat.bg} ${stat.color} p-4 rounded-2xl shadow-sm ${stat.shadow}`}>
                  <Icon size={24} strokeWidth={2.5} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-3 gap-8">
        {/* Recent Orders - Spans 2 columns on lg */}
        <div className="lg:col-span-2 bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 shadow-sm hover:border-blue-500/30 transition-all duration-300 overflow-hidden flex flex-col">
          <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between bg-slate-900/50">
            <h2 className="text-xl font-display font-bold text-white">Recent Semester Deliveries</h2>
            <Link to="/orders" className="text-sm font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 group">
              View all
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          <div className="flex-1 p-6">
            {recentOrders.length > 0 ? (
              <div className="space-y-4">
                {recentOrders.slice(0, 3).map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-white/5 bg-white/5 hover:bg-white/10 hover:border-white/10 transition-all duration-200 group"
                  >
                    <div className="flex items-center gap-4 mb-3 sm:mb-0">
                      <div className="bg-slate-800 p-3 rounded-xl shadow-sm border border-white/5 text-slate-400 group-hover:text-emerald-400 transition-colors">
                        <Package className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="font-bold text-white">
                          {order.bundle_name} <span className="text-xs font-normal text-slate-400">×{order.quantity}</span>
                        </p>
                        <p className="text-sm text-slate-400">
                          Ordered on {formatDate(order.created_at)} · ~{order.bundle_duration_days * order.quantity} days supply
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2">
                      <span className="font-bold text-white">
                        {order.total_amount === 0 ? 'Pre-Paid Drop' : `GH₵${order.total_amount.toFixed(2)}`}
                      </span>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold capitalize ${getStatusColor(order.status)}`}>
                        {order.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center border-2 border-dashed border-white/10 rounded-xl bg-white/5">
                <Ghost className="w-12 h-12 text-slate-500 mb-3" />
                <p className="text-white font-semibold mb-1">No semester food drops yet</p>
                <p className="text-slate-400 text-sm max-w-xs">
                  When you schedule your first hostel food bundle or 3-drop semester plan, your live pantry tracker activates here.
                </p>
                <Link
                  to="/bundles"
                  className="mt-4 px-4 py-2 bg-gradient-to-r from-blue-500 to-emerald-500 text-white font-semibold rounded-lg hover:shadow-lg hover:shadow-blue-500/50 transition-all"
                >
                  Browse Semester Bundles
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 shadow-sm hover:border-blue-500/30 transition-all duration-300 p-6 flex flex-col">
          <h2 className="text-xl font-display font-bold text-white mb-6">Semester Food Tools</h2>
          <div className="space-y-3 flex-1 flex flex-col justify-center">
            <Link
              to="/bundles"
              className="w-full bg-gradient-to-r from-blue-500 to-emerald-500 text-white px-4 py-3.5 rounded-xl font-semibold hover:shadow-lg hover:shadow-blue-500/50 transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-2"
            >
              <ShoppingCart className="w-5 h-5" />
              Browse Semester Bundles
            </Link>
            <Link
              to="/subscriptions"
              className="w-full bg-purple-600/20 border border-purple-500/30 text-purple-200 px-4 py-3.5 rounded-xl font-semibold hover:bg-purple-600/30 transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-2"
            >
              <Calendar className="w-5 h-5 text-purple-400" />
              Manage 3-Drop Semester Plan
            </Link>
            <button
              type="button"
              onClick={handleAskParentFromDashboard}
              className="w-full bg-amber-500/15 border border-amber-500/30 text-amber-200 px-4 py-3.5 rounded-xl font-semibold hover:bg-amber-500/25 transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-2"
            >
              <Send className="w-5 h-5 text-amber-400" />
              Send Parent Payment Link
            </button>
            <Link
              to="/orders"
              className="w-full bg-white/10 text-white px-4 py-3.5 rounded-xl font-semibold hover:bg-white/20 transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-2 border border-white/5"
            >
              <Package className="w-5 h-5" />
              Track Orders & PINs
            </Link>
            <Link
              to="/profile"
              className="w-full bg-transparent border border-white/20 text-gray-300 px-4 py-3.5 rounded-xl font-semibold hover:bg-white/5 hover:text-white transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-2"
            >
              <AlertCircle className="w-5 h-5" />
              Manage Profile
            </Link>
          </div>
        </div>
      </div>

      {/* Delivery Alert Glassmorphism */}
      {stats.pendingDeliveries > 0 && (
        <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl p-6 shadow-lg shadow-blue-600/20">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-48 h-48 rounded-full bg-white opacity-10 blur-2xl"></div>
          <div className="absolute bottom-0 right-32 -mb-16 w-32 h-32 rounded-full bg-indigo-400 opacity-20 blur-xl"></div>

          <div className="relative z-10 flex items-start sm:items-center gap-4">
            <div className="bg-white/20 p-3 rounded-xl backdrop-blur-md flex-shrink-0 border border-white/10">
              <Clock className="text-white w-8 h-8" />
            </div>
            <div>
              <h3 className="font-display font-bold text-white text-lg">
                You have {stats.pendingDeliveries} active delivery{stats.pendingDeliveries > 1 ? 's' : ''}!
              </h3>
              <p className="text-blue-100 mt-1">
                Keep an eye out for your SMS notification and 4-digit pickup PIN. Your food is being prepared and will be delivered according to your schedule.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Ask Parent / Guardian to Fund Direct SMS Modal */}
      {showGuardianModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5 animate-in fade-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <HeartHandshake className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-white">Send Payment Link to Parent / Guardian</h3>
                  <p className="text-xs text-slate-400">
                    Enter your parent or guardian&apos;s phone number to send a direct SMS payment link straight to their phone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuardianModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-amber-200 uppercase tracking-wider">
                Parent / Guardian Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={guardianPhone}
                  onChange={(e) => {
                    setGuardianPhone(e.target.value);
                    setGuardianFeedback(null);
                  }}
                  placeholder="e.g. 0244 123 456"
                  className="w-full pl-10 pr-4 py-3 bg-slate-950 border border-amber-500/40 rounded-xl text-sm font-bold text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500 outline-none"
                  autoFocus
                />
              </div>
            </div>

            {guardianFeedback && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-bold ${
                  guardianFeedback.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-500/15 border-red-500/40 text-red-300'
                }`}
              >
                {guardianFeedback.text}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={sendingGuardianSms}
                onClick={async () => {
                  if (!guardianPhone.trim() || guardianPhone.replace(/\D/g, '').length < 9) {
                    setGuardianFeedback({
                      type: 'error',
                      text: 'Please enter a valid 10-digit phone number for your parent or guardian.',
                    });
                    return;
                  }
                  setSendingGuardianSms(true);
                  setGuardianFeedback(null);
                  const res = await sendGuardianSponsorSms({
                    guardianPhone: guardianPhone.trim(),
                    orderId: lastValidOrder?.status === 'pending' ? lastValidOrder.id : undefined,
                    bundleId: lastValidOrder?.status !== 'pending' ? (lastValidOrder?.bundle_id ?? undefined) : undefined,
                  });
                  setSendingGuardianSms(false);
                  if (res.success) {
                    setGuardianFeedback({
                      type: 'success',
                      text: `Direct SMS sent to ${guardianPhone.trim()}! Your parent/guardian can open the link on their phone and pay via Mobile Money.`,
                    });
                  } else {
                    setGuardianFeedback({
                      type: 'error',
                      text: res.error || 'Could not send SMS. Please check the number.',
                    });
                  }
                }}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {sendingGuardianSms ? 'Sending Direct SMS...' : 'Send Payment Link Straight via SMS'}
              </button>

              <button
                type="button"
                onClick={() => {
                  const studentName = profile?.full_name || 'I';
                  const targetUrl =
                    lastValidOrder?.status === 'pending'
                      ? `${window.location.origin}/payment?order=${lastValidOrder.id}&sponsor=true`
                      : lastValidOrder?.bundle_id
                      ? `${window.location.origin}/guest-checkout?bundle=${lastValidOrder.bundle_id}`
                      : `${window.location.origin}/bundles`;
                  const msg = `Hi Mum/Dad, ${studentName} here! My hostel kitchen staples are running low for this phase of the semester. You can help me restock my monthly Food Bundle (Rice, Oil, Indomie, Gari, Milo, Sardines - delivered straight to my hostel room with a verified PIN) directly via Mobile Money here:\n\n${targetUrl}`;
                  const formattedWa = guardianPhone.trim()
                    ? formatGhanaWhatsAppPhone(guardianPhone.trim())
                    : '';
                  const waUrl = formattedWa
                    ? `https://api.whatsapp.com/send?phone=${formattedWa}&text=${encodeURIComponent(msg)}`
                    : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
                  window.open(waUrl, '_blank', 'noopener,noreferrer');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Send className="w-3.5 h-3.5" />
                Or Send to This Number on WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
