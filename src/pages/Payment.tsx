import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from '../lib/navigation';
import { CreditCard, CheckCircle, AlertCircle, Smartphone, HeartHandshake, MapPin, PackageCheck, Search } from 'lucide-react';

export default function Payment() {
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [pendingRef, setPendingRef] = useState<string>('');
  const [isSponsorView, setIsSponsorView] = useState(false);
  const [orderCodeInput, setOrderCodeInput] = useState('');
  const [lookupError, setLookupError] = useState('');
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const orderId = urlParams.get('order') || urlParams.get('code');
    const sponsorFlag = urlParams.get('sponsor') === 'true';
    setIsSponsorView(sponsorFlag || !user);

    if (orderId) {
      const savedRef = sessionStorage.getItem(`paystack_ref_${orderId}`) || '';
      if (savedRef) setPendingRef(savedRef);
      loadOrder(orderId);
    } else {
      // Allow parent/sponsor to enter the 8-character Order Code from their SMS
      setLoading(false);
    }
  }, [user]);

  // Realtime listener: if webhook confirms order while user is waiting, redirect immediately
  useEffect(() => {
    if (!order?.id) return;
    const channel = supabase
      .channel(`order-pay-${order.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${order.id}` },
        (payload: any) => {
          if (payload.new && payload.new.status !== 'pending') {
            const ref = sessionStorage.getItem(`paystack_ref_${order.id}`) || '';
            navigate(`/payment/success?order=${order.id}${ref ? `&reference=${encodeURIComponent(ref)}` : ''}`);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [order?.id]);

  const loadOrder = async (orderIdOrCode: string) => {
    setLoading(true);
    setLookupError('');
    try {
      const clean = orderIdOrCode.trim().replace(/^#/, '');

      // 1. Try full UUID or short 8-char Order Code lookup via RPC
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean);
      const { data: sponsorData, error: rpcError } = isUuid
        ? await supabase.rpc('get_order_for_sponsor_payment', { p_order_id: clean })
        : await supabase.rpc('find_order_by_sponsor_code', { p_code: clean });

      if (!rpcError && sponsorData) {
        if (sponsorData.status !== 'pending') {
          navigate(`/payment/success?order=${sponsorData.id}`);
          return;
        }
        setOrder(sponsorData);
        return;
      }

      // 2. Fallback direct query if logged in as the student owner
      if (user && isUuid) {
        const { data, error } = await supabase
          .from('orders')
          .select('*, bundle:bundles(*)')
          .eq('id', clean)
          .eq('student_id', user.id)
          .maybeSingle();

        if (error) throw error;
        if (data) {
          if (data.status !== 'pending') {
            navigate(`/payment/success?order=${data.id}`);
            return;
          }
          setOrder(data);
          return;
        }
      }

      setLookupError('No pending order found with that Order Code. Please check the 8-character code from your SMS.');
    } catch (error) {
      console.error('Error loading order:', error);
      setLookupError('Could not find order. Please verify the Order Code.');
    } finally {
      setLoading(false);
    }
  };

  const handleCodeLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderCodeInput.trim() || orderCodeInput.trim().replace(/^#/, '').length < 6) {
      setLookupError('Please enter the 8-character Order Code from your SMS (e.g. A1B2C3D4).');
      return;
    }
    await loadOrder(orderCodeInput.trim());
  };

  const initiatePayment = async () => {
    if (!order) return;

    setProcessing(true);
    setPaymentStatus('idle');

    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paystack-payment`;
      const payerEmail =
        profile?.email || order.student_email || 'sponsor@food-bundle.com';

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: payerEmail,
          amount: order.total_amount,
          orderId: order.id,
        }),
      });

      const data = await response.json();

      if (data.reference) {
        sessionStorage.setItem(`paystack_ref_${order.id}`, data.reference);
        setPendingRef(data.reference);
      }

      sessionStorage.setItem(
        `cached_order_${order.id}`,
        JSON.stringify({ order, isGuest: false })
      );

      if (data.authorization_url) {
        window.location.href = data.authorization_url;
      } else {
        throw new Error('Failed to initialize payment');
      }
    } catch (error) {
      console.error('Payment error:', error);
      setPaymentStatus('error');
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  // If no order loaded yet, show the Parent / Sponsor Order Code Lookup screen
  if (!order) {
    return (
      <div className="min-h-[75vh] bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 py-14 px-4">
        <div className="max-w-md mx-auto bg-slate-900/90 backdrop-blur-xl border border-amber-500/30 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
              <HeartHandshake className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-extrabold text-white">Parent / Guardian Order Payment</h1>
            <p className="text-xs text-slate-300">
              Enter the <strong>8-character Order Code</strong> from your FoodBundle SMS to view your ward&apos;s campus food package and pay via Mobile Money.
            </p>
          </div>

          <form onSubmit={handleCodeLookupSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-amber-200 uppercase tracking-wider mb-1.5">
                Order Code (from SMS)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderCodeInput}
                  onChange={(e) => {
                    setOrderCodeInput(e.target.value.toUpperCase());
                    setLookupError('');
                  }}
                  placeholder="e.g. A1B2C3D4"
                  className="w-full pl-10 pr-4 py-3 bg-slate-950 border border-white/15 rounded-xl text-base font-mono font-extrabold text-white uppercase tracking-widest placeholder-slate-600 focus:ring-2 focus:ring-amber-500 outline-none"
                  autoFocus
                />
              </div>
            </div>

            {lookupError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold">
                {lookupError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-extrabold text-sm transition shadow-lg shadow-amber-500/20"
            >
              Find Student Order & Pay
            </button>
          </form>
        </div>
      </div>
    );
  }

  const bundleItems: string[] =
    Array.isArray(order.custom_items) && order.custom_items.length > 0
      ? order.custom_items
      : Array.isArray(order.bundle?.items)
      ? order.bundle.items
      : [];

  return (
    <div className="max-w-2xl mx-auto pb-12 px-4 pt-6">
      <div className="mb-8 text-center">
        {(isSponsorView || order.student_name) && (
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-extrabold mb-3">
            <HeartHandshake className="w-4 h-4 text-amber-400" />
            <span>
              {isSponsorView
                ? `Parent / Sponsor Payment for ${order.student_name || 'Student'}`
                : `Verified Student Hostel Order • ${order.student_name}`}
            </span>
          </div>
        )}
        <h1 className="text-3xl font-bold text-white mb-2">
          {isSponsorView
            ? `Fund ${order.student_name || 'Student'}'s Campus Food Bundle`
            : 'Complete Your Order Payment'}
        </h1>
        <p className="text-gray-400 text-sm">
          Direct hostel doorstep delivery with verified 4-digit pickup PIN security
        </p>
      </div>

      {paymentStatus === 'success' && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-6 mb-6 flex items-center space-x-4 shadow-lg shadow-emerald-500/5">
          <CheckCircle className="w-12 h-12 text-emerald-400" />
          <div className="text-left">
            <h3 className="font-bold text-emerald-400 text-lg">Payment Successful!</h3>
            <p className="text-emerald-500/80">The order has been confirmed. Redirecting...</p>
          </div>
        </div>
      )}

      {paymentStatus === 'error' && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-6 mb-6 flex items-center space-x-4 shadow-lg shadow-red-500/5">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <div className="text-left">
            <h3 className="font-bold text-red-400 text-lg">Payment Failed</h3>
            <p className="text-red-500/80">Please try again or contact support.</p>
          </div>
        </div>
      )}

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl shadow-sm p-6 md:p-8 mb-6">
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
          <h2 className="text-xl font-bold text-white">Food Bundle Summary</h2>
          <span className="font-mono text-xs font-bold bg-slate-800 text-emerald-400 px-2.5 py-1 rounded-lg border border-white/10">
            Code: #{String(order.id).slice(0, 8).toUpperCase()}
          </span>
        </div>

        <div className="space-y-4 pb-6 border-b border-white/10 text-sm md:text-base">
          {order.student_name && (
            <div className="flex justify-between">
              <span className="text-gray-400">Student Recipient</span>
              <span className="font-semibold text-white">{order.student_name}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-gray-400">Bundle Package</span>
            <span className="font-semibold text-white">{order.bundle?.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Quantity</span>
            <span className="font-semibold text-white">×{order.quantity}</span>
          </div>
          <div className="flex justify-between items-start gap-4">
            <span className="text-gray-400 flex items-center gap-1 shrink-0">
              <MapPin className="w-4 h-4 text-emerald-400" />
              Hostel Delivery Address
            </span>
            <span className="font-semibold text-white text-right max-w-xs">
              {order.delivery_address}
            </span>
          </div>

          {bundleItems.length > 0 && (
            <div className="pt-3 border-t border-white/10">
              <p className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <PackageCheck className="w-4 h-4 text-emerald-400" />
                Included Food Staples ({bundleItems.length} items):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {bundleItems.map((item, idx) => (
                  <span
                    key={idx}
                    className="text-xs bg-slate-900/70 text-slate-200 px-2.5 py-1 rounded-lg border border-white/10"
                  >
                    • {item}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="pt-6 flex justify-between items-center">
          <div>
            <span className="text-lg md:text-xl font-bold text-white block">Total Amount</span>
            <span className="text-[10px] text-emerald-400 font-medium">
              0% Payment Fee • All MoMo charges covered
            </span>
          </div>
          <span className="text-2xl md:text-3xl font-bold text-emerald-400">
            GH₵ {Number(order.total_amount).toFixed(2)}
          </span>
        </div>
      </div>

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl shadow-sm p-6 md:p-8">
        <div className="flex items-center space-x-3 mb-6">
          <CreditCard className="w-6 h-6 text-blue-400" />
          <h2 className="text-xl font-bold text-white">Payment Method</h2>
        </div>

        <div className="space-y-4">
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 text-xs text-gray-300 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-emerald-400 text-sm">
              <Smartphone className="w-4 h-4" />
              <span>Fast Mobile Money Approval Tip (Avoid Delays)</span>
            </div>
            <p>
              • <strong>MTN MoMo:</strong> If the PIN pop-up delays after entering your number on Paystack, dial{' '}
              <code className="bg-black/40 text-emerald-300 px-1.5 py-0.5 rounded font-mono">*170#</code> →{' '}
              <strong>6 (My Wallet)</strong> → <strong>3 (My Approvals)</strong> to approve immediately, then tap{' '}
              <em>"I have made this payment"</em>.
            </p>
            <p>
              • <strong>Telecel / AT Money:</strong> Approve the prompt on your phone, then tap{' '}
              <em>"I have made this payment"</em>.
            </p>
          </div>

          <button
            onClick={initiatePayment}
            disabled={processing || paymentStatus === 'success'}
            className="w-full bg-gradient-to-r from-blue-500 to-emerald-500 hover:shadow-lg hover:shadow-blue-500/50 text-white font-bold py-4 px-6 rounded-xl transition transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center space-x-2"
          >
            {processing ? (
              <>
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                <span>Opening Paystack...</span>
              </>
            ) : (
              <span>Pay GH₵ {Number(order.total_amount).toFixed(2)} with Paystack (MoMo / Card)</span>
            )}
          </button>

          {pendingRef && (
            <button
              type="button"
              onClick={() =>
                navigate(`/payment/success?order=${order.id}&reference=${encodeURIComponent(pendingRef)}`)
              }
              className="w-full bg-white/10 hover:bg-white/20 border border-white/20 text-emerald-300 font-semibold py-3 px-4 rounded-xl text-sm transition flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-4 h-4" />
              <span>Already approved MoMo on your phone? Click here to view receipt</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
