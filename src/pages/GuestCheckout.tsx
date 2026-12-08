import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { notifyOrderSms, sendGuardianSponsorSms, formatGhanaWhatsAppPhone } from '../lib/smsUtils';
import { useNavigate, Link } from '../lib/navigation';
import { 
  ArrowLeft, 
  Calendar, 
  User, 
  Mail, 
  Phone, 
  Sunrise, 
  Sun, 
  Moon, 
  ShieldCheck, 
  Lock, 
  Minus, 
  Plus, 
  CheckCircle2, 
  ShoppingBag, 
  CreditCard, 
  PackageCheck,
  Truck,
  Gift,
  Tag,
  HeartHandshake,
  Send,
  Copy,
  X
} from 'lucide-react';
import LocationZoneSelector, { DeliveryZone } from '../components/checkout/LocationZoneSelector';

export default function GuestCheckout() {
  const [bundle, setBundle] = useState<any>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');

  // Earliest delivery date is tomorrow (same-day delivery is disallowed)
  const minDeliveryDate = useMemo(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);
  const [deliveryTime, setDeliveryTime] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [deliveryFee, setDeliveryFee] = useState(10);
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState(700);
  const [customItems, setCustomItems] = useState<string[]>([]);
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoError, setPromoError] = useState('');
  const [promoSuccess, setPromoSuccess] = useState('');

  // Delivery Zones 2-Tier State
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [selectedHub, setSelectedHub] = useState<string>('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [roomOrLandmark, setRoomOrLandmark] = useState<string>('');
  const [isCustomAddress, setIsCustomAddress] = useState<boolean>(false);

  // Parent / Guardian Sponsor Payment Modal State
  const [sponsorOrderModal, setSponsorOrderModal] = useState<{
    orderId: string;
    totalAmount: number;
    paymentUrl: string;
    whatsappText: string;
  } | null>(null);
  const [guardianPhone, setGuardianPhone] = useState('');
  const [sendingGuardianSms, setSendingGuardianSms] = useState(false);
  const [guardianSmsFeedback, setGuardianSmsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedSponsorLink, setCopiedSponsorLink] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const bundleId = urlParams.get('bundle');
    const customParam = urlParams.get('custom');
    const promoParam = urlParams.get('promo') || urlParams.get('ref');

    if (promoParam && promoParam.trim()) {
      setPromoCode(promoParam.trim().toUpperCase());
    }

    if (customParam) {
      const stored = sessionStorage.getItem(`custom_bundle_${customParam}`);
      if (stored) {
        try {
          setCustomItems(JSON.parse(stored));
        } catch (e) {
          console.error('Failed to parse custom items', e);
        }
      }
    }

    if (bundleId) {
      loadBundle(bundleId);
      loadDeliveryZones();
      loadSettings();
    } else {
      navigate('/bundles');
    }
  }, []);

  const applyPromoCode = async (codeOverride?: string, bundleOverride?: any) => {
    const activeBundle = bundleOverride || bundle;
    const targetCode = (codeOverride ?? promoCode).trim().toUpperCase();
    if (!targetCode || !activeBundle) {
      setPromoError('Please enter an ambassador or promo code');
      return;
    }

    setPromoError('');
    setPromoSuccess('');

    try {
      const currentSubtotal = Number(activeBundle.price) * quantity;
      const { data: promoRes, error: promoErr } = await supabase.rpc('validate_promo_code', {
        p_code: targetCode,
        p_subtotal: currentSubtotal,
      });

      if (promoErr) throw promoErr;

      if (!promoRes?.valid) {
        setPromoError(promoRes?.error || 'Invalid or inactive ambassador/promo code');
        return;
      }

      const discount = Math.min(Number(promoRes.discount_amount || 0), currentSubtotal);

      setAppliedPromoCode(promoRes.code);
      setPromoDiscount(discount);
      setPromoSuccess(`Code ${promoRes.code} applied! You save GH₵ ${discount.toFixed(2)}`);
      setPromoCode('');
    } catch (err) {
      console.error('Error applying promo code:', err);
      setPromoError('Failed to apply promo code');
    }
  };

  const loadBundle = async (bundleId: string) => {
    try {
      const { data, error } = await supabase
        .from('bundles')
        .select('*')
        .eq('id', bundleId)
        .eq('available', true)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        navigate('/bundles');
        return;
      }
      setBundle(data);
      const urlParams = new URLSearchParams(window.location.search);
      const promoParam = urlParams.get('promo') || urlParams.get('ref');
      if (promoParam && promoParam.trim()) {
        void applyPromoCode(promoParam.trim().toUpperCase(), data);
      }
    } catch (error) {
      console.error('Error loading bundle:', error);
      navigate('/bundles');
    } finally {
      setLoading(false);
    }
  };

  const loadDeliveryZones = async () => {
    try {
      const { data, error } = await supabase
        .from('delivery_zones')
        .select('*')
        .eq('is_active', true)
        .order('hub_name', { ascending: true })
        .order('display_order', { ascending: true });

      if (error) throw error;
      if (data && data.length > 0) {
        setDeliveryZones(data);
        const firstHub = data[0].hub_name;
        setSelectedHub(firstHub);
        const firstZone = data.find(z => z.hub_name === firstHub);
        if (firstZone) {
          setSelectedZoneId(firstZone.id);
          setDeliveryFee(Number(firstZone.delivery_fee));
        }
      }
    } catch (err) {
      console.error('Error loading delivery zones:', err);
    }
  };

  const handleHubSelect = (hub: string) => {
    setSelectedHub(hub);
    const matching = deliveryZones.filter(z => z.hub_name === hub);
    if (matching.length > 0) {
      setSelectedZoneId(matching[0].id);
      setDeliveryFee(Number(matching[0].delivery_fee));
    }
  };

  const handleZoneSelect = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    const found = deliveryZones.find(z => z.id === zoneId);
    if (found) {
      setDeliveryFee(Number(found.delivery_fee));
    }
  };

  const loadSettings = async () => {
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('*')
        .eq('id', 1)
        .single();
      if (!error && data) {
        if (!selectedZoneId && data.delivery_charge) {
          setDeliveryFee(Number(data.delivery_charge));
        }
        setFreeDeliveryThreshold(Number(data.free_delivery_threshold || 700));
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const createGuestOrderAndHandleMode = async (mode: 'pay_now' | 'ask_sponsor') => {
    if (!bundle) return;

    setError('');

    // Form field validation
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      window.scrollTo({ top: 100, behavior: 'smooth' });
      return;
    }

    const cleanedPhone = phone.replace(/[^0-9+]/g, '').trim();
    if (!phone.trim() || cleanedPhone.replace(/\D/g, '').length < 9) {
      setError('Please enter a valid phone number (at least 9 digits) for delivery contact.');
      window.scrollTo({ top: 100, behavior: 'smooth' });
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && (!trimmedEmail.includes('@') || !trimmedEmail.includes('.'))) {
      setError('Please enter a valid email address, or leave it blank to use SMS/phone receipt.');
      window.scrollTo({ top: 100, behavior: 'smooth' });
      return;
    }

    const activeZone = deliveryZones.find(z => z.id === selectedZoneId);
    const computedAddress = isCustomAddress 
      ? deliveryAddress 
      : activeZone 
        ? `[${activeZone.hub_name} - ${activeZone.zone_name}] ${roomOrLandmark}`.trim()
        : (deliveryAddress || roomOrLandmark);

    if (!computedAddress || (!isCustomAddress && !roomOrLandmark.trim())) {
      setError('Please specify your hostel room number, floor, or delivery location details.');
      window.scrollTo({ top: 200, behavior: 'smooth' });
      return;
    }

    if (deliveryDate && deliveryDate < minDeliveryDate) {
      setError('Preferred delivery date cannot be today or in the past. Deliveries must be scheduled for tomorrow or later.');
      window.scrollTo({ top: 200, behavior: 'smooth' });
      return;
    }

    // Always ensure a valid email string for Paystack initialization
    const safePaystackEmail = (trimmedEmail && trimmedEmail.includes('@'))
      ? trimmedEmail
      : `${cleanedPhone.replace(/\D/g, '') || 'guest'}@guest.food-bundle.com`;

    setSubmitting(true);

    try {
      const subtotal = Number(bundle.price) * quantity;
      const isFreeDelivery = subtotal >= freeDeliveryThreshold;
      const finalDeliveryFee = isFreeDelivery ? 0 : deliveryFee;
      const pickupPin = Math.floor(1000 + Math.random() * 9000).toString();

      const { data: orderData, error: orderError } = await supabase.rpc('create_guest_order', {
        p_bundle_id: bundle.id,
        p_full_name: fullName.trim(),
        p_email: safePaystackEmail,
        p_phone: phone.trim(),
        p_quantity: quantity,
        p_delivery_address: computedAddress,
        p_delivery_date: deliveryDate || null,
        p_delivery_time: deliveryTime || null,
        p_notes: notes || null,
        p_pickup_pin: pickupPin,
        p_custom_items: customItems.length > 0 ? customItems : null,
        p_promo_code: appliedPromoCode,
        p_delivery_fee: finalDeliveryFee,
      });

      if (orderError) throw orderError;

      void notifyOrderSms({
        type: 'INSERT',
        isGuest: true,
        record: {
          id: orderData.id,
          status: 'pending',
        },
      });

      if (mode === 'ask_sponsor') {
        const finalTotal = Number(orderData.total_amount ?? Math.max(0, subtotal + finalDeliveryFee - promoDiscount));
        const paymentUrl = `${window.location.origin}/guest-payment?order=${orderData.id}&sponsor=true`;
        const whatsappText = `Hello, please help me pay for my Campus FoodBundle (${bundle.name}, GHS ${finalTotal.toFixed(2)}) for delivery to ${computedAddress}. Tap this secure Paystack link to inspect the items and pay directly via Mobile Money: ${paymentUrl}`;
        setGuardianPhone('');
        setGuardianSmsFeedback(null);
        setCopiedSponsorLink(false);
        setSponsorOrderModal({
          orderId: orderData.id,
          totalAmount: finalTotal,
          paymentUrl,
          whatsappText,
        });
        setSubmitting(false);
      } else {
        navigate(`/guest-payment?order=${orderData.id}`);
      }
    } catch (error: any) {
      console.error('Error creating order:', error);
      setError(error.message || 'Failed to create order. Please try again.');
      setSubmitting(false);
      window.scrollTo({ top: 100, behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createGuestOrderAndHandleMode('pay_now');
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400"></div>
      </div>
    );
  }

  if (!bundle) return null;

  const subtotal = Number(bundle.price) * quantity;
  const isFreeDelivery = subtotal >= freeDeliveryThreshold;
  const finalDeliveryFee = isFreeDelivery ? 0 : deliveryFee;
  const totalAmount = Math.max(0, subtotal + finalDeliveryFee - promoDiscount);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 py-10 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto">
        {/* Top Breadcrumb & Stepper */}
        <div className="mb-8">
          <Link
            to="/bundles"
            className="inline-flex items-center text-xs font-semibold text-gray-400 hover:text-white mb-4 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            Back to Packages
          </Link>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="bg-emerald-500/20 text-emerald-300 text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                  ⚡ Express Guest Checkout
                </span>
                <span className="bg-blue-500/20 text-blue-300 text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-blue-500/30">
                  No Account Needed
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Complete Your Order</h1>
              <p className="text-xs sm:text-sm text-gray-300 mt-1">Parents, friends & students can order directly with instant Mobile Money confirmation</p>
            </div>

            {/* Stepper Indicator */}
            <div className="flex items-center gap-2 text-xs font-semibold bg-slate-900/60 p-2 rounded-xl border border-white/10">
              <div className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Package</span>
              </div>
              <span className="text-gray-600">/</span>
              <div className="flex items-center gap-1.5 text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-lg border border-blue-500/20">
                <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
                <span>Guest Details</span>
              </div>
              <span className="text-gray-600">/</span>
              <div className="flex items-center gap-1.5 text-gray-400">
                <CreditCard className="w-3.5 h-3.5" />
                <span>Payment</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Form & Details */}
          <div className="lg:col-span-7 space-y-6">
            {/* Bundle Preview Card */}
            <div className="bg-gradient-to-br from-slate-900/90 to-slate-800/80 backdrop-blur-xl border border-white/15 rounded-2xl p-5 shadow-xl">
              <div className="flex items-start gap-4">
                {bundle.image_url ? (
                  <img 
                    src={bundle.image_url} 
                    alt={bundle.name} 
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-white/10 shrink-0 shadow-md"
                  />
                ) : (
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-gradient-to-br from-blue-600/30 to-emerald-600/30 border border-white/10 flex items-center justify-center shrink-0 shadow-md">
                    <ShoppingBag className="w-8 h-8 text-emerald-400" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="text-lg font-bold text-white truncate">{bundle.name}</h3>
                    <span className="text-lg sm:text-xl font-extrabold text-emerald-400 shrink-0">
                      GH₵ {Number(bundle.price).toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-300 line-clamp-2 mb-3">{bundle.description}</p>

                  {/* Quantity Stepper & Price Multiplier */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-300">Quantity:</span>
                      <div className="flex items-center bg-slate-800 border border-white/20 rounded-xl overflow-hidden p-0.5">
                        <button
                          type="button"
                          onClick={() => setQuantity(Math.max(1, quantity - 1))}
                          disabled={quantity <= 1}
                          className="w-7 h-7 flex items-center justify-center text-gray-300 hover:text-white hover:bg-white/10 rounded-lg transition disabled:opacity-30"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-bold text-white">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(Math.min(10, quantity + 1))}
                          disabled={quantity >= 10}
                          className="w-7 h-7 flex items-center justify-center text-gray-300 hover:text-white hover:bg-white/10 rounded-lg transition disabled:opacity-30"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] text-gray-400 block">Subtotal</span>
                      <span className="text-sm font-bold text-white">
                        GH₵ {subtotal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="p-4 bg-red-500/15 border border-red-500/40 text-red-200 rounded-xl text-sm font-medium animate-in fade-in">
                  {error}
                </div>
              )}

              {/* 1. Recipient Information */}
              <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-2xl p-5 shadow-xl space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-white/10">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white tracking-wide">Recipient Details</h3>
                    <p className="text-[11px] text-gray-400">Student or receiver contact for order alerts</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                    Full Name (Recipient or Student)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-800/90 border border-white/15 text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none placeholder-gray-500 font-medium text-sm"
                      placeholder="e.g. Kwesi Mensah"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                      Email Address (Optional - For Receipt)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-slate-800/90 border border-white/15 text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none placeholder-gray-500 text-sm font-medium"
                        placeholder="your@email.com"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                      Phone Number (For Driver Calls)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-slate-800/90 border border-white/15 text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none placeholder-gray-500 text-sm font-semibold"
                        placeholder="+233 XX XXX XXXX"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Modern Location & Campus Zone Selector */}
              <LocationZoneSelector
                deliveryZones={deliveryZones}
                selectedHub={selectedHub}
                selectedZoneId={selectedZoneId}
                roomOrLandmark={roomOrLandmark}
                isCustomAddress={isCustomAddress}
                deliveryAddress={deliveryAddress}
                onSelectHub={handleHubSelect}
                onSelectZone={handleZoneSelect}
                onChangeRoom={setRoomOrLandmark}
                onChangeCustomAddress={setDeliveryAddress}
                onToggleCustom={() => setIsCustomAddress(!isCustomAddress)}
              />

              {/* 3. Schedule & Delivery Instructions */}
              <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-2xl p-5 shadow-xl space-y-4 relative z-0">
                <div className="flex items-center gap-2 pb-3 border-b border-white/10">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white tracking-wide">Delivery Time & Notes</h3>
                    <p className="text-[11px] text-gray-400">Choose when you'd like your food delivered</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                    Preferred Delivery Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="date"
                      min={minDeliveryDate}
                      value={deliveryDate}
                      onChange={(e) => {
                        const selected = e.target.value;
                        if (selected && selected < minDeliveryDate) {
                          setError('Preferred delivery date cannot be today or in the past. Please select tomorrow or a later date.');
                          setDeliveryDate('');
                          return;
                        }
                        setError('');
                        setDeliveryDate(selected);
                      }}
                      className="w-full pl-10 pr-4 py-3 bg-slate-800/90 border border-white/15 text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm font-medium"
                    />
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1.5">
                    Earliest available delivery date is tomorrow (same-day delivery is not supported).
                  </p>
                </div>

                {/* Time Window Selector */}
                <div>
                  <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span>Preferred Time Window</span>
                    <span className="text-[10px] text-gray-400 font-normal">Optional</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { value: 'Morning (8am-12pm)', label: 'Morning', time: '8:00 AM – 12:00 PM', icon: Sunrise, color: 'text-amber-400' },
                      { value: 'Afternoon (12pm-4pm)', label: 'Afternoon', time: '12:00 PM – 4:00 PM', icon: Sun, color: 'text-orange-400' },
                      { value: 'Evening (4pm-8pm)', label: 'Evening', time: '4:00 PM – 8:00 PM', icon: Moon, color: 'text-indigo-400' },
                    ].map((item) => {
                      const Icon = item.icon;
                      const isSelected = deliveryTime === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => setDeliveryTime(isSelected ? '' : item.value)}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            isSelected 
                              ? 'bg-blue-600/20 border-blue-500 ring-2 ring-blue-500/30 text-white shadow-md' 
                              : 'bg-slate-800/40 border-white/10 hover:border-white/20 text-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 mb-1">
                            <Icon className={`w-3.5 h-3.5 ${item.color}`} />
                            <span className="text-xs font-bold text-white">{item.label}</span>
                          </div>
                          <p className="text-[10px] text-gray-400">{item.time}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                    Special Delivery Instructions (Optional)
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none placeholder-gray-500 text-sm"
                    rows={2}
                    placeholder="e.g. Call when outside the gate, leave with roommate if not answering..."
                  />
                </div>
              </div>

              {/* Mobile Submit Buttons */}
              <div className="lg:hidden space-y-2.5">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 hover:from-emerald-600 hover:to-blue-700 text-white font-extrabold py-4 px-6 rounded-2xl transition-all shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Lock className="w-4 h-4" />
                  {submitting ? 'Processing...' : `Proceed to Payment (GH₵ ${totalAmount.toFixed(2)})`}
                </button>
                <button
                  type="button"
                  onClick={() => createGuestOrderAndHandleMode('ask_sponsor')}
                  disabled={submitting}
                  className="w-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-bold py-3.5 px-4 rounded-2xl transition flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                >
                  <HeartHandshake className="w-4 h-4 text-amber-400" />
                  <span>Ask Parent / Guardian to Pay (Send Direct SMS)</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Sticky Order Summary & Trust Guarantee */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-6">
            {/* Summary Card */}
            <div className="bg-slate-900/90 backdrop-blur-xl border border-white/15 rounded-2xl p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-emerald-400" />
                  Order Summary
                </h3>
                <span className="text-xs text-gray-400 font-medium">{quantity} item(s)</span>
              </div>

              {/* Price Breakdown Line Items */}
              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between text-gray-300">
                  <span>Bundle Price</span>
                  <span className="text-white font-bold">GH₵ {Number(bundle.price).toFixed(2)}</span>
                </div>

                <div className="flex justify-between text-gray-300">
                  <span>Quantity</span>
                  <span className="text-white font-bold">×{quantity}</span>
                </div>

                <div className="flex justify-between text-gray-300 border-t border-white/10 pt-2 mt-2">
                  <span>Delivery Fee</span>
                  <span className="font-semibold text-white">
                    {isFreeDelivery && deliveryFee > 0 ? (
                      <span className="line-through text-gray-500 mr-1.5">GH₵ {deliveryFee.toFixed(2)}</span>
                    ) : null}
                    {finalDeliveryFee === 0 ? (
                      <span className="text-emerald-400 font-bold">FREE</span>
                    ) : (
                      `GH₵ ${finalDeliveryFee.toFixed(2)}`
                    )}
                  </span>
                </div>

                <div className="flex justify-between text-emerald-400 text-xs font-medium">
                  <span className="flex items-center gap-1">⚡ Payment Processing</span>
                  <span className="font-bold">GH₵ 0.00 (Covered)</span>
                </div>

                {isFreeDelivery && (
                  <div className="flex justify-between text-emerald-400 font-bold bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
                    <span className="flex items-center gap-1">🎉 Free Delivery Applied!</span>
                    <span>-GH₵ {deliveryFee.toFixed(2)}</span>
                  </div>
                )}

                {promoDiscount > 0 && (
                  <div className="flex justify-between text-blue-300 font-bold bg-blue-500/10 px-3 py-1.5 rounded-lg border border-blue-500/20">
                    <span className="flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5" />
                      Code ({appliedPromoCode})
                    </span>
                    <span>-GH₵ {promoDiscount.toFixed(2)}</span>
                  </div>
                )}

                {/* Ambassador / Promo Code Input */}
                <div className="pt-3 border-t border-white/10">
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                    Ambassador / Promo Code (Optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="e.g. KOFI10"
                      className="flex-1 px-3 py-2 bg-slate-800/90 border border-white/15 text-white text-xs rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none uppercase font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => applyPromoCode()}
                      className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg border border-white/15 transition"
                    >
                      Apply
                    </button>
                  </div>
                  {promoError && <p className="text-red-400 text-[11px] mt-1">{promoError}</p>}
                  {promoSuccess && <p className="text-emerald-400 text-[11px] mt-1">{promoSuccess}</p>}
                </div>

                {/* Grand Total */}
                <div className="border-t border-white/10 pt-4 mt-3 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-extrabold text-white block">Grand Total</span>
                    <span className="text-[10px] text-gray-400">All taxes & MoMo charges included</span>
                  </div>
                  <span className="text-2xl font-black text-emerald-400 tracking-tight">
                    GH₵ {totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Desktop Proceed Button */}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 hover:from-emerald-600 hover:to-blue-700 text-white font-extrabold py-4 px-6 rounded-xl transition-all shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99]"
              >
                <Lock className="w-4 h-4" />
                {submitting ? 'Processing...' : `Proceed to Payment • GH₵ ${totalAmount.toFixed(2)}`}
              </button>

              {/* Ask Parent / Sponsor to Pay 1-Click Button */}
              <button
                type="button"
                onClick={() => createGuestOrderAndHandleMode('ask_sponsor')}
                disabled={submitting}
                className="w-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-bold py-3 px-4 rounded-xl transition flex items-center justify-center gap-2 text-xs disabled:opacity-50"
              >
                <HeartHandshake className="w-4 h-4 text-amber-400" />
                <span>Ask Parent / Guardian to Pay (Send Direct SMS)</span>
              </button>

              {/* Included Items Details */}
              {bundle.items && bundle.items.length > 0 && (
                <div className="pt-4 border-t border-white/10">
                  <p className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <PackageCheck className="w-3.5 h-3.5 text-blue-400" />
                    Included Meal Items:
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                    {bundle.items.map((item: string, idx: number) => (
                      <span key={idx} className="text-[11px] font-medium bg-slate-800 text-gray-300 px-2 py-1 rounded-md border border-white/10">
                        • {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Trust, Payment Methods & Security Guarantee Card */}
            <div className="bg-slate-900/60 backdrop-blur-md border border-white/10 rounded-2xl p-5 space-y-4">
              <div>
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                  Supported Fast Payment Channels
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[10px] font-bold text-white">
                  <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300">
                    MTN MoMo
                  </div>
                  <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300">
                    Telecel Cash
                  </div>
                  <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-300">
                    AT Money
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                    Debit Card
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10 text-xs text-gray-400">
                <div className="flex items-center gap-2 text-gray-300">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>256-Bit SSL Encrypted & Verified by Paystack / Hubtel</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <Truck className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Real-Time Driver Tracking & 4-Digit Pickup PIN Security</span>
                </div>
              </div>
            </div>

            {/* Optional Account Creation Callout */}
            <div className="bg-gradient-to-r from-blue-900/40 to-indigo-900/40 border border-blue-500/30 rounded-2xl p-5 text-center">
              <div className="flex items-center justify-center gap-1.5 mb-1 text-blue-300 font-bold text-xs">
                <Gift className="w-4 h-4 text-amber-400" />
                Want loyalty discounts on future orders?
              </div>
              <p className="text-gray-400 text-xs mb-3">
                Create a student account to earn points, unlock semester discounts & track all deliveries.
              </p>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded-xl transition shadow-sm"
              >
                Create Free Account <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Parent / Sponsor Payment Link Modal */}
      {sponsorOrderModal && (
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
                    Enter your parent or guardian&apos;s phone number below to send the payment link straight to their phone via SMS.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSponsorOrderModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Guardian Phone Number Input */}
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
                    setGuardianSmsFeedback(null);
                  }}
                  placeholder="e.g. 0244 123 456"
                  className="w-full pl-10 pr-4 py-3 bg-slate-950 border border-amber-500/40 rounded-xl text-sm font-bold text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500 outline-none"
                  autoFocus
                />
              </div>
              <p className="text-[11px] text-slate-400">
                They will receive a direct FoodBundle SMS with the link to inspect your items and pay GHS {sponsorOrderModal.totalAmount.toFixed(2)} via Mobile Money.
              </p>
            </div>

            {guardianSmsFeedback && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-bold ${
                  guardianSmsFeedback.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-500/15 border-red-500/40 text-red-300'
                }`}
              >
                {guardianSmsFeedback.text}
              </div>
            )}

            <div className="space-y-2.5">
              {/* Primary Action: Direct SMS to Guardian */}
              <button
                type="button"
                disabled={sendingGuardianSms}
                onClick={async () => {
                  if (!guardianPhone.trim() || guardianPhone.replace(/\D/g, '').length < 9) {
                    setGuardianSmsFeedback({
                      type: 'error',
                      text: 'Please enter a valid 10-digit phone number for your parent or guardian.',
                    });
                    return;
                  }
                  setSendingGuardianSms(true);
                  setGuardianSmsFeedback(null);
                  const res = await sendGuardianSponsorSms({
                    guardianPhone: guardianPhone.trim(),
                    guestOrderId: sponsorOrderModal.orderId,
                  });
                  setSendingGuardianSms(false);
                  if (res.success) {
                    setGuardianSmsFeedback({
                      type: 'success',
                      text: `Payment link sent straight to ${guardianPhone.trim()} via SMS! As soon as they approve Mobile Money, your order will confirm automatically.`,
                    });
                  } else {
                    setGuardianSmsFeedback({
                      type: 'error',
                      text: res.error || 'Could not send SMS. Please check the number or copy the link below.',
                    });
                  }
                }}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {sendingGuardianSms ? 'Sending Direct SMS...' : 'Send Payment Link Straight via SMS'}
              </button>

              {/* Secondary Action: Send directly to Guardian's WhatsApp Number or Copy Link */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(sponsorOrderModal.paymentUrl);
                    setCopiedSponsorLink(true);
                    setTimeout(() => setCopiedSponsorLink(false), 2500);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedSponsorLink ? 'Link Copied!' : 'Copy Payment Link'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const formattedWa = guardianPhone.trim()
                      ? formatGhanaWhatsAppPhone(guardianPhone.trim())
                      : '';
                    const waUrl = formattedWa
                      ? `https://api.whatsapp.com/send?phone=${formattedWa}&text=${encodeURIComponent(sponsorOrderModal.whatsappText)}`
                      : `https://api.whatsapp.com/send?text=${encodeURIComponent(sponsorOrderModal.whatsappText)}`;
                    window.open(waUrl, '_blank', 'noopener,noreferrer');
                  }}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send via WhatsApp
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/guest-payment?order=${sponsorOrderModal.orderId}`)}
                className="w-full py-2 px-4 rounded-xl text-slate-400 hover:text-white text-xs font-semibold transition"
              >
                Or continue to pay yourself →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
