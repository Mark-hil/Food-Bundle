import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate, Link } from '../lib/navigation';
import { CreditCard, CheckCircle, AlertCircle, ArrowRight, RotateCcw, Mail, Smartphone, HeartHandshake, PackageCheck } from 'lucide-react';

export default function GuestPayment() {
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [pendingRef, setPendingRef] = useState('');
  const [isSponsorView, setIsSponsorView] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [orderIdParam, setOrderIdParam] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const orderId = urlParams.get('order');
    setIsSponsorView(urlParams.get('sponsor') === 'true');
    if (orderId) {
      setOrderIdParam(orderId);
      const savedRef = sessionStorage.getItem(`paystack_ref_${orderId}`) || '';
      if (savedRef) setPendingRef(savedRef);
      loadOrder(orderId);
    } else {
      navigate('/bundles');
    }
  }, []);

  // Realtime listener: if webhook confirms guest order while user is waiting, redirect immediately
  useEffect(() => {
    if (!order?.id) return;
    const channel = supabase
      .channel(`guest-order-pay-${order.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'guest_orders', filter: `id=eq.${order.id}` },
        (payload: any) => {
          if (payload.new && (payload.new.status !== 'pending' || payload.new.payment_status === 'success')) {
            const ref = payload.new.payment_reference || sessionStorage.getItem(`paystack_ref_${order.id}`) || '';
            navigate(`/payment/success?order=${order.id}${ref ? `&reference=${encodeURIComponent(ref)}` : ''}`);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [order?.id]);

  const loadOrder = async (orderId: string) => {
    setLoading(true);
    setLoadError('');
    try {
      const { data, error } = await supabase.rpc('get_guest_order_by_id', {
        p_order_id: orderId,
      });

      if (error) throw error;
      if (!data) {
        setLoadError('We could not find this order. It may have expired or the link is incomplete.');
        return;
      }
      if (data.status !== 'pending' || data.payment_status === 'success') {
        navigate(`/payment/success?order=${data.id}${data.payment_reference ? `&reference=${encodeURIComponent(data.payment_reference)}` : ''}`);
        return;
      }
      setOrder(data);
      if (data.email && data.email.includes('@') && !data.email.includes('@guest.food-bundle.com')) {
        setCustomEmail(data.email);
      }
    } catch (error: any) {
      console.error('Error loading order:', error);
      setLoadError(error?.message || 'Unable to load your order details right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const initiatePayment = async () => {
    if (!order) return;

    setProcessing(true);
    setPaymentStatus('idle');
    setErrorMessage('');

    const cleanPhone = (order.phone || '').replace(/[^0-9]/g, '');
    const rawEmail = customEmail.trim() || order.email?.trim() || '';
    const emailToSend = (rawEmail && rawEmail.includes('@') && rawEmail.includes('.'))
      ? rawEmail
      : `${cleanPhone || 'guest' + Date.now()}@guest.food-bundle.com`;

    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paystack-payment`;

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: emailToSend,
          amount: order.total_amount,
          orderId: order.id,
          isGuest: true,
        }),
      });

      const data = await response.json();

      if (data.reference) {
        sessionStorage.setItem(`paystack_ref_${order.id}`, data.reference);
        setPendingRef(data.reference);
      }

      sessionStorage.setItem(
        `cached_order_${order.id}`,
        JSON.stringify({ order, isGuest: true })
      );

      if (data.authorization_url) {
        window.location.href = data.authorization_url;
      } else {
        throw new Error(data.error || data.message || 'Payment initialization failed');
      }
    } catch (error: any) {
      console.error('Payment error:', error);
      setErrorMessage(error?.message || 'Failed to initialize Paystack checkout. Please try again.');
      setPaymentStatus('error');
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400"></div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900/90 border border-white/15 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Unable to Load Order</h2>
          <p className="text-sm text-gray-300">
            {loadError || 'We could not load this payment link right now.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            {orderIdParam && (
              <button
                type="button"
                onClick={() => loadOrder(orderIdParam)}
                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 px-4 rounded-xl transition flex items-center justify-center gap-1.5 text-sm"
              >
                <RotateCcw className="w-4 h-4" />
                Retry
              </button>
            )}
            <Link
              to="/bundles"
              className="flex-1 bg-white/10 hover:bg-white/15 text-white font-bold py-2.5 px-4 rounded-xl border border-white/15 transition text-sm"
            >
              Back to Bundles
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 py-12">
      <div className="max-w-2xl mx-auto px-4">
        <div className="mb-8 text-center">
          {isSponsorView ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30 mb-3">
                <HeartHandshake className="w-3.5 h-3.5" /> Parent / Sponsor Checkout · No Login Needed
              </span>
              <h1 className="text-3xl font-bold text-white mb-2">
                Fund {order.full_name}&apos;s Campus Food Bundle
              </h1>
              <p className="text-gray-300 text-sm">
                Inspect the food package items and hostel delivery details below, then pay securely via Mobile Money or Card.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-bold text-white mb-2">Payment</h1>
              <p className="text-gray-300">Complete your order payment</p>
            </>
          )}
        </div>

        {paymentStatus === 'success' && (
          <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-2xl p-8 mb-6 text-center">
            <CheckCircle className="w-16 h-16 text-emerald-400 mx-auto mb-4" />
            <h3 className="font-bold text-white text-2xl mb-2">Payment Successful!</h3>
            <p className="text-gray-300 mb-2">Your order has been confirmed.</p>
            <p className="text-emerald-400 font-semibold mb-6">
              Order confirmation will be sent to {order.email}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/bundles"
                className="inline-flex items-center justify-center gap-2 bg-white/10 text-white px-6 py-3 rounded-lg font-semibold hover:bg-white/20 transition border border-white/20"
              >
                Back to Packages
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-blue-500 text-white px-6 py-3 rounded-lg font-semibold hover:from-emerald-600 hover:to-blue-600 transition"
              >
                Create Account <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        )}

        {paymentStatus === 'error' && (
          <div className="bg-red-500/20 border border-red-400/40 rounded-2xl p-6 mb-6">
            <div className="flex items-start space-x-4">
              <AlertCircle className="w-8 h-8 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-bold text-red-100 text-lg">Payment Connection Failed</h3>
                <p className="text-red-200 text-sm mt-1">
                  {errorMessage || 'Unable to open Paystack checkout. Please try again or verify your connection.'}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    onClick={() => {
                      setPaymentStatus('idle');
                      initiatePayment();
                    }}
                    className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition"
                  >
                    <RotateCcw size={14} /> Retry Payment Now
                  </button>
                  <button
                    onClick={() => setPaymentStatus('idle')}
                    className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/20 transition"
                  >
                    Edit Email & Retry
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {paymentStatus !== 'success' && (
          <>
            <div className="bg-white/10 backdrop-blur-xl border border-white/10 rounded-2xl p-8 mb-6">
              <h2 className="text-xl font-bold text-white mb-6">Order Summary</h2>

              <div className="space-y-4 pb-6 border-b border-white/10">
                <div className="flex justify-between">
                  <span className="text-gray-400">Bundle</span>
                  <span className="font-semibold text-white">{order.bundle?.name || order.bundle_id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Name</span>
                  <span className="font-semibold text-white">{order.full_name}</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <span className="text-gray-400">Receipt Email</span>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-64">
                      <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="email"
                        value={customEmail}
                        onChange={(e) => setCustomEmail(e.target.value)}
                        placeholder="your@email.com (optional)"
                        className="w-full pl-9 pr-3 py-1.5 bg-slate-800/80 border border-white/20 text-white text-xs rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Phone</span>
                  <span className="font-semibold text-white">{order.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Quantity</span>
                  <span className="font-semibold text-white">x{order.quantity}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Delivery Address</span>
                  <span className="font-semibold text-white text-right max-w-xs">
                    {order.delivery_address}
                  </span>
                </div>
                {Array.isArray(order.custom_items?.length ? order.custom_items : order.bundle?.items) &&
                  (order.custom_items?.length ? order.custom_items : order.bundle?.items).length > 0 && (
                    <div className="pt-3 border-t border-white/10">
                      <p className="text-xs font-bold text-blue-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <PackageCheck className="w-3.5 h-3.5" /> Included Food Staples
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(order.custom_items?.length ? order.custom_items : order.bundle?.items).map((item: string, idx: number) => (
                          <span key={idx} className="text-[11px] bg-slate-800/90 text-gray-200 px-2 py-1 rounded-md border border-white/10">
                            • {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              <div className="pt-6 flex justify-between items-center">
                <div>
                  <span className="text-xl font-bold text-white block">Total Amount</span>
                  <span className="text-[10px] text-emerald-400 font-medium">0% Payment Fee • All MoMo charges covered</span>
                </div>
                <span className="text-3xl font-bold text-emerald-400">
                  GH₵ {Number(order.total_amount).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-xl border border-white/10 rounded-2xl p-8">
              <div className="flex items-center space-x-3 mb-6">
                <CreditCard className="w-6 h-6 text-emerald-400" />
                <h2 className="text-xl font-bold text-white">Payment Method</h2>
              </div>

              <div className="space-y-4">
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 text-xs text-gray-300 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-emerald-400 text-sm">
                    <Smartphone className="w-4 h-4" />
                    <span>Fast Mobile Money Approval Tip (Avoid Delays)</span>
                  </div>
                  <p>
                    • <strong>MTN MoMo:</strong> If the PIN pop-up delays after entering your number on Paystack, dial <code className="bg-black/40 text-emerald-300 px-1.5 py-0.5 rounded font-mono">*170#</code> → <strong>6 (My Wallet)</strong> → <strong>3 (My Approvals)</strong> to approve immediately, then tap <em>"I have made this payment"</em>.
                  </p>
                  <p>
                    • <strong>Telecel / AT Money:</strong> Approve the prompt on your phone, then tap <em>"I have made this payment"</em>.
                  </p>
                </div>

                <button
                  onClick={initiatePayment}
                  disabled={processing}
                  className="w-full bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-600 hover:to-blue-600 text-white font-semibold py-4 px-6 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                >
                  {processing ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                      <span>Connecting to Paystack...</span>
                    </>
                  ) : (
                    <span>Pay with Paystack • GH₵ {Number(order.total_amount).toFixed(2)}</span>
                  )}
                </button>

                {pendingRef && (
                  <button
                    type="button"
                    onClick={() => navigate(`/payment/success?order=${order.id}&reference=${encodeURIComponent(pendingRef)}`)}
                    className="w-full bg-white/10 hover:bg-white/20 border border-white/20 text-emerald-300 font-semibold py-3 px-4 rounded-xl text-sm transition flex items-center justify-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Already approved MoMo on your phone? Click here to view receipt</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
