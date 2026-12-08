import { useState, useEffect, useMemo } from 'react';
import { supabase, Bundle } from '../lib/supabase';
import { notifyOrderSms, sendGuardianSponsorSms, formatGhanaWhatsAppPhone } from '../lib/smsUtils';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from '../lib/navigation';
import { 
  ArrowLeft, 
  Calendar, 
  Phone, 
  Sun, 
  Moon, 
  Sunrise, 
  ShieldCheck, 
  Lock, 
  Minus, 
  Plus, 
  CheckCircle2, 
  ShoppingBag, 
  CreditCard, 
  Tag, 
  Coins, 
  PackageCheck,
  Truck,
  Users,
  Send,
  Copy,
  HeartHandshake,
  X
} from 'lucide-react';
import { Link } from '../lib/navigation';
import LocationZoneSelector, { DeliveryZone } from '../components/checkout/LocationZoneSelector';

export default function Checkout() {
  const [bundle, setBundle] = useState<Bundle | null>(null);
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
  const [deliveryPhone, setDeliveryPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoError, setPromoError] = useState('');
  const [promoSuccess, setPromoSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [usePoints, setUsePoints] = useState(false);
  const [pointsToUse, setPointsToUse] = useState(0);
  const [pointsDiscount, setPointsDiscount] = useState(0);
  const [isSubscription, setIsSubscription] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState(10);
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState(700);
  const [subFoodDiscountPercent, setSubFoodDiscountPercent] = useState(10);
  const [subDeliveryDiscountPercent, setSubDeliveryDiscountPercent] = useState(100);
  const [loyaltyEarnStepAmount, setLoyaltyEarnStepAmount] = useState(10);
  const [loyaltyEarnStepPoints, setLoyaltyEarnStepPoints] = useState(10);
  const [loyaltyRedemptionRatio, setLoyaltyRedemptionRatio] = useState(100);
  const [loyaltyMinPointsToRedeem, setLoyaltyMinPointsToRedeem] = useState(500);
  const [hasStoreCreditHistory, setHasStoreCreditHistory] = useState(false);
  const [customItems, setCustomItems] = useState<string[]>([]);
  const [ambassadorPerks, setAmbassadorPerks] = useState<{
    confirmedOrders: number;
    isOfficialAmbassador: boolean;
    hasUnclaimedFreeAddon: boolean;
    hasVipFreeDelivery: boolean;
    hasPriorityPacking: boolean;
  }>({
    confirmedOrders: 0,
    isOfficialAmbassador: false,
    hasUnclaimedFreeAddon: false,
    hasVipFreeDelivery: false,
    hasPriorityPacking: false,
  });
  
  // Delivery Zones 2-Tier State
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [selectedHub, setSelectedHub] = useState<string>('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [roomOrLandmark, setRoomOrLandmark] = useState<string>('');
  const [isCustomAddress, setIsCustomAddress] = useState<boolean>(false);

  // Semester Food Management: Roommate Split & Parent/Sponsor Payment Link State
  const [roommateCount, setRoommateCount] = useState<number>(1);
  const [sponsorOrderModal, setSponsorOrderModal] = useState<{
    orderId: string;
    paymentUrl: string;
    whatsappText: string;
    bundleName: string;
    totalAmount: number;
    studentName: string;
  } | null>(null);
  const [guardianPhone, setGuardianPhone] = useState<string>('');
  const [sendingGuardianSms, setSendingGuardianSms] = useState<boolean>(false);
  const [guardianSmsFeedback, setGuardianSmsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedSponsorLink, setCopiedSponsorLink] = useState(false);

  const { user, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const bundleId = urlParams.get('bundle');
    const reorder = urlParams.get('reorder');
    const subscribeParam = urlParams.get('subscribe');
    const customParam = urlParams.get('custom');
    
    if (subscribeParam === 'true') {
      setIsSubscription(true);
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
      if (reorder === 'true') {
        loadLastOrderAddress();
      }
      loadSettings();
    } else {
      navigate('/');
    }
    if (user) {
      loadLoyaltyPoints();
      loadProfilePhone();
      loadAmbassadorPerks();
    }
  }, [user]);

  const loadProfilePhone = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('phone')
        .eq('id', user.id)
        .single();
      if (!error && data?.phone) {
        setDeliveryPhone(data.phone);
      }
    } catch (error) {
      console.error('Error loading profile phone:', error);
    }
  };

  const loadBundle = async (bundleId: string) => {
    try {
      const { data, error } = await supabase
        .from('bundles')
        .select('*')
        .eq('id', bundleId)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        navigate('/');
        return;
      }
      setBundle(data);
    } catch (error) {
      console.error('Error loading bundle:', error);
      navigate('/');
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
        // Fallback standard fee if no zone selected
        if (!selectedZoneId && data.delivery_charge) {
          setDeliveryFee(Number(data.delivery_charge));
        }
        setFreeDeliveryThreshold(Number(data.free_delivery_threshold || 700));
        setSubFoodDiscountPercent(Number(data.subscription_food_discount_percent ?? 10));
        setSubDeliveryDiscountPercent(Number(data.subscription_delivery_discount_percent ?? 100));
        setLoyaltyEarnStepAmount(Number(data.loyalty_earn_step_amount || 10));
        setLoyaltyEarnStepPoints(Number(data.loyalty_earn_step_points || 10));
        setLoyaltyRedemptionRatio(Number(data.loyalty_redemption_ratio || 100));
        setLoyaltyMinPointsToRedeem(Number(data.loyalty_min_points_to_redeem || 500));
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const loadLastOrderAddress = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('delivery_address')
        .eq('student_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (data?.delivery_address) {
        setDeliveryAddress(data.delivery_address);
      }
    } catch (error) {
      console.error('Error loading last order:', error);
    }
  };

  const loadLoyaltyPoints = async () => {
    if (!user) return;
    try {
      const [balRes, creditRes] = await Promise.all([
        supabase
          .from('loyalty_points')
          .select('balance')
          .eq('student_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('loyalty_points')
          .select('id')
          .eq('student_id', user.id)
          .ilike('reference', 'Commission Store Credit%')
          .limit(1)
          .maybeSingle(),
      ]);

      if (balRes.error) throw balRes.error;
      if (balRes.data?.balance) {
        setLoyaltyPoints(Math.floor(balRes.data.balance));
      }
      if (creditRes.data?.id) {
        setHasStoreCreditHistory(true);
      }
    } catch (error) {
      console.error('Error loading loyalty points:', error);
    }
  };

  const loadAmbassadorPerks = async () => {
    if (!user) return;
    try {
      const [summaryRes, settingsRes] = await Promise.all([
        supabase.rpc('get_my_referral_summary'),
        supabase
          .from('system_settings')
          .select('referral_free_addon_min_orders, referral_free_delivery_min_orders, referral_enable_free_addon, referral_enable_vip_free_delivery')
          .eq('id', 1)
          .maybeSingle(),
      ]);

      const summary = summaryRes.data as any;
      if (!summary) return;

      if (summary.has_store_credit_history) {
        setHasStoreCreditHistory(true);
      }

      const confirmedOrders = Number(summary.confirmed_orders || 0);
      const isOfficial = Boolean(summary.is_official_ambassador);
      const claimed: string[] = Array.isArray(summary.claimed_milestones)
        ? summary.claimed_milestones
        : [];

      const addonMin = Number(settingsRes.data?.referral_free_addon_min_orders ?? 3);
      const freeDelivMin = Number(settingsRes.data?.referral_free_delivery_min_orders ?? 5);
      const allowAddon = settingsRes.data?.referral_enable_free_addon ?? true;
      const allowFreeDeliv = settingsRes.data?.referral_enable_vip_free_delivery ?? true;

      setAmbassadorPerks({
        confirmedOrders,
        isOfficialAmbassador: isOfficial,
        hasUnclaimedFreeAddon: Boolean(allowAddon) && confirmedOrders >= addonMin && !claimed.includes('free_addon_3'),
        hasVipFreeDelivery: Boolean(allowFreeDeliv) && (confirmedOrders >= freeDelivMin || isOfficial),
        hasPriorityPacking: isOfficial || confirmedOrders >= addonMin,
      });
    } catch (err) {
      console.error('Error loading ambassador checkout perks:', err);
    }
  };

  const applyPromoCode = async () => {
    if (!promoCode.trim()) {
      setPromoError('Please enter a promo code');
      return;
    }

    setPromoError('');
    setPromoSuccess('');

    try {
      const subtotal = Number(bundle!.price) * quantity * (isSubscription ? 3 : 1);
      const { data: promoRes, error } = await supabase.rpc('validate_promo_code', {
        p_code: promoCode.trim(),
        p_subtotal: subtotal,
      });

      if (error) throw error;

      if (!promoRes?.valid) {
        setPromoError(promoRes?.error || 'Invalid or inactive promo code');
        return;
      }

      const discount = Math.min(Number(promoRes.discount_amount || 0), subtotal);

      // Usage count is incremented atomically inside place_order RPC on submit
      setAppliedPromoCode(promoRes.code);
      setPromoDiscount(discount);
      setPromoSuccess(`Promo applied! You save GH₵ ${discount.toFixed(2)}`);
      setPromoCode('');
    } catch (error) {
      console.error('Error applying promo code:', error);
      setPromoError('Failed to apply promo code');
    }
  };

  const effectiveMinPoints = hasStoreCreditHistory ? 0 : loyaltyMinPointsToRedeem;

  const applyLoyaltyPoints = () => {
    if (loyaltyPoints <= 0 || loyaltyPoints < effectiveMinPoints) return;
    if (!usePoints) {
      setUsePoints(true);
      const maxPoints = Math.min(loyaltyPoints, Math.floor((Number(bundle!.price) * quantity * (isSubscription ? 3 : 1)) / loyaltyRedemptionRatio) * loyaltyRedemptionRatio);
      setPointsToUse(maxPoints);
      setPointsDiscount(maxPoints / loyaltyRedemptionRatio);
    } else {
      setUsePoints(false);
      setPointsToUse(0);
      setPointsDiscount(0);
    }
  };

  const updatePointsAmount = (points: number) => {
    const capped = Math.min(points, loyaltyPoints);
    const subtotal = Number(bundle!.price) * quantity * (isSubscription ? 3 : 1);
    const maxDiscount = Math.min(capped / loyaltyRedemptionRatio, subtotal);
    setPointsToUse(capped);
    setPointsDiscount(maxDiscount);
  };

  const createOrderAndHandleMode = async (mode: 'pay_now' | 'ask_sponsor') => {
    if (!bundle || !user) return;

    setError('');
    setSubmitting(true);

    try {
      const activeZone = deliveryZones.find(z => z.id === selectedZoneId);
      const computedAddress = isCustomAddress 
        ? deliveryAddress 
        : activeZone 
          ? `[${activeZone.hub_name} - ${activeZone.zone_name}] ${roomOrLandmark}`.trim()
          : (deliveryAddress || roomOrLandmark);

      if (!computedAddress || (!isCustomAddress && !roomOrLandmark.trim())) {
        setError('Please specify your hostel room number, floor, or delivery location details.');
        setSubmitting(false);
        return;
      }

      if (deliveryDate && deliveryDate < minDeliveryDate) {
        setError('Preferred delivery date cannot be today or in the past. Deliveries must be scheduled for tomorrow or later.');
        setSubmitting(false);
        return;
      }

      const deliveryCount = isSubscription ? 3 : 1;
      const baseDeliveryCost = deliveryFee * deliveryCount;
      const subtotal = Number(bundle.price) * quantity * (isSubscription ? 3 : 1);

      const isFreeDelivery = subtotal >= freeDeliveryThreshold || ambassadorPerks.hasVipFreeDelivery;
      const subDeliveryDiscount = (!isFreeDelivery && isSubscription) ? baseDeliveryCost * (subDeliveryDiscountPercent / 100) : 0;
      const freeDeliveryDiscount = isFreeDelivery ? baseDeliveryCost : 0;
      
      const finalDeliveryCost = baseDeliveryCost - subDeliveryDiscount - freeDeliveryDiscount;

      const subscriptionDiscount = isSubscription ? subtotal * (subFoodDiscountPercent / 100) : 0;
      const totalDiscount = promoDiscount + pointsDiscount + subscriptionDiscount;
      const totalAmount = Math.max(0, subtotal + finalDeliveryCost - totalDiscount);

      const pointsEarned = Math.floor(totalAmount / loyaltyEarnStepAmount) * loyaltyEarnStepPoints;

      const notePrefixes: string[] = [];
      if (isSubscription) notePrefixes.push('[SEMESTER SUBSCRIPTION: Delivery 1 of 3]');
      if (ambassadorPerks.hasPriorityPacking) notePrefixes.push('[VIP AMBASSADOR PRIORITY]');
      if (ambassadorPerks.hasUnclaimedFreeAddon) notePrefixes.push('[MILESTONE FREEBIE: Free Indomie/Gari/Sugar Add-on Pack]');
      if (roommateCount > 1) notePrefixes.push(`[ROOMMATE SPLIT: ${roommateCount} Roommates]`);
      const finalOrderNotes = [...notePrefixes, notes.trim()].filter(Boolean).join(' ').trim() || null;

      const pickupPin = Math.floor(1000 + Math.random() * 9000).toString();
      const { data: orderId, error: rpcError } = await supabase.rpc('place_order', {
        p_student_id: user.id,
        p_bundle_id: bundle.id,
        p_quantity: quantity,
        p_is_subscription: isSubscription,
        p_delivery_address: computedAddress,
        p_delivery_time: deliveryTime || null,
        p_delivery_date: deliveryDate || null,
        p_notes: finalOrderNotes,
        p_pickup_pin: pickupPin,
        p_custom_items: customItems.length > 0 ? customItems : null,
        p_delivery_phone: deliveryPhone || profile?.phone || null,
        p_total_amount: totalAmount,
        p_delivery_fee: finalDeliveryCost,
        p_use_points: usePoints,
        p_points_to_use: pointsToUse,
        p_points_earned: pointsEarned,
        p_promo_code: appliedPromoCode
      });

      if (rpcError) throw rpcError;

      void notifyOrderSms({
        type: 'INSERT',
        isGuest: false,
        record: {
          id: orderId,
          status: 'pending',
          delivery_phone: deliveryPhone || profile?.phone || null,
          student_id: user.id,
          pickup_pin: pickupPin,
        },
      });

      if (mode === 'ask_sponsor') {
        const paymentUrl = `${window.location.origin}/payment?order=${orderId}&sponsor=true`;
        const studentName = profile?.full_name || 'Your student';
        const coverageDays = (bundle.duration_days || 30) * quantity * (isSubscription ? 3 : 1);
        const itemsPreview = (customItems.length > 0 ? customItems : bundle.items || []).slice(0, 6).join(', ');
        // Use clean ASCII characters so no device or WhatsApp web view renders replacement symbols ()
        const whatsappText = `Hi Mum/Dad, ${studentName} here!\n\nI've scheduled my campus hostel food restock on *Food Bundle* (${bundle.name}${isSubscription ? ' - 3-Month Semester Plan' : ''} - covers ~${coverageDays} days of staples including ${itemsPreview}).\n\n*Hostel Delivery:* ${computedAddress}\n*Total Amount:* GHS ${totalAmount.toFixed(2)}\n\nYou can view the package items and pay securely via Mobile Money here (no login needed):\n${paymentUrl}`;

        setGuardianSmsFeedback(null);
        setSponsorOrderModal({
          orderId,
          paymentUrl,
          whatsappText,
          bundleName: `${bundle.name}${isSubscription ? ' (3-Drop Semester Plan)' : ''}`,
          totalAmount,
          studentName,
        });
        setSubmitting(false);
        return;
      }

      navigate(`/payment?order=${orderId}`);
    } catch (error) {
      console.error('Error creating order:', error);
      setError('Failed to create order. Please try again.');
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createOrderAndHandleMode('pay_now');
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (!bundle) return null;

  const deliveryCount = isSubscription ? 3 : 1;
  const baseDeliveryCost = deliveryFee * deliveryCount;
  const subtotal = Number(bundle.price) * quantity * (isSubscription ? 3 : 1);

  const isFreeDelivery = subtotal >= freeDeliveryThreshold || ambassadorPerks.hasVipFreeDelivery;
  const subDeliveryDiscount = (!isFreeDelivery && isSubscription) ? baseDeliveryCost * (subDeliveryDiscountPercent / 100) : 0;
  const freeDeliveryDiscount = isFreeDelivery ? baseDeliveryCost : 0;
  
  const finalDeliveryCost = baseDeliveryCost - subDeliveryDiscount - freeDeliveryDiscount;

  const subscriptionDiscount = isSubscription ? subtotal * (subFoodDiscountPercent / 100) : 0;
  const totalDiscount = promoDiscount + pointsDiscount + subscriptionDiscount;
  const totalAmount = Math.max(0, subtotal + finalDeliveryCost - totalDiscount);

  return (
    <div className="max-w-6xl mx-auto pb-16 px-4 sm:px-6">
      {/* Top Breadcrumb & Progress Stepper */}
      <div className="mb-8">
        <Link
          to="/"
          className="inline-flex items-center text-xs font-semibold text-gray-400 hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
          Back to Packages
        </Link>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="bg-emerald-500/20 text-emerald-300 text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                🔒 Secure Student Checkout
              </span>
              {isSubscription && (
                <span className="bg-purple-500/20 text-purple-300 text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-purple-500/30">
                  Semester Plan
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Complete Your Order</h1>
            <p className="text-xs sm:text-sm text-gray-400 mt-1">Direct hostel doorstep drop with verified 4-digit pickup PIN</p>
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
              <span>Details</span>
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
                <p className="text-xs text-gray-400 line-clamp-2 mb-3">{bundle.description}</p>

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

          {/* Checkout Details Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="p-4 bg-red-500/15 border border-red-500/40 text-red-200 rounded-xl text-sm font-medium animate-in fade-in">
                {error}
              </div>
            )}

            {/* 1. Location & Campus Selector */}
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

            {/* 2. Recipient Contact & Schedule */}
            <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-2xl p-5 shadow-xl space-y-4 relative z-0">
              <div className="flex items-center gap-2 pb-3 border-b border-white/10">
                <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">Contact & Delivery Time</h3>
                  <p className="text-[11px] text-gray-400">Driver will call before arrival</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                  Recipient Active Mobile Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="tel"
                    value={deliveryPhone}
                    onChange={(e) => setDeliveryPhone(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-800/90 border border-white/15 text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none placeholder-gray-500 font-semibold text-sm"
                    placeholder="e.g. 0244 123 456"
                    required
                  />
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
                  placeholder="e.g. Call upon reaching hostel gate, drop with porter if in lecture..."
                />
              </div>
            </div>

            {/* 3. Promo Code & Loyalty Points */}
            <div className="bg-slate-900/80 backdrop-blur-xl border border-white/15 rounded-2xl p-5 shadow-xl space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-white/10">
                <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center border border-purple-500/30">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">Discounts & Rewards</h3>
                  <p className="text-[11px] text-gray-400">Apply voucher coupon or redeem student loyalty points</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                  Promo / Voucher Code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    className="flex-1 px-4 py-2.5 bg-slate-800/90 border border-white/15 text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none placeholder-gray-500 text-sm uppercase font-mono tracking-wider"
                    placeholder="DISCOUNT10"
                  />
                  <button
                    type="button"
                    onClick={applyPromoCode}
                    className="bg-white/10 hover:bg-white/20 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition border border-white/15 shrink-0"
                  >
                    Apply Code
                  </button>
                </div>
                {promoError && (
                  <p className="mt-2 text-xs font-semibold text-red-400">{promoError}</p>
                )}
                {promoSuccess && (
                  <p className="mt-2 text-xs font-semibold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {promoSuccess}
                  </p>
                )}
              </div>

              {loyaltyPoints > 0 && (
                <div className="bg-purple-950/40 border border-purple-500/30 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Coins className="w-4 h-4 text-purple-400" />
                      <span className="text-xs font-bold text-white">Student Loyalty Points</span>
                    </div>
                    <span className="text-xs font-extrabold bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-md border border-purple-500/30">
                      {loyaltyPoints} pts available
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400">
                    {loyaltyRedemptionRatio} points = GH₵ 1.00 instant discount.{' '}
                    {hasStoreCreditHistory ? '(Store credit unlocked: no minimum).' : `(Min ${loyaltyMinPointsToRedeem} points).`}
                  </p>
                  <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      id="usePoints"
                      checked={usePoints}
                      onChange={applyLoyaltyPoints}
                      disabled={loyaltyPoints <= 0 || loyaltyPoints < effectiveMinPoints}
                      className="w-4 h-4 text-purple-500 rounded border-gray-600 bg-slate-800 focus:ring-purple-500"
                    />
                    <span className="text-xs text-gray-300 font-medium">
                      Redeem points on this purchase
                    </span>
                  </label>
                  {usePoints && (
                    <div className="pt-2 border-t border-purple-500/20 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={pointsToUse}
                          onChange={(e) => updatePointsAmount(parseInt(e.target.value) || 0)}
                          className="w-28 px-2.5 py-1.5 bg-slate-800 border border-purple-500/40 text-white rounded-lg text-xs font-bold focus:ring-1 focus:ring-purple-400 outline-none"
                          min="0"
                          max={loyaltyPoints}
                          step="10"
                        />
                        <span className="text-[11px] text-gray-400">points applied</span>
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold text-purple-300">
                        <span>Points Discount:</span>
                        <span>-GH₵ {pointsDiscount.toFixed(2)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Submit Buttons inside form for accessibility */}
            <div className="lg:hidden space-y-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 hover:from-emerald-600 hover:to-blue-700 text-white font-extrabold py-4 px-6 rounded-2xl transition-all shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Lock className="w-4 h-4" />
                {submitting ? 'Creating Order...' : `Proceed to Payment (GH₵ ${totalAmount.toFixed(2)})`}
              </button>
              <button
                type="button"
                onClick={() => createOrderAndHandleMode('ask_sponsor')}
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
                <span>Bundle Subtotal</span>
                <span className="text-white font-bold">GH₵ {subtotal.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-gray-300">
                <span>Delivery Fee {isSubscription && '(Semester)'}</span>
                <span className="font-semibold text-white">
                  {isFreeDelivery && baseDeliveryCost > 0 ? (
                    <span className="line-through text-gray-500 mr-1.5">GH₵ {baseDeliveryCost.toFixed(2)}</span>
                  ) : null}
                  {finalDeliveryCost === 0 ? (
                    <span className="text-emerald-400 font-bold">FREE</span>
                  ) : (
                    `GH₵ ${finalDeliveryCost.toFixed(2)}`
                  )}
                </span>
              </div>

              <div className="flex justify-between text-emerald-400 text-xs font-medium">
                <span className="flex items-center gap-1">⚡ Payment Processing</span>
                <span className="font-bold">GH₵ 0.00 (Covered)</span>
              </div>

              {freeDeliveryDiscount > 0 && (
                <div className="flex justify-between text-emerald-400 font-bold bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
                  <span className="flex items-center gap-1">
                    {ambassadorPerks.hasVipFreeDelivery
                      ? '👑 Ambassador VIP Free Delivery!'
                      : '🎉 Free Delivery Triggered!'}
                  </span>
                  <span>-GH₵ {freeDeliveryDiscount.toFixed(2)}</span>
                </div>
              )}

              {ambassadorPerks.hasPriorityPacking && (
                <div className="flex justify-between text-amber-300 font-bold bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/20 text-xs">
                  <span>⚡ VIP Ambassador Priority Packing</span>
                  <span>ACTIVE</span>
                </div>
              )}

              {ambassadorPerks.hasUnclaimedFreeAddon && (
                <div className="flex justify-between text-emerald-300 font-bold bg-emerald-500/15 px-3 py-1.5 rounded-lg border border-emerald-500/30 text-xs">
                  <span>🎁 3-Order Milestone Free Add-on Pack</span>
                  <span>INCLUDED FREE</span>
                </div>
              )}

              {subDeliveryDiscount > 0 && (
                <div className="flex justify-between text-emerald-400 font-medium">
                  <span>Subscriber Delivery Saver</span>
                  <span>-GH₵ {subDeliveryDiscount.toFixed(2)}</span>
                </div>
              )}

              {subscriptionDiscount > 0 && (
                <div className="flex justify-between text-purple-400 font-medium">
                  <span>Semester Food Discount ({subFoodDiscountPercent}%)</span>
                  <span>-GH₵ {subscriptionDiscount.toFixed(2)}</span>
                </div>
              )}

              {promoDiscount > 0 && (
                <div className="flex justify-between text-emerald-400 font-bold">
                  <span>Coupon Promo Discount</span>
                  <span>-GH₵ {promoDiscount.toFixed(2)}</span>
                </div>
              )}

              {pointsDiscount > 0 && (
                <div className="flex justify-between text-purple-400 font-bold">
                  <span>Loyalty Points Discount</span>
                  <span>-GH₵ {pointsDiscount.toFixed(2)}</span>
                </div>
              )}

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
              {submitting ? 'Creating Order...' : `Proceed to Payment • GH₵ ${totalAmount.toFixed(2)}`}
            </button>

            {/* Ask Parent / Sponsor to Pay 1-Click Button */}
            <button
              type="button"
              onClick={() => createOrderAndHandleMode('ask_sponsor')}
              disabled={submitting}
              className="w-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-bold py-3 px-4 rounded-xl transition flex items-center justify-center gap-2 text-xs disabled:opacity-50"
            >
              <HeartHandshake className="w-4 h-4 text-amber-400" />
              <span>Ask Parent / Guardian to Pay (Send Direct SMS)</span>
            </button>

            {/* Roommate Split / Hostel Co-Buy Calculator */}
            <div className="p-4 rounded-xl bg-blue-950/40 border border-blue-500/25 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-blue-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  Split with Hostel Roommates
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRoommateCount(num)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold transition ${
                        roommateCount === num
                          ? 'bg-blue-500 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {num === 1 ? 'Solo' : `${num}x`}
                    </button>
                  ))}
                </div>
              </div>

              {roommateCount > 1 ? (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Each roommate pays ({roommateCount} people):</span>
                    <span className="text-base font-black text-emerald-400">
                      GH₵ {(totalAmount / roommateCount).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Daily food cost per roommate:</span>
                    <span className="font-bold text-blue-300">
                      ~GH₵ {(totalAmount / roommateCount / ((bundle.duration_days || 30) * quantity * (isSubscription ? 3 : 1))).toFixed(2)} / day
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const perPerson = (totalAmount / roommateCount).toFixed(2);
                      const msg = `*Hostel Roommate Food Bundle Split (${bundle.name})*\n\nTotal Package: *GHS ${totalAmount.toFixed(2)}*\nSplit by ${roommateCount} Roommates: *GHS ${perPerson} each*\nIncludes: ${(bundle.items || []).slice(0, 6).join(', ')}\n\nLet's pool our MoMo and order our monthly hostel stock today!`;
                      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                    }}
                    className="w-full py-1.5 px-3 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-200 border border-blue-400/30 font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                  >
                    <Send className="w-3 h-3" />
                    Share Split Breakdown to Roommate WhatsApp
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Cooking with roommates? Tap <strong>2x, 3x, or 4x</strong> above to calculate each roommate&apos;s share!
                </p>
              )}
            </div>

            {/* Included Items Details */}
            <div className="pt-4 border-t border-white/10">
              <p className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <PackageCheck className="w-3.5 h-3.5 text-blue-400" />
                Bundle Meal Items {customItems.length > 0 ? '(Customized)' : ''}:
              </p>
              
              {customItems.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                  {(bundle.items || []).filter(item => customItems.includes(item)).map((item, idx) => (
                    <span key={`kept-${idx}`} className="text-[11px] font-medium bg-slate-800 text-gray-300 px-2 py-1 rounded-md border border-white/10">
                      {item}
                    </span>
                  ))}
                  {customItems.filter(item => !(bundle.items || []).includes(item)).map((item, idx) => (
                    <span key={`added-${idx}`} className="text-[11px] font-bold bg-emerald-500/15 text-emerald-300 px-2 py-1 rounded-md border border-emerald-500/30">
                      + {item}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                  {bundle.items?.map((item, idx) => (
                    <span key={idx} className="text-[11px] font-medium bg-slate-800 text-gray-300 px-2 py-1 rounded-md border border-white/10">
                      • {item}
                    </span>
                  )) || <span className="text-xs text-gray-500">Standard pack contents</span>}
                </div>
              )}
            </div>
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
                    orderId: sponsorOrderModal.orderId,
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
                onClick={() => navigate(`/payment?order=${sponsorOrderModal.orderId}`)}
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
